import { describe, expect, it } from "vitest";
import { match } from "../../src/domain/search.ts";

const NOTES = {
  "10": { text: "Computing patterns" },
  "1": { text: "Communication systems" },
  "2": { text: "Power and trust" },
  "1a": { text: "Systems reproduce via Communication" },
};

describe("Search.match", () => {
  it("returns empty array for blank or whitespace queries", () => {
    expect(match(NOTES, "")).toEqual([]);
    expect(match(NOTES, "   ")).toEqual([]);
  });

  it("matches case-insensitively on address or text and sorts by address", () => {
    expect(match(NOTES, "communication")).toEqual(["1", "1a"]);
    expect(match(NOTES, "1")).toEqual(["1", "1a", "10"]);
  });
});
