import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";
import { detectAvailableClis, runRepoMapAgent } from "./agentMapper.ts";
import { inspectLocalRepo } from "./repoInspector.ts";
import type { AgentCliId } from "./types.ts";
import { loadWorkspace, saveWorkspace } from "./workspaceStore.ts";

async function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  const chunks: Uint8Array[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {} as T;
  return JSON.parse(raw) as T;
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

function writeSse(res: ServerResponse, event: string, data: unknown) {
  if (res.writableEnded) return;
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

export function agentRoamApiPlugin(): Plugin {
  return {
    name: "agent-roam-local-api",
    configureServer(server) {
      server.middlewares.use(async (rawReq, rawRes, next) => {
        const req = rawReq as unknown as IncomingMessage;
        const res = rawRes as unknown as ServerResponse;
        const url = (req.url ?? "").split("?")[0] ?? "";
        if (!url.startsWith("/api/")) {
          next();
          return;
        }

        try {
          if (req.method === "GET" && url === "/api/health") {
            const availableClis = await detectAvailableClis();
            sendJson(res, 200, { ok: true, availableClis });
            return;
          }

          if (req.method === "GET" && url === "/api/workspace") {
            const workspace = await loadWorkspace();
            sendJson(res, 200, { exists: Boolean(workspace), workspace });
            return;
          }

          if (req.method === "PUT" && url === "/api/workspace") {
            const body = await readJsonBody<{
              graphs: Record<string, unknown>;
              pages: Record<string, unknown>;
              blocks: Record<string, unknown>;
              enabledGraphs: string[];
              activePageId?: string;
            }>(req);
            const saved = await saveWorkspace(body);
            sendJson(res, 200, { ok: true, savedAt: saved.savedAt });
            return;
          }

          if (req.method === "POST" && url === "/api/repos/inspect") {
            const body = await readJsonBody<{ path?: string }>(req);
            const result = await inspectLocalRepo(body.path ?? "");
            sendJson(res, result.ok ? 200 : 400, result);
            return;
          }

          if (req.method === "POST" && url === "/api/repos/map") {
            const body = await readJsonBody<{
              graphId?: string;
              graphName?: string;
              repoPath?: string;
              repoName?: string;
              cli?: AgentCliId;
              model?: string;
            }>(req);

            const inspection = await inspectLocalRepo(body.repoPath ?? "");
            if (!inspection.ok) {
              sendJson(res, 400, {
                ok: false,
                error: inspection.error ?? "Invalid local Git repository path.",
              });
              return;
            }

            const clis = await detectAvailableClis();
            const chosen =
              (body.cli && clis.find((c) => c.id === body.cli && c.available)) ||
              clis.find((c) => c.available);

            if (!chosen) {
              sendJson(res, 400, {
                ok: false,
                error:
                  "No supported local agent CLI found on PATH (checked: agy, codex, claude, gemini).",
              });
              return;
            }

            const chosenModel = body.model?.trim() || undefined;

            res.statusCode = 200;
            res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
            res.setHeader("Cache-Control", "no-cache");
            res.setHeader("Connection", "keep-alive");

            const abortController = new AbortController();
            req.on("close", () => {
              if (!res.writableEnded) {
                abortController.abort();
              }
            });

            writeSse(res, "status", {
              phase: "starting",
              cli: chosen.id,
              model: chosenModel,
              repoPath: inspection.rootPath,
              repoName: body.repoName || inspection.name,
            });

            try {
              const mapped = await runRepoMapAgent({
                cli: chosen.id,
                model: chosenModel,
                repoPath: inspection.rootPath,
                repoName: body.repoName || inspection.name,
                graphName: body.graphName || inspection.name,
                signal: abortController.signal,
                onLog: (line) => writeSse(res, "log", { line }),
              });

              writeSse(res, "result", {
                cli: chosen.id,
                model: chosenModel,
                repoPath: inspection.rootPath,
                repoName: body.repoName || inspection.name,
                mapped,
              });
            } catch (err) {
              writeSse(res, "error", {
                message: err instanceof Error ? err.message : String(err),
              });
            } finally {
              res.end();
            }
            return;
          }

          sendJson(res, 404, { ok: false, error: `Unknown API route: ${url}` });
        } catch (err) {
          sendJson(res, 500, {
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      });
    },
  };
}
