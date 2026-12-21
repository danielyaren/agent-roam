import { describe, expect, it } from "vitest";
import {
  buildSortKey,
  compare,
  mintNextChildId,
  mintNextSiblingId,
} from "../../src/domain/address.ts";
import { compileContextForNode } from "../../src/domain/context.ts";
import { buildOutlineEntries } from "../../src/domain/outline.ts";
import { createEngineeringSeed } from "../../src/domain/seeds.ts";

describe("Luhmann Agent Outliner domain invariants", () => {
  it("orders 4a1, 4a2, 4a10, 4b, S-24 accurately and builds matching sortKeys", () => {
    const ids = ["4b", "4a10", "S-24", "4a2", "4a1", "S-2", "2c1"];
    const byCompare = [...ids].sort(compare);
    expect(byCompare).toEqual(["2c1", "4a1", "4a2", "4a10", "4b", "S-2", "S-24"]);

    const bySortKey = [...ids].sort((a, b) =>
      buildSortKey(a).localeCompare(buildSortKey(b)),
    );
    expect(bySortKey).toEqual(byCompare);
  });

  it("mints next child & sibling IDs without collisions and skips null drafts", () => {
    const existing = ["4", "4a", "4a1", "4a2", "4a10", null, undefined];
    expect(mintNextChildId("4a", existing)).toBe("4a11");
    expect(mintNextChildId("4a2", existing)).toBe("4a2a");
    expect(mintNextChildId("4", existing)).toBe("4b");

    expect(mintNextSiblingId("4a2", existing)).toBe("4a11");
    expect(mintNextSiblingId("4", existing)).toBe("5");
    expect(mintNextSiblingId("S-24", ["S-24", "S-25"])).toBe("S-26");
  });

  it("orders provisional drafts directly under their parent without numbering", () => {
    const seed = createEngineeringSeed();
    const entries = buildOutlineEntries(seed.nodes, seed.edges);
    const ids = entries.map((e) => seed.nodes[e.uuid]!.luhmannId ?? `draft:${e.uuid}`);

    const idx4a3 = ids.indexOf("4a3");
    expect(idx4a3).toBeGreaterThan(-1);
    expect(ids[idx4a3 + 1]).toBe("draft:n-draft-1");
    expect(ids[idx4a3 + 2]).toBe("draft:n-draft-2");
    expect(entries[idx4a3 + 1]!.depth).toBe(entries[idx4a3]!.depth + 1);
  });

  it("compiles ancestry spine, explicit refs, upstream blocker summaries, and code anchors with toggles", () => {
    const seed = createEngineeringSeed();

    // 4a2 has ancestry 4 -> 4a -> 4a2, refs 2c1 & 4a1a, and code anchors
    const bundle4a2 = compileContextForNode("n-4a2", seed.nodes, seed.edges);
    const itemIds = bundle4a2.items.map((i) => i.id);
    expect(itemIds).toContain("node:n-4");
    expect(itemIds).toContain("node:n-4a");
    expect(itemIds).toContain("node:n-4a2");
    expect(itemIds).toContain("ref:n-2c1");
    expect(itemIds).toContain("ref:n-4a1a");
    expect(bundle4a2.items.some((i) => i.kind === "code_anchor")).toBe(true);

    // Excluding a referenced item reduces token count immediately
    const excluded = new Set(["ref:n-2c1"]);
    const bundleTrimmed = compileContextForNode(
      "n-4a2",
      seed.nodes,
      seed.edges,
      excluded,
    );
    expect(bundleTrimmed.usedTokens).toBeLessThan(bundle4a2.usedTokens);
    expect(bundleTrimmed.includedUuids).not.toContain("n-2c1");

    // 4a3 is blocked by 4a2 -> should include 4a2 as collapsed dependency_summary
    const bundle4a3 = compileContextForNode("n-4a3", seed.nodes, seed.edges);
    const depItem = bundle4a3.items.find(
      (i) => i.kind === "dependency_summary" && i.nodeUuid === "n-4a2",
    );
    expect(depItem).toBeDefined();
    expect(depItem!.detail).toBe(seed.nodes["n-4a2"]!.summary);
  });
});
