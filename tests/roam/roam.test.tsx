import { captureArtifact, expectNoDiagnostics } from "@solidjs/diagnostics";
import { memoryHistory } from "@solidjs/router";
import { render, screen } from "@solidjs/testing-library";
import { createRoot, flush } from "solid-js";
import { describe, expect, it } from "vitest";
import { createRoamState, RoamProvider } from "../../src/roam/state.tsx";
import { planGraphTraversal } from "../../src/roam/traversal.ts";
import type { RoamBlock, RoamPage } from "../../src/roam/types.ts";
import { createAppRouter } from "../../src/router.tsx";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function makeTestFixture(): {
  pages: Record<string, RoamPage>;
  blocks: Record<string, RoamBlock>;
} {
  return {
    pages: {
      "p-api": { id: "p-api", graphId: "api", title: "API Overview" },
      "p-auth": { id: "p-auth", graphId: "api", title: "Auth Module" },
      "p-infra": { id: "p-infra", graphId: "infra", title: "Redis Cache" },
    },
    blocks: {
      "b-1": {
        uid: "b-1",
        pageId: "p-api",
        graphId: "api",
        parentUid: null,
        order: 0,
        text: "Verify [[Auth Module]] and [[Redis Cache]] #agent-task",
      },
      "b-2": {
        uid: "b-2",
        pageId: "p-auth",
        graphId: "api",
        parentUid: null,
        order: 0,
        text: "Uses rate limits from [[Redis Cache]]",
      },
      "b-3": {
        uid: "b-3",
        pageId: "p-infra",
        graphId: "infra",
        parentUid: null,
        order: 0,
        text: "Sliding window counter configuration.",
      },
    },
  };
}

describe("Agent Roam multi-graph workspace", () => {
  it("traverses across mounted graphs and respects unmounted graph boundaries", () => {
    const fixture = makeTestFixture();

    const fullPlan = planGraphTraversal(
      "b-1",
      fixture.pages,
      fixture.blocks,
      new Set(["api", "infra"]),
      2,
    );
    expect(fullPlan.some((h) => h.graphId === "infra")).toBe(true);
    expect(fullPlan.some((h) => h.via === "cross_graph")).toBe(true);

    const restrictedPlan = planGraphTraversal(
      "b-1",
      fixture.pages,
      fixture.blocks,
      new Set(["api"]),
      2,
    );
    expect(restrictedPlan.some((h) => h.graphId === "infra")).toBe(false);
  });

  it("creates graphs, links repos, applies mapped graphs, and dispatches agents", async () => {
    const { artifact } = await captureArtifact(async () => {
      const { state, dispose } = createRoot((dispose) => ({
        state: createRoamState({ stepDelayMs: 15, persist: false }),
        dispose,
      }));
      flush();

      // Starts empty with no sample data
      expect(state.graphList().length).toBe(0);
      expect(state.allPages().length).toBe(0);

      const graphId = state.createGraph({
        name: "agent-roam",
        repo: {
          name: "daniel/agent-roam",
          localPath: "/Users/daniel/repos/agent-roam",
          defaultBranch: "main",
          access: "read-write",
        },
      });
      flush();

      expect(graphId).toBe("agent-roam");
      expect(state.graphList().some((g) => g.id === "agent-roam")).toBe(true);
      expect(state.isGraphEnabled("agent-roam")).toBe(true);
      expect(
        state.mountedRepos().some((r) => r.name === "daniel/agent-roam"),
      ).toBe(true);

      // Linking, toggling, and unlinking an additional repo
      expect(
        state.linkRepoToGraph("agent-roam", {
          name: "daniel/extra-lib",
          defaultBranch: "main",
          access: "read-only",
        }),
      ).toBe(true);
      flush();

      const added = state
        .reposForGraph("agent-roam")
        .find((r) => r.name === "daniel/extra-lib")!;
      state.toggleRepoAccess("agent-roam", added.id);
      flush();
      expect(
        state
          .reposForGraph("agent-roam")
          .find((r) => r.id === added.id)?.access,
      ).toBe("read-write");

      state.unlinkRepoFromGraph("agent-roam", added.id);
      flush();
      expect(
        state.mountedRepos().some((r) => r.name === "daniel/extra-lib"),
      ).toBe(false);

      // Applying an agent-mapped graph populates pages, blocks, and edges
      const applied = state.applyMappedGraph(
        "agent-roam",
        {
          summary: "Local SolidJS multi-graph outliner.",
          pages: [
            {
              title: "agent-roam Overview",
              blocks: [
                {
                  text: "Core state lives in [[Roam Store]] (`src/roam/state.tsx`).",
                  children: [{ text: "Renders graph via [[Graph Canvas]]." }],
                },
              ],
            },
            {
              title: "Roam Store",
              blocks: [{ text: "Tracks graphs, pages, blocks, and agent runs." }],
            },
            {
              title: "Graph Canvas",
              blocks: [
                { text: "SVG visualization referencing [[agent-roam Overview]]." },
              ],
            },
          ],
        },
        { repoName: "daniel/agent-roam", cli: "agy" },
      );
      flush();

      expect(applied.pagesCreated).toBe(3);
      expect(applied.blocksCreated).toBe(5);
      expect(state.activePageId()).toBe(applied.firstPageId);
      expect(state.pageEdges().length).toBeGreaterThan(0);

      // Dispatching a traversal agent from a mapped block completes and spawns output
      const overviewBlocks = state.childBlocksOf(applied.firstPageId!, null);
      const targetUid = overviewBlocks[1]!.uid;
      const ag1 = state.dispatchAgent(targetUid);
      flush();

      expect(ag1).not.toBeNull();
      await sleep(220);
      flush();

      const run1 = state.agents[ag1!]!;
      expect(run1.status).toBe("completed");
      expect(run1.hops.length).toBeGreaterThan(1);
      expect(run1.spawnedBlockUids.length).toBe(1);
      expect(run1.worktrees.map((w) => w.repoName)).toContain(
        "daniel/agent-roam",
      );

      dispose();
    });

    expectNoDiagnostics(artifact);
  });

  it("renders the clean empty workspace at / with zero Solid 2.0 diagnostics", async () => {
    const { artifact } = await captureArtifact(() => {
      const history = memoryHistory("/");
      const Router = createAppRouter(history);
      render(() => (
        <RoamProvider persist={false}>
          <Router />
        </RoamProvider>
      ));
      flush();

      expect(history.get()).toBe("/");
      expect(screen.getByTestId("roam-view")).toBeInTheDocument();
      expect(screen.getByTestId("roam-graph-canvas")).toBeInTheDocument();
      expect(screen.getByTestId("empty-workspace")).toBeInTheDocument();
      expect(screen.getByTestId("new-graph-btn")).toBeInTheDocument();
    });

    expectNoDiagnostics(artifact);
  });
});
