import { execFile, spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type {
  AgentCliId,
  AgentCliInfo,
  MappedBlockInput,
  MappedPageInput,
  MappedRepoGraph,
} from "./types.ts";

const execFileAsync = promisify(execFile);

const CLI_DEFS: Array<{ id: AgentCliId; label: string; presetModels: string[] }> = [
  {
    id: "agy",
    label: "Antigravity CLI (agy)",
    presetModels: [
      "Gemini Helium (Medium)",
      "Gemini Helium (High)",
      "Gemini Helium (Low)",
      "Gemini Neon (Medium)",
      "Gemini Neon (High)",
      "Gemini Carbon (Medium)",
      "Gemini Hydrogen (Medium)",
    ],
  },
  {
    id: "codex",
    label: "Codex CLI",
    presetModels: ["gpt-5.4", "gpt-5.4-mini", "o3", "o4-mini"],
  },
  {
    id: "claude",
    label: "Claude Code CLI",
    presetModels: ["sonnet", "opus", "haiku"],
  },
  {
    id: "gemini",
    label: "Gemini CLI",
    presetModels: ["gemini-2.5-pro", "gemini-2.5-flash"],
  },
];

export function parseAgyModelsOutput(raw: string): string[] {
  const models: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    // Skip log lines, headers, or dividers
    if (
      /^[IWEF]\d{4}\s/.test(trimmed) ||
      /^(ERROR|WARN|INFO|Usage|Available|MODEL|---)/i.test(trimmed)
    ) {
      continue;
    }
    // Strip leading bullets/markers and take the first column if tabular
    const cleaned = trimmed
      .replace(/^[*•\-]\s+/, "")
      .split(/\s{2,}|\t/)[0]
      ?.trim();
    if (cleaned && cleaned.length >= 2 && cleaned.length <= 64 && !models.includes(cleaned)) {
      models.push(cleaned);
    }
  }
  return models;
}

const REPO_MAP_JSON_SCHEMA = JSON.stringify({
  type: "object",
  properties: {
    summary: { type: "string" },
    pages: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          blocks: {
            type: "array",
            items: {
              type: "object",
              properties: {
                text: { type: "string" },
                children: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      text: { type: "string" },
                    },
                    required: ["text"],
                  },
                },
              },
              required: ["text"],
            },
          },
        },
        required: ["title", "blocks"],
      },
    },
  },
  required: ["summary", "pages"],
});

async function discoverModelsForCli(
  id: AgentCliId,
  presets: string[],
): Promise<string[]> {
  if (id === "agy") {
    try {
      const { stdout } = await execFileAsync("agy", ["models"], {
        timeout: 3000,
      });
      const discovered = parseAgyModelsOutput(stdout);
      if (discovered.length > 0) {
        return discovered;
      }
    } catch {
      // Fall back to curated presets
    }
  }
  return presets;
}

export async function detectAvailableClis(): Promise<AgentCliInfo[]> {
  return Promise.all(
    CLI_DEFS.map(async (def) => {
      try {
        const { stdout } = await execFileAsync("which", [def.id], {
          timeout: 3000,
        });
        const binPath = stdout.trim();
        const available = binPath.length > 0;
        const models = available
          ? await discoverModelsForCli(def.id, def.presetModels)
          : def.presetModels;
        return {
          id: def.id,
          label: def.label,
          available,
          path: binPath || undefined,
          models,
        };
      } catch {
        return {
          id: def.id,
          label: def.label,
          available: false,
          models: def.presetModels,
        };
      }
    }),
  );
}

export function buildRepoMapPrompt(input: {
  repoName: string;
  repoPath: string;
  graphName: string;
}): string {
  return [
    `You are mapping the local Git repository "${input.repoName}" (at ${input.repoPath}) into a Roam Research-style knowledge graph named "${input.graphName}".`,
    "",
    "Inspect the repository files (README, package/config manifests, directory structure, entry points, core modules, data models, and tests).",
    "Do NOT modify any files in the repository.",
    "",
    "Produce a rich, interconnected knowledge graph of 5 to 9 pages that explains how this codebase works:",
    `- Page 1 MUST be an overview index page titled "${input.repoName} Overview" linking to the other pages using [[Page Title]] wikilinks.`,
    "- Additional pages should cover major subsystems, modules, data flow, entry points, build/test tooling, and key abstractions.",
    "- Use [[Exact Page Title]] wikilinks inside block text to connect related pages so the graph has meaningful edges and backlinks.",
    "- Mention concrete file paths in backticks (e.g. `src/main.tsx`) and use short #tags where helpful (e.g. #architecture, #entrypoint, #state, #tests).",
    "- Keep blocks concise (1-2 sentences each) and nest supporting details under `children` (1-2 levels deep).",
    "",
    "Return ONLY valid JSON (no markdown commentary outside the JSON) matching this exact TypeScript shape:",
    "{",
    '  "summary": "One or two sentence summary of the repository",',
    '  "pages": [',
    "    {",
    '      "title": "Exact Page Title",',
    '      "blocks": [',
    "        {",
    '          "text": "Block text referencing [[Another Page]] and `path/to/file.ts` #tag",',
    '          "children": [',
    '            { "text": "Nested child block" }',
    "          ]",
    "        }",
    "      ]",
    "    }",
    "  ]",
    "}",
  ].join("\n");
}

function normalizeBlock(raw: unknown): MappedBlockInput | null {
  if (typeof raw === "string") {
    const text = raw.trim();
    return text ? { text } : null;
  }
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const text = typeof obj.text === "string" ? obj.text.trim() : "";
  if (!text) return null;

  const rawChildren = Array.isArray(obj.children) ? obj.children : [];
  const children = rawChildren
    .map(normalizeBlock)
    .filter((c): c is MappedBlockInput => c !== null);

  return {
    text,
    isTask: typeof obj.isTask === "boolean" ? obj.isTask : undefined,
    children: children.length > 0 ? children : undefined,
  };
}

function normalizePage(raw: unknown): MappedPageInput | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const title = typeof obj.title === "string" ? obj.title.trim() : "";
  if (!title) return null;

  const rawBlocks = Array.isArray(obj.blocks) ? obj.blocks : [];
  const blocks = rawBlocks
    .map(normalizeBlock)
    .filter((b): b is MappedBlockInput => b !== null);

  if (blocks.length === 0) return null;
  return { title, blocks };
}

function extractJsonCandidates(rawText: string): string[] {
  const candidates: string[] = [];
  const trimmed = rawText.trim();
  if (trimmed) candidates.push(trimmed);

  // Extract fenced ```json ... ``` or ``` ... ``` blocks (prefer last one first)
  const fenceRegex = /```(?:json)?\s*([\s\S]*?)```/gi;
  const fenced: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = fenceRegex.exec(rawText)) !== null) {
    if (match[1]?.trim()) fenced.push(match[1].trim());
  }
  for (let i = fenced.length - 1; i >= 0; i--) {
    candidates.push(fenced[i]!);
  }

  // Fallback: slice from first '{' to last '}'
  const firstBrace = rawText.indexOf("{");
  const lastBrace = rawText.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(rawText.slice(firstBrace, lastBrace + 1));
  }

  return candidates;
}

export function parseMappedGraphOutput(rawText: string): MappedRepoGraph {
  const candidates = extractJsonCandidates(rawText);

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as Record<string, unknown>;
      if (!parsed || typeof parsed !== "object") continue;

      // Support CLI JSON envelopes (agy structured_output / response, claude result)
      if (
        parsed.structured_output &&
        typeof parsed.structured_output === "object"
      ) {
        const inner = parsed.structured_output as Record<string, unknown>;
        if (Array.isArray(inner.pages)) {
          const pages = inner.pages
            .map(normalizePage)
            .filter((p): p is MappedPageInput => p !== null);
          if (pages.length > 0) {
            const summary =
              typeof inner.summary === "string" && inner.summary.trim().length > 0
                ? inner.summary.trim()
                : `Mapped ${pages.length} pages from repository.`;
            return { summary, pages };
          }
        }
      }

      if (typeof parsed.response === "string") {
        return parseMappedGraphOutput(parsed.response);
      }

      if (typeof parsed.result === "string") {
        return parseMappedGraphOutput(parsed.result);
      }

      if (!Array.isArray(parsed.pages)) continue;
      const pages = parsed.pages
        .map(normalizePage)
        .filter((p): p is MappedPageInput => p !== null);

      if (pages.length === 0) continue;

      const summary =
        typeof parsed.summary === "string" && parsed.summary.trim().length > 0
          ? parsed.summary.trim()
          : `Mapped ${pages.length} pages from repository.`;

      return { summary, pages };
    } catch {
      // Try next candidate
    }
  }

  const preview = rawText.trim().slice(0, 200);
  throw new Error(
    `Agent output did not contain a valid graph JSON payload with a non-empty pages array.${preview ? ` Output preview: ${preview}` : ""}`,
  );
}

export interface RunRepoMapOptions {
  cli: AgentCliId;
  model?: string;
  repoPath: string;
  repoName: string;
  graphName: string;
  onLog?: (line: string) => void;
  signal?: AbortSignal;
}

export function buildCliInvocation(options: {
  cli: AgentCliId;
  model?: string;
  repoPath: string;
  prompt: string;
  tmpOutFile?: string | null;
}): { cmd: string; args: string[]; pipePromptToStdin: boolean } {
  const model = options.model?.trim() || "";
  const modelArgs = model ? ["--model", model] : [];

  switch (options.cli) {
    case "codex":
      return {
        cmd: "codex",
        args: [
          "exec",
          "-C",
          options.repoPath,
          "-s",
          "read-only",
          ...modelArgs,
          ...(options.tmpOutFile ? ["-o", options.tmpOutFile] : []),
          "-",
        ],
        pipePromptToStdin: true,
      };
    case "agy":
      return {
        cmd: "agy",
        args: [
          "-p",
          options.prompt,
          "--output-format",
          "json",
          "--json-schema",
          REPO_MAP_JSON_SCHEMA,
          "--add-dir",
          options.repoPath,
          "--sandbox",
          "--disable-slash-commands",
          ...modelArgs,
        ],
        pipePromptToStdin: false,
      };
    case "claude":
      return {
        cmd: "claude",
        args: [
          "-p",
          options.prompt,
          "--output-format",
          "text",
          "--permission-mode",
          "plan",
          ...modelArgs,
        ],
        pipePromptToStdin: false,
      };
    case "gemini":
      return {
        cmd: "gemini",
        args: ["-p", options.prompt, ...modelArgs],
        pipePromptToStdin: false,
      };
  }
}

export async function runRepoMapAgent(
  options: RunRepoMapOptions,
): Promise<MappedRepoGraph> {
  const prompt = buildRepoMapPrompt({
    repoName: options.repoName,
    repoPath: options.repoPath,
    graphName: options.graphName,
  });

  const tmpOutFile =
    options.cli === "codex"
      ? path.join(
          os.tmpdir(),
          `agent-roam-map-${process.pid}-${Date.now()}.json`,
        )
      : null;

  const { cmd, args, pipePromptToStdin } = buildCliInvocation({
    cli: options.cli,
    model: options.model,
    repoPath: options.repoPath,
    prompt,
    tmpOutFile,
  });

  const modelSuffix = options.model?.trim()
    ? ` (model: ${options.model.trim()})`
    : "";
  options.onLog?.(`Spawning ${cmd}${modelSuffix} in ${options.repoPath}…`);

  try {
    const stdoutText = await new Promise<string>((resolve, reject) => {
      const child = spawn(cmd, args, {
        cwd: options.repoPath,
        env: process.env,
        stdio: ["pipe", "pipe", "pipe"],
      });

      let stdout = "";
      let stderr = "";
      let stdoutBuf = "";
      let stderrBuf = "";

      const emitLines = (
        chunk: string,
        currentBuf: string,
        prefix: string,
      ): string => {
        const combined = currentBuf + chunk;
        const lines = combined.split(/\r?\n/);
        const rest = lines.pop() ?? "";
        for (const line of lines) {
          const clean = line.trim();
          if (clean) options.onLog?.(`${prefix}${clean.slice(0, 220)}`);
        }
        return rest;
      };

      child.stdout.setEncoding("utf8");
      child.stdout.on("data", (chunk: string) => {
        stdout += chunk;
        stdoutBuf = emitLines(chunk, stdoutBuf, "");
      });

      child.stderr.setEncoding("utf8");
      child.stderr.on("data", (chunk: string) => {
        stderr += chunk;
        stderrBuf = emitLines(chunk, stderrBuf, "[cli] ");
      });

      const onAbort = () => {
        child.kill("SIGTERM");
        reject(new Error("Repo mapping cancelled."));
      };

      if (options.signal) {
        if (options.signal.aborted) {
          onAbort();
          return;
        }
        options.signal.addEventListener("abort", onAbort, { once: true });
      }

      child.on("error", (err) => {
        options.signal?.removeEventListener("abort", onAbort);
        reject(new Error(`Failed to start ${cmd}: ${err.message}`));
      });

      child.on("close", (code) => {
        options.signal?.removeEventListener("abort", onAbort);
        if (stdoutBuf.trim()) options.onLog?.(stdoutBuf.trim().slice(0, 220));
        if (stderrBuf.trim())
          options.onLog?.(`[cli] ${stderrBuf.trim().slice(0, 220)}`);

        if (code !== 0) {
          const detail = stderr.trim().slice(-400) || stdout.trim().slice(-400);
          reject(
            new Error(
              `${cmd} exited with code ${code ?? "unknown"}${detail ? `: ${detail}` : ""}`,
            ),
          );
          return;
        }
        resolve(stdout);
      });

      if (pipePromptToStdin) {
        child.stdin.write(prompt);
      }
      child.stdin.end();
    });

    let rawResult = stdoutText;
    if (tmpOutFile) {
      try {
        const fileContent = await fs.readFile(tmpOutFile, "utf8");
        if (fileContent.trim().length > 0) {
          rawResult = fileContent;
        }
      } catch {
        // Fall back to stdoutText if output file wasn't written
      }
    }

    return parseMappedGraphOutput(rawResult);
  } finally {
    if (tmpOutFile) {
      await fs.rm(tmpOutFile, { force: true }).catch(() => undefined);
    }
  }
}
