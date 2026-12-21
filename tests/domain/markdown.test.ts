import { describe, expect, it } from "vitest";
import { plain, references, tokenize } from "../../src/domain/markdown.ts";

describe("Markdown", () => {
  describe("references", () => {
    it("finds a reference in prose", () => {
      expect(
        references(
          "A queue is a miniature institution [[1a2a]]: it settles who goes next.",
        ),
      ).toEqual(["1a2a"]);
    });

    it("keeps the order the prose mentions them in", () => {
      expect(references("see [[3]] and then [[1a]] and [[2b]]")).toEqual([
        "3",
        "1a",
        "2b",
      ]);
    });

    it("drops duplicates, keeping the first mention", () => {
      expect(
        references("[[1a]] leads to [[2]] and back to [[1a]]"),
      ).toEqual(["1a", "2"]);
    });

    it("trims whitespace inside the brackets", () => {
      expect(references("loose [[ 1a2 ]] reference")).toEqual(["1a2"]);
    });

    it("no references in plain text", () => {
      expect(references("nothing to see here")).toEqual([]);
    });

    it("an unclosed bracket pair is not a reference", () => {
      expect(references("an [[unclosed reference")).toEqual([]);
    });

    it("an empty pair is not a reference", () => {
      expect(references("empty [[]] pair")).toEqual([]);
    });

    it("the target need not exist — validity is the caller's call", () => {
      expect(references("points at [[9z9z]]")).toEqual(["9z9z"]);
    });
  });

  describe("plain", () => {
    it("strips emphasis markers", () => {
      expect(
        plain("evolution optimises **locally**, not *globally*"),
      ).toBe("evolution optimises locally, not globally");
    });

    it("strips code and underline markers", () => {
      expect(plain("call `build` on the __whole__ box")).toBe(
        "call build on the whole box",
      );
    });

    it("reduces a reference to its bare address", () => {
      expect(
        plain("a miniature institution [[1a2a]] settles it"),
      ).toBe("a miniature institution 1a2a settles it");
    });

    it("turns newlines into spaces so a preview stays one line", () => {
      expect(plain("first line\nsecond line")).toBe("first line second line");
    });

    it("leaves unmarked text alone", () => {
      expect(plain("nothing to strip")).toBe("nothing to strip");
    });
  });

  describe("tokenize", () => {
    it("parses mixed inline formatting and references", () => {
      expect(
        tokenize("Hello **bold** *italic* __under__ `code` [[1a]]\nnext"),
      ).toEqual([
        { kind: "plain", text: "Hello " },
        { kind: "bold", text: "bold" },
        { kind: "plain", text: " " },
        { kind: "italic", text: "italic" },
        { kind: "plain", text: " " },
        { kind: "underline", text: "under" },
        { kind: "plain", text: " " },
        { kind: "code", text: "code" },
        { kind: "plain", text: " " },
        { kind: "ref", text: "1a" },
        { kind: "break" },
        { kind: "plain", text: "next" },
      ]);
    });

    it("leaves empty markers as literal plain text", () => {
      expect(tokenize("**** `` __")).toEqual([
        { kind: "plain", text: "**** `` __" },
      ]);
    });
  });
});
