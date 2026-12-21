import { references } from "./markdown.ts";
import { estimateTokens } from "./seeds.ts";
import type { CodeAnchor, GraphEdge, ZettelNode } from "./types.ts";

export const DEFAULT_TOKEN_BUDGET = 128_000;

export type ContextItemKind =
  | "ancestry"
  | "target"
  | "reference"
  | "dependency_summary"
  | "code_anchor";

export interface CompiledContextItem {
  id: string;
  kind: ContextItemKind;
  nodeUuid?: string;
  luhmannId?: string | null;
  label: string;
  detail: string;
  tokens: number;
  included: boolean;
  codeAnchor?: CodeAnchor;
}

export interface CompiledContextBundle {
  nodeUuid: string;
  items: CompiledContextItem[];
  includedUuids: string[];
  usedTokens: number;
  totalCandidateTokens: number;
  budgetTokens: number;
}

export function compileContextForNode(
  nodeUuid: string,
  nodes: Readonly<Record<string, ZettelNode>>,
  edges: readonly GraphEdge[],
  excludedIds: ReadonlySet<string> = new Set(),
  budgetTokens = DEFAULT_TOKEN_BUDGET,
): CompiledContextBundle {
  const target = nodes[nodeUuid];
  if (!target) {
    return {
      nodeUuid,
      items: [],
      includedUuids: [],
      usedTokens: 0,
      totalCandidateTokens: 0,
      budgetTokens,
    };
  }

  // Index parent edges (childUuid -> parentUuid) and luhmannId -> uuid
  const parentOf = new Map<string, string>();
  const idToUuid = new Map<string, string>();
  for (const n of Object.values(nodes)) {
    if (n.luhmannId) idToUuid.set(n.luhmannId, n.uuid);
  }
  for (const e of edges) {
    if (e.relation === "parent") {
      parentOf.set(e.targetUuid, e.sourceUuid);
    }
  }

  const items: CompiledContextItem[] = [];
  const seenNodeUuids = new Set<string>();

  // 1. Ancestry Spine (root -> ... -> parent -> target)
  const spine: ZettelNode[] = [];
  let cursor: string | undefined = nodeUuid;
  const guard = new Set<string>();
  while (cursor && !guard.has(cursor)) {
    guard.add(cursor);
    const curNode = nodes[cursor];
    if (!curNode) break;
    spine.push(curNode);
    cursor = parentOf.get(cursor);
  }
  spine.reverse();

  for (const n of spine) {
    seenNodeUuids.add(n.uuid);
    const isTarget = n.uuid === nodeUuid;
    const itemId = `node:${n.uuid}`;
    const included = !excludedIds.has(itemId);
    const tokens = estimateTokens(`${n.title}\n${n.body}`, 0);
    items.push({
      id: itemId,
      kind: isTarget ? "target" : "ancestry",
      nodeUuid: n.uuid,
      luhmannId: n.luhmannId,
      label: n.title,
      detail: n.body,
      tokens,
      included,
    });
  }

  // 2. Upstream `blocks` dependencies (collapsed summaries only)
  const blockerUuids = new Set<string>();
  for (const e of edges) {
    if (e.relation === "blocks" && e.targetUuid === nodeUuid) {
      const blocker = nodes[e.sourceUuid];
      if (!blocker || seenNodeUuids.has(blocker.uuid)) continue;
      blockerUuids.add(blocker.uuid);
      seenNodeUuids.add(blocker.uuid);
      const summaryText = blocker.summary ?? blocker.title;
      const itemId = `dep:${blocker.uuid}`;
      const included = !excludedIds.has(itemId);
      const tokens = Math.max(18, estimateTokens(summaryText, 0));
      items.push({
        id: itemId,
        kind: "dependency_summary",
        nodeUuid: blocker.uuid,
        luhmannId: blocker.luhmannId,
        label: `${blocker.title} (summary)`,
        detail: summaryText,
        tokens,
        included,
      });
    }
  }

  // 3. Explicit context_ref edges + [[wikilinks]] in target title/body (full text)
  const refUuids = new Set<string>();
  for (const e of edges) {
    if (e.relation === "context_ref" && e.sourceUuid === nodeUuid) {
      if (nodes[e.targetUuid]) refUuids.add(e.targetUuid);
    }
  }
  for (const refId of references(`${target.title}\n${target.body}`)) {
    const resolved = idToUuid.get(refId);
    if (resolved && resolved !== nodeUuid && !blockerUuids.has(resolved)) {
      refUuids.add(resolved);
    }
  }

  for (const refUuid of refUuids) {
    if (seenNodeUuids.has(refUuid)) continue;
    const refNode = nodes[refUuid];
    if (!refNode) continue;
    seenNodeUuids.add(refUuid);
    const itemId = `ref:${refUuid}`;
    const included = !excludedIds.has(itemId);
    const tokens = estimateTokens(`${refNode.title}\n${refNode.body}`, 0);
    items.push({
      id: itemId,
      kind: "reference",
      nodeUuid: refNode.uuid,
      luhmannId: refNode.luhmannId,
      label: refNode.title,
      detail: refNode.body,
      tokens,
      included,
    });
  }

  // 4. Code Anchors (from target + referenced nodes)
  const anchorNodes = [target, ...Array.from(refUuids).map((id) => nodes[id]).filter(Boolean) as ZettelNode[]];
  const seenAnchors = new Set<string>();
  for (const n of anchorNodes) {
    for (const anchor of n.codeAnchors) {
      const key = `${anchor.repo}:${anchor.filePath}:${anchor.symbolOrCommit ?? ""}`;
      if (seenAnchors.has(key)) continue;
      seenAnchors.add(key);
      const itemId = `anchor:${anchor.id}`;
      const included = !excludedIds.has(itemId);
      items.push({
        id: itemId,
        kind: "code_anchor",
        nodeUuid: n.uuid,
        luhmannId: n.luhmannId,
        label: `${anchor.filePath}${anchor.symbolOrCommit ? `#${anchor.symbolOrCommit}` : ""}`,
        detail: `${anchor.repo} · ${anchor.filePath}`,
        tokens: 380,
        included,
        codeAnchor: anchor,
      });
    }
  }

  let usedTokens = 0;
  let totalCandidateTokens = 0;
  const includedUuids: string[] = [];

  for (const item of items) {
    totalCandidateTokens += item.tokens;
    if (item.included) {
      usedTokens += item.tokens;
      if (
        item.kind !== "code_anchor" &&
        item.nodeUuid &&
        !includedUuids.includes(item.nodeUuid)
      ) {
        includedUuids.push(item.nodeUuid);
      }
    }
  }

  return {
    nodeUuid,
    items,
    includedUuids,
    usedTokens,
    totalCandidateTokens,
    budgetTokens,
  };
}
