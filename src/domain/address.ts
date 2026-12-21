function isDigitCode(code: number): boolean {
  return code >= 48 && code <= 57;
}

export function tokenize(addr: string): string[] {
  const len = addr.length;
  if (len === 0) return [];

  const tokens: string[] = [];
  let start = 0;
  let prevDigit = isDigitCode(addr.charCodeAt(0));

  for (let i = 1; i < len; i++) {
    const curDigit = isDigitCode(addr.charCodeAt(i));
    if (curDigit !== prevDigit) {
      tokens.push(addr.slice(start, i));
      start = i;
      prevDigit = curDigit;
    }
  }
  tokens.push(addr.slice(start));
  return tokens;
}

export function depth(addr: string): number {
  const len = addr.length;
  if (len === 0) return 0;

  let runs = 1;
  let prevDigit = isDigitCode(addr.charCodeAt(0));
  for (let i = 1; i < len; i++) {
    const curDigit = isDigitCode(addr.charCodeAt(i));
    if (curDigit !== prevDigit) {
      runs++;
      prevDigit = curDigit;
    }
  }
  return runs;
}

function compareTokenSlices(
  a: string,
  aStart: number,
  aEnd: number,
  b: string,
  bStart: number,
  bEnd: number,
): number {
  const aNum = isDigitCode(a.charCodeAt(aStart));
  const bNum = isDigitCode(b.charCodeAt(bStart));

  if (aNum && bNum) {
    let aNZ = aStart;
    while (aNZ < aEnd && a.charCodeAt(aNZ) === 48) aNZ++;
    let bNZ = bStart;
    while (bNZ < bEnd && b.charCodeAt(bNZ) === 48) bNZ++;

    const aLen = aEnd - aNZ;
    const bLen = bEnd - bNZ;
    if (aLen !== bLen) return aLen < bLen ? -1 : 1;

    for (let k = 0; k < aLen; k++) {
      const ca = a.charCodeAt(aNZ + k);
      const cb = b.charCodeAt(bNZ + k);
      if (ca !== cb) return ca < cb ? -1 : 1;
    }
    return 0;
  }

  if (!aNum && !bNum) {
    const aLen = aEnd - aStart;
    const bLen = bEnd - bStart;
    if (aLen !== bLen) return aLen < bLen ? -1 : 1;

    for (let k = 0; k < aLen; k++) {
      const ca = a.charCodeAt(aStart + k);
      const cb = b.charCodeAt(bStart + k);
      if (ca !== cb) return ca < cb ? -1 : 1;
    }
    return 0;
  }

  return aNum ? -1 : 1;
}

function nextRunEnd(s: string, start: number): number {
  const len = s.length;
  const kind = isDigitCode(s.charCodeAt(start));
  let i = start + 1;
  while (i < len && isDigitCode(s.charCodeAt(i)) === kind) {
    i++;
  }
  return i;
}

export function compare(a: string, b: string): number {
  if (a === b) return 0;

  let ia = 0;
  let ib = 0;
  const lenA = a.length;
  const lenB = b.length;

  while (ia < lenA && ib < lenB) {
    const ea = nextRunEnd(a, ia);
    const eb = nextRunEnd(b, ib);
    const ord = compareTokenSlices(a, ia, ea, b, ib, eb);
    if (ord !== 0) return ord;
    ia = ea;
    ib = eb;
  }

  if (ia === lenA && ib === lenB) return 0;
  return ia === lenA ? -1 : 1;
}

export function parent(addr: string): string | null {
  const len = addr.length;
  if (len <= 1) return null;

  const lastDigit = isDigitCode(addr.charCodeAt(len - 1));
  let i = len - 2;
  while (i >= 0 && isDigitCode(addr.charCodeAt(i)) === lastDigit) {
    i--;
  }
  return i < 0 ? null : addr.slice(0, i + 1);
}

export function children(
  addr: string,
  notes: Readonly<Record<string, unknown>>,
): string[] {
  return Object.keys(notes).filter((a) => parent(a) === addr);
}

function nextAlpha(s: string): string {
  const chars = Array.from(s);
  let carry = true;
  for (let i = chars.length - 1; i >= 0 && carry; i--) {
    const ch = chars[i]!;
    if (ch === "z") {
      chars[i] = "a";
    } else {
      chars[i] = String.fromCharCode(ch.charCodeAt(0) + 1);
      carry = false;
    }
  }
  return carry ? "a" + chars.join("") : chars.join("");
}

export function deriveChild(
  parentAddr: string,
  notes: Readonly<Record<string, unknown>>,
): string {
  const childIsNum =
    parentAddr.length === 0 ||
    !isDigitCode(parentAddr.charCodeAt(parentAddr.length - 1));

  let maxSuffix: string | null = null;
  for (const key of Object.keys(notes)) {
    if (
      key.length > parentAddr.length &&
      key.startsWith(parentAddr) &&
      parent(key) === parentAddr
    ) {
      const suffix = key.slice(parentAddr.length);
      if (
        maxSuffix === null ||
        compareTokenSlices(
          suffix,
          0,
          suffix.length,
          maxSuffix,
          0,
          maxSuffix.length,
        ) > 0
      ) {
        maxSuffix = suffix;
      }
    }
  }

  if (maxSuffix === null) {
    return parentAddr + (childIsNum ? "1" : "a");
  }

  if (childIsNum) {
    const parsed = Number.parseInt(maxSuffix, 10);
    return parentAddr + String((Number.isNaN(parsed) ? 0 : parsed) + 1);
  }
  return parentAddr + nextAlpha(maxSuffix);
}

export function buildSortKey(luhmannId: string | null): string {
  if (!luhmannId) return "";
  const tokens = tokenize(luhmannId);
  return tokens
    .map((tok) => {
      if (isDigitCode(tok.charCodeAt(0))) {
        const stripped = tok.replace(/^0+/, "") || "0";
        return `0${stripped.padStart(6, "0")}`;
      }
      return `1${String(tok.length).padStart(2, "0")}${tok}`;
    })
    .join(".");
}

function collectExistingSet(
  existingIds: Iterable<string | null | undefined>,
): Set<string> {
  const set = new Set<string>();
  for (const id of existingIds) {
    if (typeof id === "string" && id.length > 0) {
      set.add(id);
    }
  }
  return set;
}

export function mintNextChildId(
  parentId: string,
  existingIds: Iterable<string | null | undefined>,
): string {
  const existing = collectExistingSet(existingIds);
  const childIsNum =
    parentId.length === 0 ||
    !isDigitCode(parentId.charCodeAt(parentId.length - 1));

  let maxSuffix: string | null = null;
  for (const key of existing) {
    const isDirectChild =
      parentId.length === 0
        ? parent(key) === null && /^\d+$/.test(key)
        : key.length > parentId.length &&
          key.startsWith(parentId) &&
          parent(key) === parentId;
    if (isDirectChild) {
      const suffix = key.slice(parentId.length);
      if (
        maxSuffix === null ||
        compareTokenSlices(
          suffix,
          0,
          suffix.length,
          maxSuffix,
          0,
          maxSuffix.length,
        ) > 0
      ) {
        maxSuffix = suffix;
      }
    }
  }

  let candidate: string;
  if (maxSuffix === null) {
    candidate = parentId + (childIsNum ? "1" : "a");
  } else if (childIsNum) {
    const parsed = Number.parseInt(maxSuffix, 10);
    candidate = parentId + String((Number.isNaN(parsed) ? 0 : parsed) + 1);
  } else {
    candidate = parentId + nextAlpha(maxSuffix);
  }

  // Collision guard in case of unusual custom IDs
  while (existing.has(candidate)) {
    const suffix = candidate.slice(parentId.length);
    if (childIsNum) {
      const parsed = Number.parseInt(suffix, 10);
      candidate = parentId + String((Number.isNaN(parsed) ? 0 : parsed) + 1);
    } else {
      candidate = parentId + nextAlpha(suffix);
    }
  }

  return candidate;
}

export function mintNextSiblingId(
  siblingId: string,
  existingIds: Iterable<string | null | undefined>,
): string {
  const existing = collectExistingSet(existingIds);
  const p = parent(siblingId);
  if (p !== null) {
    return mintNextChildId(p, existing);
  }

  // Handle prefixed structure IDs like "S-24"
  const prefixMatch = /^([A-Za-z]+-)(\d+)$/.exec(siblingId);
  if (prefixMatch) {
    const prefix = prefixMatch[1]!;
    let maxNum = Number.parseInt(prefixMatch[2]!, 10);
    for (const id of existing) {
      if (id.startsWith(prefix)) {
        const rest = id.slice(prefix.length);
        if (/^\d+$/.test(rest)) {
          const n = Number.parseInt(rest, 10);
          if (n > maxNum) maxNum = n;
        }
      }
    }
    return `${prefix}${maxNum + 1}`;
  }

  // Top-level numeric branch
  return mintNextChildId("", existing);
}
