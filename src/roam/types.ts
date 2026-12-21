import type {
  AgentCliId,
  AgentCliInfo,
  MappedBlockInput,
  MappedRepoGraph,
} from "../../server/types.ts";

export type { AgentCliId, AgentCliInfo, MappedBlockInput, MappedRepoGraph };

export type GraphId = string;

export type RepoAccess = "read-write" | "read-only";

export interface LinkedRepo {
  id: string;
  name: string;           // e.g., "acme/core-api"
  defaultBranch: string;  // e.g., "main"
  localPath: string;      // e.g., "~/Repos/core-api"
  access: RepoAccess;
}

export interface AgentWorktree {
  repoName: string;
  branch: string;
  access: RepoAccess;
}

export interface RoamGraphMeta {
  id: GraphId;
  name: string;
  color: string;
  description: string;
  linkedRepos: LinkedRepo[];
}

export interface RoamBlock {
  uid: string;
  pageId: string;
  graphId: GraphId;
  parentUid: string | null;
  order: number;
  text: string;
  collapsed?: boolean;
  isTask?: boolean;
  done?: boolean;
  agentGenerated?: boolean;
}

export interface RoamPage {
  id: string;
  graphId: GraphId;
  title: string;
  isDaily?: boolean;
  dateLabel?: string;
}

export interface TraversalHop {
  id: string;
  hop: number;
  pageId: string;
  pageTitle: string;
  graphId: GraphId;
  via: "origin" | "wikilink" | "block_ref" | "backlink" | "cross_graph";
  fromPageId?: string;
  note: string;
  timestamp: string;
}

export interface RoamAgentRun {
  agentId: string;
  name: string;
  color: string;
  originBlockUid: string;
  originPageId: string;
  status: "traversing" | "synthesizing" | "completed" | "stopped";
  maxHops: number;
  allowedGraphs: GraphId[];
  linkedRepos: LinkedRepo[];
  worktrees: AgentWorktree[];
  visitedPageIds: string[];
  activePageId: string | null;
  hops: TraversalHop[];
  outputSummary?: string;
  spawnedBlockUids: string[];
}

export interface RepoMapRun {
  graphId: GraphId;
  repoName: string;
  repoPath: string;
  cli?: AgentCliId;
  model?: string;
  status: "running" | "completed" | "error" | "cancelled";
  logs: string[];
  startedAt: string;
  finishedAt?: string;
  summary?: string;
  pagesCreated?: number;
  blocksCreated?: number;
  error?: string;
}
