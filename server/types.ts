export type AgentCliId = "codex" | "agy" | "claude" | "gemini";

export interface AgentCliInfo {
  id: AgentCliId;
  label: string;
  available: boolean;
  path?: string;
  models: string[];
}

export interface RepoInspectResult {
  ok: boolean;
  isGitRepo: boolean;
  rootPath: string;
  name: string;
  defaultBranch: string;
  remoteUrl?: string;
  error?: string;
}

export interface MappedBlockInput {
  text: string;
  isTask?: boolean;
  children?: MappedBlockInput[];
}

export interface MappedPageInput {
  title: string;
  blocks: MappedBlockInput[];
}

export interface MappedRepoGraph {
  summary: string;
  pages: MappedPageInput[];
}
