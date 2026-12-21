import type {
  AgentCliId,
  AgentCliInfo,
  MappedRepoGraph,
  RepoInspectResult,
} from "../../server/types.ts";
import type { GraphId, RoamBlock, RoamGraphMeta, RoamPage } from "./types.ts";

export interface WorkspacePayload {
  graphs: Record<GraphId, RoamGraphMeta>;
  pages: Record<string, RoamPage>;
  blocks: Record<string, RoamBlock>;
  enabledGraphs: GraphId[];
  activePageId?: string;
}

export async function fetchHealth(): Promise<{
  ok: boolean;
  availableClis: AgentCliInfo[];
}> {
  const res = await fetch("/api/health");
  if (!res.ok) throw new Error(`Health check failed (${res.status})`);
  return (await res.json()) as { ok: boolean; availableClis: AgentCliInfo[] };
}

export async function fetchWorkspace(): Promise<{
  exists: boolean;
  workspace: WorkspacePayload | null;
}> {
  const res = await fetch("/api/workspace");
  if (!res.ok) throw new Error(`Workspace load failed (${res.status})`);
  return (await res.json()) as {
    exists: boolean;
    workspace: WorkspacePayload | null;
  };
}

export async function persistWorkspace(payload: WorkspacePayload): Promise<void> {
  const res = await fetch("/api/workspace", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Workspace save failed (${res.status})`);
}

export async function inspectRepoPath(path: string): Promise<RepoInspectResult> {
  const res = await fetch("/api/repos/inspect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path }),
  });
  return (await res.json()) as RepoInspectResult;
}

export interface StreamMapRepoCallbacks {
  onStatus?: (data: {
    phase: string;
    cli: AgentCliId;
    model?: string;
    repoPath: string;
    repoName: string;
  }) => void;
  onLog?: (line: string) => void;
}

export async function streamMapRepo(
  input: {
    graphId: GraphId;
    graphName: string;
    repoPath: string;
    repoName: string;
    cli?: AgentCliId;
    model?: string;
  },
  callbacks: StreamMapRepoCallbacks,
  signal?: AbortSignal,
): Promise<{
  cli: AgentCliId;
  model?: string;
  repoPath: string;
  repoName: string;
  mapped: MappedRepoGraph;
}> {
  const res = await fetch("/api/repos/map", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal,
  });

  if (!res.ok) {
    let msg = `Mapping failed (${res.status})`;
    try {
      const errBody = (await res.json()) as { error?: string };
      if (errBody.error) msg = errBody.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }

  if (!res.body) {
    throw new Error("Server returned an empty stream.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalResult: {
    cli: AgentCliId;
    model?: string;
    repoPath: string;
    repoName: string;
    mapped: MappedRepoGraph;
  } | null = null;
  let streamError: string | null = null;

  const processFrame = (frame: string) => {
    const lines = frame.split(/\r?\n/);
    let eventName = "message";
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length === 0) return;
    const rawData = dataLines.join("\n");
    const parsed = JSON.parse(rawData) as Record<string, unknown>;

    if (eventName === "status") {
      callbacks.onStatus?.(
        parsed as {
          phase: string;
          cli: AgentCliId;
          model?: string;
          repoPath: string;
          repoName: string;
        },
      );
    } else if (eventName === "log") {
      if (typeof parsed.line === "string") callbacks.onLog?.(parsed.line);
    } else if (eventName === "result") {
      finalResult = parsed as {
        cli: AgentCliId;
        model?: string;
        repoPath: string;
        repoName: string;
        mapped: MappedRepoGraph;
      };
    } else if (eventName === "error") {
      streamError =
        typeof parsed.message === "string"
          ? parsed.message
          : "Agent mapping failed.";
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let sepIdx: number;
    while ((sepIdx = buffer.indexOf("\n\n")) !== -1) {
      const frame = buffer.slice(0, sepIdx);
      buffer = buffer.slice(sepIdx + 2);
      if (frame.trim()) processFrame(frame);
    }
  }
  if (buffer.trim()) processFrame(buffer);

  if (streamError) throw new Error(streamError);
  if (!finalResult) {
    throw new Error("Mapping stream ended before returning a graph.");
  }
  return finalResult;
}
