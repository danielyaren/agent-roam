import {
  captureArtifact,
  expectNoDiagnostics,
  expectRerunBudget,
} from "@solidjs/diagnostics";
import { memoryHistory } from "@solidjs/router";
import { fireEvent, render, screen } from "@solidjs/testing-library";
import { createEffect, createRoot, flush } from "solid-js";
import { describe, expect, it } from "vitest";
import { compare as compareAddress } from "../../src/domain/address.ts";
import {
  buildLayout,
  findRowByAddr,
  visibleRowRange,
} from "../../src/domain/layout.ts";
import { createSeedNotes } from "../../src/domain/notes.ts";
import { MemoryStorageAdapter } from "../../src/domain/storage.ts";
import { createAppRouter } from "../../src/router.tsx";
import { createSlipboxState, SlipboxProvider } from "../../src/state/slipbox.tsx";

describe("Performance & binary search invariants", () => {
  it("visibleRowRange and findRowByAddr handle empty, boundary, and missing inputs", () => {
    expect(visibleRowRange([], 0, 900)).toEqual({ start: 0, end: 0 });
    expect(findRowByAddr([], "1")).toBeUndefined();

    const seed = createSeedNotes();
    const sorted = Object.keys(seed).sort(compareAddress);
    const { rows } = buildLayout(sorted, {});

    const range0 = visibleRowRange(rows, 0, 900);
    expect(range0.start).toBe(0);
    expect(range0.end).toBeGreaterThan(20);
    expect(range0.end).toBeLessThan(80);

    const mid = rows[1000]!;
    expect(findRowByAddr(rows, mid.addr)).toEqual(mid);
    expect(findRowByAddr(rows, "999zzz")).toBeUndefined();
  });

  it("sub-row pixel scrolling within overscan triggers zero visibleAddrs/spacer re-runs", async () => {
    const { result, artifact } = await captureArtifact(() => {
      let observerRuns = 0;
      const { state, dispose } = createRoot((dispose) => {
        const s = createSlipboxState({
          initialWorkspace: "classic",
          storage: new MemoryStorageAdapter(),
        });
        createEffect(
          () => [s.visibleAddrs(), s.topSpacer(), s.bottomSpacer()] as const,
          () => {
            observerRuns++;
          },
          { name: "visibleWindowObserver" },
        );
        return { state: s, dispose };
      });
      flush();

      const baseScroll = 500;
      state.setViewportMetrics(baseScroll, 900);
      flush();
      const baselineRuns = observerRuns;

      for (let i = 1; i <= 50; i++) {
        state.setViewportMetrics(baseScroll + i * 0.2, 900);
        flush();
      }

      expect(observerRuns).toBe(baselineRuns);
      dispose();
      return observerRuns - baselineRuns;
    });

    expect(result).toBe(0);
    expectNoDiagnostics(artifact);
    expectRerunBudget(artifact, 1, { scope: "visibleWindowObserver" });
  });

  it("50 rapid inline-edit keystrokes and 50 search queries run with zero Solid 2.0 diagnostics", async () => {
    const { artifact } = await captureArtifact(() => {
      const { state, dispose } = createRoot((dispose) => ({
        state: createSlipboxState({
          initialWorkspace: "classic",
          storage: new MemoryStorageAdapter(),
        }),
        dispose,
      }));
      flush();

      const targetUuid = state.resolveUuid("1")!;
      let text = "Drafting prose ";
      for (let i = 0; i < 50; i++) {
        text += i % 10 === 0 ? "[[2]] " : "x";
        state.updateNode(targetUuid, { body: text });
        flush();
      }

      const queries = ["a", "co", "comm", "1a2a", "institution"];
      for (let i = 0; i < 50; i++) {
        const hits = state.matchNodes(queries[i % queries.length]!);
        expect(hits.length).toBeGreaterThan(0);
      }

      dispose();
    });

    expectNoDiagnostics(artifact);
  });

  it("Header search caps rendered dropdown rows at 50 while reporting total match count", async () => {
    const { artifact } = await captureArtifact(() => {
      const history = memoryHistory("/");
      const Router = createAppRouter(history);
      const { container } = render(() => (
        <SlipboxProvider
          initialWorkspace="classic"
          storage={new MemoryStorageAdapter()}
        >
          <Router />
        </SlipboxProvider>
      ));
      flush();

      const searchInput = screen.getByPlaceholderText(
        "search IDs, tasks, or notes…",
      ) as HTMLInputElement;
      fireEvent.input(searchInput, { target: { value: "a" } });
      flush();

      const renderedRows = container.querySelectorAll(".search-dropdown .index-row");
      expect(renderedRows.length).toBe(50);
      expect(
        container.querySelector(".search-dropdown")?.textContent,
      ).toMatch(/showing first 50 of \d+ — type more to narrow/);
    });

    expectNoDiagnostics(artifact);
  });
});
