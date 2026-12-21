import { compare as compareAddress, depth as addrDepth } from "./address.ts";
import type { GraphEdge, ZettelNode } from "./types.ts";

export interface OutlineEntry {
  uuid: string;
  depth: number;
  parentUuid: string | null;
}

/**
 * Builds the flat display order for the outline:
 * - Permanent nodes sort by Folgezettel order (4a1 < 4a2 < 4a10 < 4b < S-24).
 * - Provisional draft nodes (luhmannId === null) appear immediately after their
 *   parent's permanent subtree, ordered by edge position / createdAt, at depth parent + 1.
 * - When `hoistedUuid` is provided, only that node and its descendants are returned,
 *   with depths re-based so the hoisted node starts at depth 1.
 */
export function buildOutlineEntries(
  nodes: Readonly<Record<string, ZettelNode>>,
  edges: readonly GraphEdge[],
  hoistedUuid: string | null = null,
): OutlineEntry[] {
  const parentOf = new Map<string, string>();
  const draftsByParent = new Map<string, Array<{ uuid: string; pos: number }>>();
  const childrenByParent = new Map<string, string[]>();

  for (const e of edges) {
    if (e.relation !== "parent") continue;
    const child = nodes[e.targetUuid];
    const par = nodes[e.sourceUuid];
    if (!child || !par) continue;
    parentOf.set(e.targetUuid, e.sourceUuid);

    if (child.luhmannId === null) {
      const list = draftsByParent.get(e.sourceUuid) ?? [];
      list.push({ uuid: e.targetUuid, pos: e.position ?? list.length });
      draftsByParent.set(e.sourceUuid, list);
    }

    const cl = childrenByParent.get(e.sourceUuid) ?? [];
    cl.push(e.targetUuid);
    childrenByParent.set(e.sourceUuid, cl);
  }

  for (const list of draftsByParent.values()) {
    list.sort((a, b) => {
      if (a.pos !== b.pos) return a.pos - b.pos;
      const na = nodes[a.uuid]!;
      const nb = nodes[b.uuid]!;
      return na.createdAt.localeCompare(nb.createdAt);
    });
  }

  // Collect permanent nodes sorted by Folgezettel address
  const permanentNodes = Object.values(nodes).filter(
    (n) => n.luhmannId !== null,
  );
  permanentNodes.sort((a, b) => compareAddress(a.luhmannId!, b.luhmannId!));

  // Build ordered list inserting each parent's draft children right after its last permanent descendant
  const fullList: OutlineEntry[] = [];
  const emittedDraftParents = new Set<string>();

  const computeDepth = (node: ZettelNode): number => {
    if (node.luhmannId) {
      // Structure notes like "S-24" sit at top level (depth 1)
      if (/^[A-Za-z]+-\d+$/.test(node.luhmannId)) return 1;
      return Math.max(1, addrDepth(node.luhmannId));
    }
    const pUuid = parentOf.get(node.uuid);
    if (!pUuid || !nodes[pUuid]) return 1;
    return computeDepth(nodes[pUuid]!) + 1;
  };

  const isDescendantById = (parentId: string, candidateId: string): boolean => {
    if (candidateId.length <= parentId.length) return false;
    return candidateId.startsWith(parentId);
  };

  for (let i = 0; i < permanentNodes.length; i++) {
    const node = permanentNodes[i]!;
    const d = computeDepth(node);
    const pUuid = parentOf.get(node.uuid) ?? null;
    fullList.push({ uuid: node.uuid, depth: d, parentUuid: pUuid });

    // Check if the next permanent node is still a descendant of `node` (or any open ancestor with pending drafts).
    const nextPerm = permanentNodes[i + 1];
    // Flush drafts for `node` if nextPerm is NOT a descendant of `node`
    const flushStack: ZettelNode[] = [];
    if (
      draftsByParent.has(node.uuid) &&
      !emittedDraftParents.has(node.uuid) &&
      (!nextPerm || !isDescendantById(node.luhmannId!, nextPerm.luhmannId!))
    ) {
      flushStack.push(node);
    }

    // Also flush any ancestor whose subtree just ended before nextPerm
    let ancUuid = pUuid;
    while (ancUuid) {
      const anc = nodes[ancUuid];
      if (!anc || !anc.luhmannId) break;
      if (
        draftsByParent.has(anc.uuid) &&
        !emittedDraftParents.has(anc.uuid) &&
        (!nextPerm || !isDescendantById(anc.luhmannId, nextPerm.luhmannId!))
      ) {
        flushStack.push(anc);
      }
      ancUuid = parentOf.get(ancUuid) ?? null;
    }

    for (const owner of flushStack) {
      emittedDraftParents.add(owner.uuid);
      const ownerDepth = computeDepth(owner);
      const drafts = draftsByParent.get(owner.uuid) ?? [];
      for (const dr of drafts) {
        fullList.push({
          uuid: dr.uuid,
          depth: ownerDepth + 1,
          parentUuid: owner.uuid,
        });
      }
    }
  }

  // Emit any orphan drafts (drafts with no valid parent) at the end
  for (const n of Object.values(nodes)) {
    if (n.luhmannId === null && !parentOf.has(n.uuid)) {
      fullList.push({ uuid: n.uuid, depth: 1, parentUuid: null });
    }
  }

  if (!hoistedUuid || !nodes[hoistedUuid]) {
    return fullList;
  }

  // Collect hoistedUuid and all its descendants (via parent edges or Folgezettel prefix)
  const hoistedNode = nodes[hoistedUuid]!;
  const allowed = new Set<string>([hoistedUuid]);
  const queue = [hoistedUuid];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const childUuid of childrenByParent.get(cur) ?? []) {
      if (!allowed.has(childUuid)) {
        allowed.add(childUuid);
        queue.push(childUuid);
      }
    }
  }
  if (hoistedNode.luhmannId) {
    for (const n of permanentNodes) {
      if (
        n.luhmannId &&
        isDescendantById(hoistedNode.luhmannId, n.luhmannId)
      ) {
        allowed.add(n.uuid);
      }
    }
  }

  const baseDepth = computeDepth(hoistedNode);
  return fullList
    .filter((entry) => allowed.has(entry.uuid))
    .map((entry) => ({
      ...entry,
      depth: Math.max(1, entry.depth - baseDepth + 1),
    }));
}
