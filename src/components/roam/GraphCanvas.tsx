import { createMemo, For, Show } from "solid-js";
import { ROAM_GRAPHS } from "../../roam/seeds.ts";
import { useRoam } from "../../roam/state.tsx";
import type { GraphId, RoamPage } from "../../roam/types.ts";

interface NodePos {
  x: number;
  y: number;
  page: RoamPage;
}

const CLUSTER_CENTER: Record<GraphId, { x: number; y: number; r: number }> = {
  "core-api": { x: 105, y: 82, r: 68 },
  "web-client": { x: 282, y: 82, r: 58 },
  "infra-runbooks": { x: 194, y: 204, r: 60 },
};

const GRAPH_COLOR: Record<GraphId, string> = {
  "core-api": "#d96b59",
  "web-client": "#5e9a6e",
  "infra-runbooks": "#d49b38",
};

export function GraphCanvas() {
  const roam = useRoam();

  const positions = createMemo(() => {
    const byGraph = new Map<GraphId, RoamPage[]>();
    for (const g of ROAM_GRAPHS) byGraph.set(g.id, []);
    for (const p of roam.allPages()) {
      const list = byGraph.get(p.graphId);
      if (list) list.push(p);
    }

    const map = new Map<string, NodePos>();
    for (const [graphId, list] of byGraph.entries()) {
      const center = CLUSTER_CENTER[graphId];
      const count = list.length;
      const radius = count <= 1 ? 0 : Math.min(44, 24 + count * 5);
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count - Math.PI / 2;
        map.set(list[i]!.id, {
          x: center.x + Math.cos(angle) * radius,
          y: center.y + Math.sin(angle) * radius,
          page: list[i]!,
        });
      }
    }
    return map;
  });

  const nodeList = createMemo(() => Array.from(positions().values()));

  const activeAgents = createMemo(() => roam.agentList());

  const traversedEdgeKeys = createMemo(() => {
    const set = new Set<string>();
    for (const agent of activeAgents()) {
      for (const h of agent.hops) {
        if (h.fromPageId) {
          set.add(`${h.fromPageId}->${h.pageId}`);
          set.add(`${h.pageId}->${h.fromPageId}`);
        }
      }
    }
    return set;
  });

  return (
    <div class="roam-graph-card" data-testid="roam-graph-canvas">
      <div class="roam-card-head">
        <span class="section-label inline">Live Multi-Graph Map</span>
        <span class="roam-hint">click: open · shift+click: sidebar</span>
      </div>
      <svg
        class="roam-svg"
        viewBox="0 0 385 272"
        role="img"
        aria-label="Multi-graph agent traversal map"
      >
        {/* Graph cluster halos */}
        <For each={ROAM_GRAPHS}>
          {(g) => {
            const c = CLUSTER_CENTER[g.id];
            const enabled = () => roam.isGraphEnabled(g.id);
            return (
              <g class={["graph-cluster", { "is-disabled": !enabled() }]}>
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={c.r}
                  fill={g.color}
                  fill-opacity={enabled() ? "0.06" : "0.015"}
                  stroke={g.color}
                  stroke-opacity={enabled() ? "0.35" : "0.12"}
                  stroke-dasharray="3 3"
                />
                <text
                  x={c.x}
                  y={c.y - c.r + 12}
                  text-anchor="middle"
                  class="cluster-label"
                  fill={g.color}
                >
                  {g.name}
                </text>
              </g>
            );
          }}
        </For>

        {/* Edges */}
        <For each={roam.pageEdges()} keyed={false}>
          {(edge) => {
            const coords = createMemo(() => {
              const e = edge();
              const a = positions().get(e.fromPageId);
              const b = positions().get(e.toPageId);
              if (!a || !b) return null;
              const hot = traversedEdgeKeys().has(`${e.fromPageId}->${e.toPageId}`);
              const enabled =
                roam.isGraphEnabled(a.page.graphId) &&
                roam.isGraphEnabled(b.page.graphId);
              return { x1: a.x, y1: a.y, x2: b.x, y2: b.y, hot, enabled, cross: e.crossGraph };
            });

            return (
              <Show when={coords()}>
                {(c) => (
                  <line
                    x1={c().x1}
                    y1={c().y1}
                    x2={c().x2}
                    y2={c().y2}
                    class={[
                      "graph-edge",
                      {
                        "is-hot": c().hot,
                        "is-cross": c().cross,
                        "is-dim": !c().enabled,
                      },
                    ]}
                    stroke-dasharray={c().cross ? "4 3" : undefined}
                  />
                )}
              </Show>
            );
          }}
        </For>

        {/* Nodes */}
        <For each={nodeList()} keyed={false}>
          {(item) => {
            const page = () => item().page;
            const isCurrent = () => roam.activePageId() === page().id;
            const enabled = () => roam.isGraphEnabled(page().graphId);
            const activeAgentOnNode = createMemo(() =>
              activeAgents().find((a) => a.activePageId === page().id),
            );
            const visitedByAgent = createMemo(() =>
              activeAgents().find((a) => a.visitedPageIds.includes(page().id)),
            );

            return (
              <g
                class={[
                  "graph-node",
                  {
                    "is-current": isCurrent(),
                    "is-dim": !enabled(),
                  },
                ]}
                transform={`translate(${item().x}, ${item().y})`}
                onClick={(e) => {
                  if (e.shiftKey) roam.pinToSidebar(page().id);
                  else roam.openPage(page().id);
                }}
              >
                <Show when={activeAgentOnNode()}>
                  {(ag) => (
                    <circle
                      r={13}
                      fill="none"
                      stroke={ag().color}
                      stroke-width="2"
                      class="agent-pulse-ring"
                    />
                  )}
                </Show>

                <circle
                  r={isCurrent() ? 7.5 : 5.5}
                  fill={
                    visitedByAgent()?.color ?? GRAPH_COLOR[page().graphId]
                  }
                  stroke="var(--bg)"
                  stroke-width="1.5"
                />

                <text y={16} text-anchor="middle" class="graph-node-label">
                  {page().title.length > 18
                    ? `${page().title.slice(0, 17)}…`
                    : page().title}
                </text>
              </g>
            );
          }}
        </For>
      </svg>
    </div>
  );
}
