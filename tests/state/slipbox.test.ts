import { captureArtifact, expectNoDiagnostics } from "@solidjs/diagnostics";
import { createRoot, flush } from "solid-js";
import { describe, expect, it } from "vitest";
import { MockAgentRuntimeAdapter } from "../../src/domain/agentRuntime.ts";
import { MemoryStorageAdapter } from "../../src/domain/storage.ts";
import { createSlipboxState } from "../../src/state/slipbox.tsx";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("createSlipboxState (Luhmann Agent Outliner)", () => {
  it("handles draft accept/discard, transclusions, parallel runs, steering, and promotion with zero Solid 2.0 diagnostics", async () => {
    const { artifact } = await captureArtifact(async () => {
      const { state, dispose } = createRoot((dispose) => ({
        state: createSlipboxState({
          initialWorkspace: "engineering",
          storage: new MemoryStorageAdapter(),
          runtime: new MockAgentRuntimeAdapter(20),
        }),
        dispose,
      }));
      flush();

      // 1. Seed data loaded
      expect(state.nodes["n-4a2"]?.luhmannId).toBe("4a2");
      expect(state.nodes["n-s24"]?.kind).toBe("structure");

      // 2. Draft rejection leaves no numbering gaps; acceptance mints next permanent ID
      expect(state.nodes["n-draft-1"]?.luhmannId).toBeNull();
      state.discardDraft("n-draft-1");
      flush();
      expect(state.nodes["n-draft-1"]).toBeUndefined();

      const minted = state.acceptDraft("n-draft-2");
      flush();
      expect(minted).toBe("4a3a");
      expect(state.nodes["n-draft-2"]?.luhmannId).toBe("4a3a");
      expect(state.nodes["n-draft-2"]?.status).toBe("idle");

      // 3. Transcluded structure note S-24 shares canonical nodes without renumbering
      expect(state.transcludedTargetsOf("n-s24")).toEqual([
        "n-4a1",
        "n-4a2",
        "n-9b2",
      ]);
      state.updateNode("n-9b2", { title: "Fix Safari 18 SameSite cookie header" });
      flush();
      expect(state.nodes["n-9b2"]?.title).toBe(
        "Fix Safari 18 SameSite cookie header",
      );
      expect(state.nodes["n-9b2"]?.luhmannId).toBe("9b2");

      // 4. Parallel agent runs on 4a2 and 9b2 + live human steering + no cursor clobbering
      state.startEditText("n-4b");
      flush();
      expect(state.editingTextFor()).toBe("n-4b");

      const runId4a2 = state.runAgent("n-4a2");
      const runId9b2 = state.runAgent("n-9b2");
      flush();
      expect(runId4a2).not.toBeNull();
      expect(runId9b2).not.toBeNull();
      expect(state.nodes["n-4a2"]?.status).toBe("running");
      expect(state.nodes["n-9b2"]?.status).toBe("running");
      // Editing focus on n-4b must not be clobbered
      expect(state.editingTextFor()).toBe("n-4b");

      // Live steer on 9b2 referencing [[2c1]] updates trace AND Context Compiler token budget
      const tokensBefore = state.compiledContextFor("n-9b2").usedTokens;
      state.steerAgent("n-9b2", "Reuse Redis rate limiter [[2c1]]");
      flush();
      const tokensAfter = state.compiledContextFor("n-9b2").usedTokens;
      expect(tokensAfter).toBeGreaterThan(tokensBefore);

      // Wait for both simulated runs to complete
      await sleep(220);
      flush();

      const run4a2 = state.runs[runId4a2!];
      const run9b2 = state.runs[runId9b2!];
      expect(run4a2?.status).toBe("completed");
      expect(run9b2?.status).toBe("completed");
      expect(run9b2?.trace.some((e) => e.type === "human_steer")).toBe(true);
      expect(
        run9b2?.trace.some((e) =>
          e.detail.includes("Reuse Redis rate limiter [[2c1]]"),
        ),
      ).toBe(true);
      expect(state.editingTextFor()).toBe("n-4b");

      // 5. Promote trace event on 4a2 mints 4a2a without mutating sibling IDs
      const promotable = run4a2!.trace.find((e) => e.promotable);
      expect(promotable).toBeDefined();
      const promotedUuid = state.promoteTraceEvent(runId4a2!, promotable!.id);
      flush();
      expect(promotedUuid).not.toBeNull();
      expect(state.nodes[promotedUuid!]?.luhmannId).toBe("4a2a");
      expect(state.nodes["n-4a3"]?.luhmannId).toBe("4a3");

      // 6. Auto-draft subtasks appends unnumbered draft children
      const drafted = await state.autoDraftSubtasks("n-4b");
      flush();
      expect(drafted.length).toBeGreaterThanOrEqual(2);
      for (const dUuid of drafted) {
        expect(state.nodes[dUuid]?.luhmannId).toBeNull();
        expect(state.nodes[dUuid]?.status).toBe("draft");
      }

      dispose();
    });

    expectNoDiagnostics(artifact);
  });
});
