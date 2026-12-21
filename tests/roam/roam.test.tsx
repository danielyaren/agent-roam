import { captureArtifact, expectNoDiagnostics } from "@solidjs/diagnostics";
import { memoryHistory } from "@solidjs/router";
import { fireEvent, render, screen } from "@solidjs/testing-library";
import { createRoot, flush } from "solid-js";
import { describe, expect, it } from "vitest";
import { MemoryStorageAdapter } from "../../src/domain/storage.ts";
import { createRoamSeed } from "../../src/roam/seeds.ts";
import { createRoamState } from "../../src/roam/state.tsx";
import { planGraphTraversal } from "../../src/roam/traversal.ts";
import { createAppRouter } from "../../src/router.tsx";
import { SlipboxProvider } from "../../src/state/slipbox.tsx";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("Roam Research multi-graph agent mockup", () => {
  it("traverses across mounted graphs and respects unmounted graph boundaries", () => {
    const seed = createRoamSeed();

    // All 3 graphs mounted -> b-day-2 reaches infra-runbooks (Redis Rate Limiter)
    const fullPlan = planGraphTraversal(
      "b-day-2",
      seed.pages,
      seed.blocks,
      new Set(["core-api", "web-client", "infra-runbooks"]),
      2,
    );
    expect(fullPlan.some((h) => h.graphId === "infra-runbooks")).toBe(true);
    expect(fullPlan.some((h) => h.via === "cross_graph")).toBe(true);

    // Unmount infra-runbooks -> agent stays inside core-api + web-client
    const restrictedPlan = planGraphTraversal(
      "b-day-2",
      seed.pages,
      seed.blocks,
      new Set(["core-api", "web-client"]),
      2,
    );
    expect(restrictedPlan.some((h) => h.graphId === "infra-runbooks")).toBe(
      false,
    );
  });

  it("dispatches concurrent agents from blocks and synthesizes child output blocks", async () => {
    const { artifact } = await captureArtifact(async () => {
      const { state, dispose } = createRoot((dispose) => ({
        state: createRoamState({ stepDelayMs: 15 }),
        dispose,
      }));
      flush();

      const ag1 = state.dispatchAgent("b-day-2");
      const ag2 = state.dispatchAgent("b-day-3");
      flush();

      expect(ag1).not.toBeNull();
      expect(ag2).not.toBeNull();
      expect(state.agentList().length).toBe(2);

      await sleep(220);
      flush();

      const run1 = state.agents[ag1!]!;
      const run2 = state.agents[ag2!]!;
      expect(run1.status).toBe("completed");
      expect(run2.status).toBe("completed");
      expect(run1.hops.length).toBeGreaterThan(2);
      expect(run1.spawnedBlockUids.length).toBe(1);

      const spawned = state.blocks[run1.spawnedBlockUids[0]!]!;
      expect(spawned.parentUid).toBe("b-day-2");
      expect(spawned.agentGenerated).toBe(true);

      // Agent traversing core-api + infra-runbooks provisions worktrees for linked repos
      const wtRepos = run1.worktrees.map((w) => w.repoName);
      expect(wtRepos).toContain("acme/core-api");
      expect(wtRepos).toContain("acme/auth-sdk");
      expect(wtRepos).toContain("acme/terraform-edge");

      // Linking a new repository to a mounted graph updates Active Repo Scope immediately
      expect(
        state.linkRepoToGraph("core-api", {
          name: "acme/passkey-crypto",
          defaultBranch: "main",
          access: "read-only",
        }),
      ).toBe(true);
      flush();
      expect(
        state.mountedRepos().some((r) => r.name === "acme/passkey-crypto"),
      ).toBe(true);

      const added = state
        .reposForGraph("core-api")
        .find((r) => r.name === "acme/passkey-crypto")!;
      state.toggleRepoAccess("core-api", added.id);
      flush();
      expect(
        state
          .reposForGraph("core-api")
          .find((r) => r.id === added.id)?.access,
      ).toBe("read-write");

      state.unlinkRepoFromGraph("core-api", added.id);
      flush();
      expect(
        state.mountedRepos().some((r) => r.name === "acme/passkey-crypto"),
      ).toBe(false);

      dispose();
    });

    expectNoDiagnostics(artifact);
  });

  it("navigates to /roam via the Roam Graph tab with zero Solid 2.0 diagnostics", async () => {
    const { artifact } = await captureArtifact(() => {
      const history = memoryHistory("/");
      const Router = createAppRouter(history);
      render(() => (
        <SlipboxProvider
          initialWorkspace="engineering"
          storage={new MemoryStorageAdapter()}
        >
          <Router />
        </SlipboxProvider>
      ));
      flush();

      fireEvent.click(screen.getByRole("tab", { name: "Roam Graph" }));
      flush();

      expect(history.get()).toBe("/roam");
      expect(screen.getByTestId("roam-view")).toBeInTheDocument();
      expect(screen.getByTestId("roam-graph-canvas")).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Dec 19, 2026" }),
      ).toBeInTheDocument();
    });

    expectNoDiagnostics(artifact);
  });
});
