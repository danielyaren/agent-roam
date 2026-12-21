import { describe, expect, it } from "vitest";
import { expandToTrail, MAX_TRAIL, push } from "../../src/domain/trail.ts";

describe("Trail", () => {
  it("pushes entries and skips consecutive duplicates", () => {
    let trail = push([], "1", null);
    trail = push(trail, "1", null);
    trail = push(trail, "2", null);
    trail = push(trail, "1", null);
    expect(trail).toEqual([
      { address: "1", from: null },
      { address: "2", from: null },
      { address: "1", from: null },
    ]);
  });

  it("caps trail length at MAX_TRAIL (15)", () => {
    let trail: ReturnType<typeof push> = [];
    for (let i = 1; i <= 20; i++) {
      trail = push(trail, String(i), null);
    }
    expect(trail).toHaveLength(MAX_TRAIL);
    expect(trail[0]?.address).toBe("6");
    expect(trail.at(-1)?.address).toBe("20");
  });

  it("expandToTrail records source and target hop without duplicating source", () => {
    let trail = expandToTrail([], "3", "1");
    expect(trail).toEqual([
      { address: "1", from: null },
      { address: "3", from: "1" },
    ]);
    trail = expandToTrail(trail, "8", "3");
    expect(trail).toEqual([
      { address: "1", from: null },
      { address: "3", from: "1" },
      { address: "8", from: "3" },
    ]);
  });
});
