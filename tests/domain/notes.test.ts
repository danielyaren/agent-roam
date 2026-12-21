import { describe, expect, it } from "vitest";
import { parent } from "../../src/domain/address.ts";
import { references } from "../../src/domain/markdown.ts";
import { createSeedNotes, GENERATED_COUNT } from "../../src/domain/notes.ts";

describe("Notes.createSeedNotes", () => {
  it("produces 53 curated + 1947 generated notes = 2000 notes", () => {
    const notes = createSeedNotes();
    expect(Object.keys(notes)).toHaveLength(53 + GENERATED_COUNT);
    expect(Object.keys(notes)).toHaveLength(2000);
  });

  it("ensures every non-root note's parent exists and every reference points to a real note", () => {
    const notes = createSeedNotes();
    for (const [addr, note] of Object.entries(notes)) {
      const p = parent(addr);
      if (p !== null) {
        expect(Object.hasOwn(notes, p)).toBe(true);
      }
      for (const ref of references(note.text)) {
        expect(Object.hasOwn(notes, ref)).toBe(true);
      }
    }
  });
});
