import { describe, expect, it } from "vitest";
import {
  buildLayout,
  computeLines,
  estimateHeight,
  linePairs,
  visibleRows,
} from "../../src/domain/layout.ts";
import { build as buildLinks } from "../../src/domain/links.ts";

describe("Layout", () => {
  it("estimates depth-1 rows at 62px and deeper rows at 41px", () => {
    expect(estimateHeight("1")).toBe(62);
    expect(estimateHeight("1a")).toBe(41);
  });

  it("prefix-sums rows using measured heights where available", () => {
    const layout = buildLayout(["1", "1a", "2"], { "1a": 120 });
    expect(layout.rows).toEqual([
      { addr: "1", top: 0, height: 62 },
      { addr: "1a", top: 62, height: 120 },
      { addr: "2", top: 182, height: 62 },
    ]);
    expect(layout.total).toBe(244);
  });

  it("filters visible rows including overscan", () => {
    const layout = buildLayout(["1", "1a", "2"], {
      "1": 1000,
      "1a": 1000,
      "2": 1000,
    });
    expect(visibleRows(layout.rows, 0, 100).map((r) => r.addr)).toEqual(["1"]);
    expect(visibleRows(layout.rows, 1200, 100).map((r) => r.addr)).toEqual([
      "1",
      "1a",
      "2",
    ]);
  });

  it("computes deduplicated connector pairs and vertical line spans", () => {
    const graph = buildLinks({
      "1": { text: "to [[2]]" },
      "2": { text: "back to [[1]] and [[3]]" },
      "3": { text: "plain" },
    });
    const expanded = new Set(["1", "2"]);
    const pairs = linePairs(graph, expanded);
    expect(pairs).toEqual([["1", "2"]]);

    const rows = [
      { addr: "1", top: 0, height: 100 },
      { addr: "2", top: 300, height: 100 },
    ];
    expect(computeLines(rows, pairs)).toEqual([{ top: 50, height: 300 }]);
  });
});
