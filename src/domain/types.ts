export type NodeKind = "domain" | "task" | "note" | "structure" | "spike";

export type ExecutionStatus =
  | "idle"
  | "draft"          // Agent-proposed; unnumbered until accepted
  | "queued"
  | "running"
  | "blocked"
  | "approval_gate"  // Paused waiting for human sign-off
  | "done";

export interface CodeAnchor {
  id: string;
  repo: string;
  filePath: string;
  symbolOrCommit?: string;
}

export interface ZettelNode {
  uuid: string;
  luhmannId: string | null;       // Null while status === 'draft'
  sortKey: string;                // Normalized key so '4a2' sorts before '4a10'
  kind: NodeKind;
  title: string;
  body: string;
  summary?: string;               // Collapsed human/agent summary shown in context & parent views
  status: ExecutionStatus;
  tokenCount: number;             // Estimated token cost for the Context Compiler
  worktreeBranch?: string;        // e.g., 'zk/4a2-passkey-api'
  externalDriftCommits?: number;  // Simulated commits made outside the app in an IDE
  codeAnchors: CodeAnchor[];
  createdAt: string;
  updatedAt: string;
}

export type EdgeRelation = "parent" | "transcludes" | "blocks" | "context_ref";

export interface GraphEdge {
  id: string;
  sourceUuid: string;
  targetUuid: string;
  relation: EdgeRelation;
  position?: number;
}

export type TraceEventType =
  | "thought"
  | "tool_call"
  | "diff"
  | "test_result"
  | "human_steer";

export interface TraceEvent {
  id: string;
  timestamp: string;
  type: TraceEventType;
  label: string;
  detail: string;
  promotable?: boolean;           // Can be promoted into a permanent child Zettel note
  promotedNodeUuid?: string;      // Set once promoted to a permanent child note
}

export interface AgentRun {
  runId: string;
  nodeUuid: string;
  status: "running" | "completed" | "paused" | "failed";
  compiledContextUuids: string[]; // Snapshot of nodes fed into this run
  trace: TraceEvent[];
}

export type WorkspaceId = "engineering" | "classic";

export interface WorkspaceSnapshot {
  workspaceId: WorkspaceId;
  nodes: Record<string, ZettelNode>;
  edges: GraphEdge[];
  runs: Record<string, AgentRun>;
  updatedAt: string;
}
