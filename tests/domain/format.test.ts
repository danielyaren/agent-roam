import { describe, expect, it } from "vitest";
import { wrap } from "../../src/domain/format.ts";

describe("Format.wrap", () => {
  it("wraps a selected range and adjusts selection offsets", () => {
    expect(wrap("hello world", [6, 11], "**", "**")).toEqual({
      text: "hello **world**",
      selection: [8, 13],
    });
  });

  it("handles reversed selection ranges", () => {
    expect(wrap("hello world", [11, 6], "*", "*")).toEqual({
      text: "hello *world*",
      selection: [7, 12],
    });
  });

  it("inserts empty delimiters at cursor when nothing is selected", () => {
    expect(wrap("hello ", [6, 6], "__", "__")).toEqual({
      text: "hello ____",
      selection: [8, 8],
    });
  });
});
