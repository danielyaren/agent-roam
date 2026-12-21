import { describe, expect, it } from "vitest";
import {
  children,
  compare,
  depth,
  deriveChild,
  parent,
  tokenize,
} from "../../src/domain/address.ts";

function box(addrs: readonly string[]): Record<string, Record<string, never>> {
  const out: Record<string, Record<string, never>> = {};
  for (const a of addrs) {
    out[a] = {};
  }
  return out;
}

describe("Address", () => {
  describe("tokenize — split an address into alternating runs", () => {
    it("single numeric token", () => {
      expect(tokenize("10")).toEqual(["10"]);
    });
    it("number then letter", () => {
      expect(tokenize("1a")).toEqual(["1", "a"]);
    });
    it("deep alternating address", () => {
      expect(tokenize("1a2b")).toEqual(["1", "a", "2", "b"]);
    });
    it("multi-digit and multi-letter runs stay grouped", () => {
      expect(tokenize("12ab3")).toEqual(["12", "ab", "3"]);
    });
  });

  describe("depth — how many levels deep an address sits", () => {
    it("root is depth 1", () => {
      expect(depth("1")).toBe(1);
    });
    it("grandchild is depth 3", () => {
      expect(depth("1a2")).toBe(3);
    });
  });

  describe("parent — drop the last token", () => {
    it("root has no parent", () => {
      expect(parent("1")).toBeNull();
    });
    it("parent of 1a is 1", () => {
      expect(parent("1a")).toBe("1");
    });
    it("parent of 1a2b is 1a2", () => {
      expect(parent("1a2b")).toBe("1a2");
    });
  });

  describe("children — direct children only, not grandchildren", () => {
    it("finds direct children and skips deeper descendants", () => {
      expect(
        children("1", box(["1", "1a", "1b", "1a1", "1a2", "2"])).sort(),
      ).toEqual(["1a", "1b"]);
    });
    it("a note with no children returns []", () => {
      expect(children("1a", box(["1", "1a"]))).toEqual([]);
    });
  });

  describe("compare — hierarchical ordering (numbers count, letters by length then alpha)", () => {
    it("numeric tokens compare as numbers, not strings (2 < 10)", () => {
      expect(compare("2", "10")).toBe(-1);
    });
    it("a parent sorts before its own child", () => {
      expect(compare("1a", "1a1")).toBe(-1);
    });
    it("sorting a mixed box yields depth-first hierarchical order", () => {
      expect(
        ["10", "2", "1a10", "1a2", "1", "1a", "1a2b", "1a2a"].sort(compare),
      ).toEqual(["1", "1a", "1a2", "1a2a", "1a2b", "1a10", "2", "10"]);
    });
  });

  describe("deriveChild — the address a NEW child would receive", () => {
    it("first child of a numeric note is lettered 'a'", () => {
      expect(deriveChild("1", box(["1"]))).toBe("1a");
    });
    it("first child of a lettered note is numbered '1'", () => {
      expect(deriveChild("1a", box(["1", "1a"]))).toBe("1a1");
    });
    it("next numeric child continues the count (1a1,1a2,1a3 -> 1a4)", () => {
      expect(deriveChild("1a", box(["1a", "1a1", "1a2", "1a3"]))).toBe("1a4");
    });
    it("counts numerically, so after 1a9 comes 1a10", () => {
      expect(deriveChild("1a", box(["1a", "1a9"]))).toBe("1a10");
    });
    it("next lettered child advances the letter (a,b -> c)", () => {
      expect(deriveChild("1", box(["1", "1a", "1b"]))).toBe("1c");
    });
    it("letters roll over like spreadsheet columns (z -> aa)", () => {
      expect(deriveChild("1", box(["1", "1z"]))).toBe("1aa");
    });
    it("rolls over multi-letter carry (az -> ba, zz -> aaa)", () => {
      expect(deriveChild("1", box(["1", "1az"]))).toBe("1ba");
      expect(deriveChild("1", box(["1", "1zz"]))).toBe("1aaa");
    });
    it("grandchild of a numeric-ending note is lettered (4b1 -> 4b1a)", () => {
      expect(deriveChild("4b1", box(["4b1"]))).toBe("4b1a");
    });
    it("only DIRECT children influence the derived suffix", () => {
      expect(deriveChild("1a", box(["1a", "1a1", "1a1a"]))).toBe("1a2");
    });
  });
});
