import type { GraphId, RoamBlock, RoamPage, TraversalHop } from "./types.ts";

export interface PageEdge {
  fromPageId: string;
  toPageId: string;
  kind: "wikilink" | "block_ref";
  crossGraph: boolean;
}

export function extractPageLinks(text: string): string[] {
  const out: string[] = [];
  const re = /\[\[([^\]]+)\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const title = m[1]!.trim();
    if (title && !out.includes(title)) out.push(title);
  }
  return out;
}

export function extractBlockRefs(text: string): string[] {
  const out: string[] = [];
  const re = /\(\(([^)]+)\)\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const uid = m[1]!.trim();
    if (uid && !out.includes(uid)) out.push(uid);
  }
  return out;
}

export function extractTags(text: string): string[] {
  const out: string[] = [];
  const re = /(?:^|\s)#([A-Za-z0-9_-]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const tag = m[1]!;
    if (!out.includes(tag)) out.push(tag);
  }
  return out;
}

export function buildPageEdges(
  pages: Readonly<Record<string, RoamPage>>,
  blocks: Readonly<Record<string, RoamBlock>>,
): PageEdge[] {
  const titleToId = new Map<string, string>();
  for (const p of Object.values(pages)) {
    titleToId.set(p.title.toLowerCase(), p.id);
  }

  const seen = new Set<string>();
  const edges: PageEdge[] = [];

  for (const b of Object.values(blocks)) {
    const srcPage = pages[b.pageId];
    if (!srcPage) continue;

    for (const title of extractPageLinks(b.text)) {
      const dstId = titleToId.get(title.toLowerCase());
      if (!dstId || dstId === srcPage.id) continue;
      const dstPage = pages[dstId];
      if (!dstPage) continue;
      const key = `${srcPage.id}->${dstId}:wikilink`;
      if (!seen.has(key)) {
        seen.add(key);
        edges.push({
          fromPageId: srcPage.id,
          toPageId: dstId,
          kind: "wikilink",
          crossGraph: srcPage.graphId !== dstPage.graphId,
        });
      }
    }

    for (const refUid of extractBlockRefs(b.text)) {
      const refBlock = blocks[refUid];
      if (!refBlock) continue;
      const dstPage = pages[refBlock.pageId];
      if (!dstPage || dstPage.id === srcPage.id) continue;
      const key = `${srcPage.id}->${dstPage.id}:block_ref`;
      if (!seen.has(key)) {
        seen.add(key);
        edges.push({
          fromPageId: srcPage.id,
          toPageId: dstPage.id,
          kind: "block_ref",
          crossGraph: srcPage.graphId !== dstPage.graphId,
        });
      }
    }
  }

  return edges;
}

export function findBacklinksForPage(
  pageId: string,
  pages: Readonly<Record<string, RoamPage>>,
  blocks: Readonly<Record<string, RoamBlock>>,
  allowedGraphs?: ReadonlySet<GraphId>,
): RoamBlock[] {
  const target = pages[pageId];
  if (!target) return [];
  const lowerTitle = target.title.toLowerCase();

  const matches: RoamBlock[] = [];
  for (const b of Object.values(blocks)) {
    if (b.pageId === pageId) continue;
    if (allowedGraphs && !allowedGraphs.has(b.graphId)) continue;

    const links = extractPageLinks(b.text);
    const hasPageRef = links.some((t) => t.toLowerCase() === lowerTitle);
    const hasBlockRef = extractBlockRefs(b.text).some(
      (uid) => blocks[uid]?.pageId === pageId,
    );

    if (hasPageRef || hasBlockRef) {
      matches.push(b);
    }
  }
  return matches;
}

/**
 * Plans a real BFS traversal plan starting from a specific block, walking
 * outgoing [[wikilinks]], ((block-refs)), and incoming Linked References
 * across the currently enabled set of graphs up to `maxHops`.
 */
export function planGraphTraversal(
  originBlockUid: string,
  pages: Readonly<Record<string, RoamPage>>,
  blocks: Readonly<Record<string, RoamBlock>>,
  allowedGraphs: ReadonlySet<GraphId>,
  maxHops = 2,
): Omit<TraversalHop, "id" | "timestamp">[] {
  const originBlock = blocks[originBlockUid];
  if (!originBlock) return [];
  const originPage = pages[originBlock.pageId];
  if (!originPage) return [];

  const titleToId = new Map<string, string>();
  for (const p of Object.values(pages)) {
    titleToId.set(p.title.toLowerCase(), p.id);
  }

  const allEdges = buildPageEdges(pages, blocks);
  const visited = new Set<string>([originPage.id]);
  const plan: Omit<TraversalHop, "id" | "timestamp">[] = [
    {
      hop: 0,
      pageId: originPage.id,
      pageTitle: originPage.title,
      graphId: originPage.graphId,
      via: "origin",
      note: `Dispatched from block ((${originBlock.uid})): "${originBlock.text.slice(0, 72)}"`,
    },
  ];

  // Prioritize links directly mentioned in the origin block first (hop 1)
  const queue: Array<{ pageId: string; hop: number }> = [];

  const enqueue = (
    dstId: string,
    hop: number,
    via: TraversalHop["via"],
    fromPageId: string,
    note: string,
  ) => {
    if (hop > maxHops || visited.has(dstId)) return;
    const dst = pages[dstId];
    if (!dst || !allowedGraphs.has(dst.graphId)) return;
    visited.add(dstId);
    const src = pages[fromPageId];
    const effectiveVia =
      src && src.graphId !== dst.graphId ? "cross_graph" : via;
    plan.push({
      hop,
      pageId: dst.id,
      pageTitle: dst.title,
      graphId: dst.graphId,
      via: effectiveVia,
      fromPageId,
      note,
    });
    queue.push({ pageId: dst.id, hop });
  };

  for (const title of extractPageLinks(originBlock.text)) {
    const dstId = titleToId.get(title.toLowerCase());
    if (dstId) {
      enqueue(
        dstId,
        1,
        "wikilink",
        originPage.id,
        `Followed [[${title}]] directly from task block`,
      );
    }
  }
  for (const refUid of extractBlockRefs(originBlock.text)) {
    const refBlock = blocks[refUid];
    if (refBlock) {
      enqueue(
        refBlock.pageId,
        1,
        "block_ref",
        originPage.id,
        `Resolved transclusion ((${refUid})) → "${refBlock.text.slice(0, 56)}"`,
      );
    }
  }

  // Ensure originPage is also expanded for page-level edges if hop 1 wasn't saturated
  queue.unshift({ pageId: originPage.id, hop: 0 });

  while (queue.length > 0) {
    const { pageId, hop } = queue.shift()!;
    if (hop >= maxHops) continue;

    // Outgoing edges
    for (const e of allEdges) {
      if (e.fromPageId === pageId) {
        const dst = pages[e.toPageId];
        if (!dst) continue;
        enqueue(
          e.toPageId,
          hop + 1,
          e.kind,
          pageId,
          e.crossGraph
            ? `Cross-graph hop into ${dst.graphId}::[[${dst.title}]]`
            : `Followed ${e.kind === "block_ref" ? "block ref" : "[[wikilink]]"} to [[${dst.title}]]`,
        );
      }
    }

    // Incoming Linked References (backlinks)
    for (const e of allEdges) {
      if (e.toPageId === pageId) {
        const src = pages[e.fromPageId];
        if (!src) continue;
        enqueue(
          e.fromPageId,
          hop + 1,
          "backlink",
          pageId,
          `Traversed Linked Reference ← [[${src.title}]] (${src.graphId})`,
        );
      }
    }
  }

  return plan;
}
