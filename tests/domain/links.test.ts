import { describe, expect, it } from "vitest";
import { backOf, build, forwardOf, total, updateForNote } from "../../src/domain/links.ts";
import type { Note } from "../../src/domain/notes.ts";

function box(entries: ReadonlyArray<readonly [string, string]>): Record<string, Note> {
  const out: Record<string, Note> = {};
  for (const [addr, text] of entries) {
    out[addr] = { text };
  }
  return out;
}

describe("Links", () => {
  describe("forward links", () => {
    it("a reference in the prose is a link", () => {
      const g = build(box([["1", "points at [[2]]"], ["2", "target"]]));
      expect(forwardOf(g, "1")).toEqual(["2"]);
    });

    it("several, in the order the prose mentions them", () => {
      const g = build(
        box([
          ["1", "points at [[3]] and then [[2]]"],
          ["2", "target"],
          ["3", "target"],
        ]),
      );
      expect(forwardOf(g, "1")).toEqual(["3", "2"]);
    });

    it("a note mentioned twice is linked once", () => {
      const g = build(box([["1", "[[2]] and again [[2]]"], ["2", "target"]]));
      expect(forwardOf(g, "1")).toEqual(["2"]);
    });

    it("a reference to an address no note occupies is not a link", () => {
      const g = build(box([["1", "points at [[9z]]"]]));
      expect(forwardOf(g, "1")).toEqual([]);
    });

    it("a note does not link to itself", () => {
      const g = build(box([["1", "points at [[1]]"]]));
      expect(forwardOf(g, "1")).toEqual([]);
    });

    it("prose with no references has no links", () => {
      const g = build(box([["1", "a thought, entire to itself"]]));
      expect(forwardOf(g, "1")).toEqual([]);
    });
  });

  describe("backlinks", () => {
    it("invert the references — the one thing a note's own text can't show", () => {
      const g = build(
        box([
          ["1", "points at [[3]]"],
          ["2", "also points at [[3]]"],
          ["3", "target, and says nothing about who points here"],
        ]),
      );
      expect(backOf(g, "3")).toEqual(["1", "2"]);
    });

    it("are ordered by address, not insertion", () => {
      const g = build(
        box([
          ["1", "target"],
          ["2", "points at [[1]]"],
          ["10", "points at [[1]]"],
        ]),
      );
      expect(backOf(g, "1")).toEqual(["2", "10"]);
    });

    it("a note nothing points at has none", () => {
      const g = build(box([["1", "alone"]]));
      expect(backOf(g, "1")).toEqual([]);
    });

    it("a broken reference is nobody's backlink", () => {
      const g = build(box([["1", "points at [[9z]]"]]));
      expect(backOf(g, "9z")).toEqual([]);
    });
  });

  describe("total", () => {
    it("counts every link once, ignoring broken ones", () => {
      const g = build(
        box([
          ["1", "points at [[2]] and [[3]]"],
          ["2", "points at [[3]]"],
          ["3", "points at [[9z]], which doesn't exist"],
        ]),
      );
      expect(total(g)).toBe(3);
    });
  });

  describe("updateForNote", () => {
    it("returns null when prose changes without changing effective links", () => {
      const notes = box([["1", "hello [[2]]"], ["2", "target"]]);
      const g = build(notes);
      notes["1"] = { text: "edited prose [[2]]" };
      expect(updateForNote(g, notes, "1")).toBeNull();
    });

    it("incrementally updates forward and backlinks on edit and new note resolution", () => {
      const notes = box([["1", "see [[2]] and [[1a]]"], ["2", "two"]]);
      const g1 = build(notes);
      expect(forwardOf(g1, "1")).toEqual(["2"]);

      notes["1a"] = { text: "new child linking to [[2]]" };
      const g2 = updateForNote(g1, notes, "1a", true)!;
      expect(g2).not.toBeNull();
      expect(forwardOf(g2, "1")).toEqual(["2", "1a"]);
      expect(backOf(g2, "1a")).toEqual(["1"]);
      expect(backOf(g2, "2")).toEqual(["1", "1a"]);
    });
  });
});
