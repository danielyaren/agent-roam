import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildCliInvocation,
  parseAgyModelsOutput,
  parseMappedGraphOutput,
} from "../../server/agentMapper.ts";
import {
  deriveRepoName,
  inspectLocalRepo,
} from "../../server/repoInspector.ts";
import {
  loadWorkspace,
  saveWorkspace,
} from "../../server/workspaceStore.ts";

describe("local server repo inspector, mapper parser, and workspace persistence", () => {
  it("inspects the current local git repository", async () => {
    const res = await inspectLocalRepo(process.cwd());
    expect(res.ok).toBe(true);
    expect(res.isGitRepo).toBe(true);
    expect(res.rootPath.toLowerCase()).toContain("agent-roam");
    expect(res.name.length).toBeGreaterThan(0);
    expect(res.defaultBranch.length).toBeGreaterThan(0);
  });

  it("rejects non-existent paths and non-git directories", async () => {
    const missing = await inspectLocalRepo("/path/that/does/not/exist/xyz-123");
    expect(missing.ok).toBe(false);
    expect(missing.error).toContain("Directory not found");

    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "agent-roam-nongit-"));
    try {
      const nonGit = await inspectLocalRepo(tmpDir);
      expect(nonGit.ok).toBe(false);
      expect(nonGit.isGitRepo).toBe(false);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("derives org/repo from SSH and HTTPS remotes", () => {
    expect(
      deriveRepoName("git@github.com:acme/agent-roam.git", "/tmp/agent-roam"),
    ).toBe("acme/agent-roam");
    expect(
      deriveRepoName("https://github.com/acme/agent-roam.git", "/tmp/agent-roam"),
    ).toBe("acme/agent-roam");
    expect(deriveRepoName(undefined, "/tmp/my-local-repo")).toBe(
      "my-local-repo",
    );
  });

  it("parses raw and fenced JSON output from agent CLIs", () => {
    const fenced = [
      "Here is the mapped graph:",
      "```json",
      JSON.stringify({
        summary: "SolidJS multi-graph Roam workspace.",
        pages: [
          {
            title: "agent-roam Overview",
            blocks: [
              {
                text: "Entry point in `src/main.tsx` linking to [[State Store]] #architecture",
                children: [{ text: "Renders [[RoamView]]" }],
              },
            ],
          },
          {
            title: "State Store",
            blocks: [{ text: "Manages graphs and traversal in `src/roam/state.tsx`." }],
          },
        ],
      }),
      "```",
    ].join("\n");

    const parsed = parseMappedGraphOutput(fenced);
    expect(parsed.summary).toBe("SolidJS multi-graph Roam workspace.");
    expect(parsed.pages).toHaveLength(2);
    expect(parsed.pages[0]!.blocks[0]!.children).toHaveLength(1);

    // Also supports agy --output-format json --json-schema envelope
    const agyEnvelope = JSON.stringify({
      conversation_id: "abc",
      status: "SUCCESS",
      response: "{}",
      structured_output: {
        summary: "Structured envelope summary",
        pages: [
          {
            title: "Overview",
            blocks: [{ text: "Links to [[State]]" }],
          },
        ],
      },
    });
    const parsedEnvelope = parseMappedGraphOutput(agyEnvelope);
    expect(parsedEnvelope.summary).toBe("Structured envelope summary");
    expect(parsedEnvelope.pages).toHaveLength(1);
  });

  it("persists and reloads workspace snapshots atomically", async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "agent-roam-ws-"));
    const wsFile = path.join(tmpDir, "workspace.json");
    try {
      expect(await loadWorkspace(wsFile)).toBeNull();

      await saveWorkspace(
        {
          graphs: { "my-repo": { id: "my-repo", name: "my-repo" } },
          pages: { p1: { id: "p1", graphId: "my-repo", title: "Overview" } },
          blocks: {},
          enabledGraphs: ["my-repo"],
          activePageId: "p1",
        },
        wsFile,
      );

      const loaded = await loadWorkspace(wsFile);
      expect(loaded).not.toBeNull();
      expect(loaded?.enabledGraphs).toEqual(["my-repo"]);
      expect(loaded?.activePageId).toBe("p1");
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("passes --model to local agent CLI invocations and parses agy models output", () => {
    const agyCmd = buildCliInvocation({
      cli: "agy",
      model: "Gemini Helium (Medium)",
      repoPath: "/tmp/repo",
      prompt: "Map this repo",
    });
    expect(agyCmd.cmd).toBe("agy");
    expect(agyCmd.args).toContain("--model");
    expect(agyCmd.args).toContain("Gemini Helium (Medium)");

    const codexCmd = buildCliInvocation({
      cli: "codex",
      model: "gpt-5.4-mini",
      repoPath: "/tmp/repo",
      prompt: "Map this repo",
      tmpOutFile: "/tmp/out.json",
    });
    expect(codexCmd.cmd).toBe("codex");
    expect(codexCmd.args).toContain("--model");
    expect(codexCmd.args).toContain("gpt-5.4-mini");
    expect(codexCmd.pipePromptToStdin).toBe(true);

    const parsedModels = parseAgyModelsOutput(
      [
        "Available models:",
        "  Gemini Helium (Medium)   Fast exploration",
        "  Gemini Neon (High)       Deep reasoning",
      ].join("\n"),
    );
    expect(parsedModels).toEqual([
      "Gemini Helium (Medium)",
      "Gemini Neon (High)",
    ]);
  });
});
