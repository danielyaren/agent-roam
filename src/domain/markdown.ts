export type Token =
  | { kind: "bold"; text: string }
  | { kind: "italic"; text: string }
  | { kind: "underline"; text: string }
  | { kind: "code"; text: string }
  | { kind: "ref"; text: string }
  | { kind: "break" }
  | { kind: "plain"; text: string };

const CODE_LBRACKET = 91;
const CODE_ASTERISK = 42;
const CODE_BACKTICK = 96;
const CODE_UNDERSCORE = 95;
const CODE_NEWLINE = 10;

function findClosing(input: string, start: number, delim: string): number {
  const closeIdx = input.indexOf(delim, start);
  if (closeIdx <= start) return -1;
  return closeIdx;
}

export function tokenize(input: string): Token[] {
  const len = input.length;
  const tokens: Token[] = [];
  let plainStart = 0;
  let i = 0;

  const flushPlain = (end: number) => {
    if (end > plainStart) {
      tokens.push({ kind: "plain", text: input.slice(plainStart, end) });
    }
  };

  while (i < len) {
    const code = input.charCodeAt(i);

    if (code === CODE_LBRACKET && input.charCodeAt(i + 1) === CODE_LBRACKET) {
      const closeIdx = findClosing(input, i + 2, "]]");
      if (closeIdx !== -1) {
        flushPlain(i);
        tokens.push({ kind: "ref", text: input.slice(i + 2, closeIdx).trim() });
        i = closeIdx + 2;
        plainStart = i;
        continue;
      }
      i += 2;
      continue;
    }

    if (code === CODE_ASTERISK) {
      if (input.charCodeAt(i + 1) === CODE_ASTERISK) {
        const closeIdx = findClosing(input, i + 2, "**");
        if (closeIdx !== -1) {
          flushPlain(i);
          tokens.push({ kind: "bold", text: input.slice(i + 2, closeIdx) });
          i = closeIdx + 2;
          plainStart = i;
          continue;
        }
        i += 2;
        continue;
      }
      const closeIdx = findClosing(input, i + 1, "*");
      if (closeIdx !== -1) {
        flushPlain(i);
        tokens.push({ kind: "italic", text: input.slice(i + 1, closeIdx) });
        i = closeIdx + 1;
        plainStart = i;
        continue;
      }
      i += 1;
      continue;
    }

    if (code === CODE_BACKTICK) {
      const closeIdx = findClosing(input, i + 1, "`");
      if (closeIdx !== -1) {
        flushPlain(i);
        tokens.push({ kind: "code", text: input.slice(i + 1, closeIdx) });
        i = closeIdx + 1;
        plainStart = i;
        continue;
      }
      i += 1;
      continue;
    }

    if (code === CODE_UNDERSCORE && input.charCodeAt(i + 1) === CODE_UNDERSCORE) {
      const closeIdx = findClosing(input, i + 2, "__");
      if (closeIdx !== -1) {
        flushPlain(i);
        tokens.push({ kind: "underline", text: input.slice(i + 2, closeIdx) });
        i = closeIdx + 2;
        plainStart = i;
        continue;
      }
      i += 2;
      continue;
    }

    if (code === CODE_NEWLINE) {
      flushPlain(i);
      tokens.push({ kind: "break" });
      i += 1;
      plainStart = i;
      continue;
    }

    i += 1;
  }

  flushPlain(len);
  return tokens;
}

export function references(input: string): string[] {
  if (!input.includes("[[")) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const token of tokenize(input)) {
    if (token.kind === "ref" && token.text.length > 0 && !seen.has(token.text)) {
      seen.add(token.text);
      out.push(token.text);
    }
  }
  return out;
}

function hasMarkup(input: string): boolean {
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    if (
      c === CODE_LBRACKET ||
      c === CODE_ASTERISK ||
      c === CODE_BACKTICK ||
      c === CODE_UNDERSCORE ||
      c === CODE_NEWLINE
    ) {
      return true;
    }
  }
  return false;
}

export function plain(input: string): string {
  if (!hasMarkup(input)) return input;
  const tokens = tokenize(input);
  let out = "";
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    out += token.kind === "break" ? " " : token.text;
  }
  return out;
}
