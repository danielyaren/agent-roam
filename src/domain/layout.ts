import { compare as compareAddress } from "./address.ts";
import { forwardOf, type Graph } from "./links.ts";

export const LIST_VIEWPORT_ID = "list-viewport";
export const OVERSCAN = 800;

export interface Row {
  addr: string;
  top: number;
  height: number;
}

export interface RowRange {
  start: number;
  end: number;
}

export interface Line {
  top: number;
  height: number;
}

export function estimateHeight(addr: string): number {
  const len = addr.length;
  if (len === 0) return 41;
  const firstDigit = addr.charCodeAt(0) >= 48 && addr.charCodeAt(0) <= 57;
  for (let i = 1; i < len; i++) {
    const code = addr.charCodeAt(i);
    if ((code >= 48 && code <= 57) !== firstDigit) return 41;
  }
  return 62;
}

export function buildLayout(
  sortedAddrs: readonly string[],
  heights: Readonly<Record<string, number>>,
): { rows: Row[]; total: number } {
  const rows: Row[] = new Array<Row>(sortedAddrs.length);
  let y = 0;

  for (let i = 0; i < sortedAddrs.length; i++) {
    const addr = sortedAddrs[i]!;
    const h = Object.hasOwn(heights, addr) ? heights[addr]! : estimateHeight(addr);
    rows[i] = { addr, top: y, height: h };
    y += h;
  }

  return { rows, total: y };
}

export function visibleRowRange(
  rows: readonly Row[],
  scrollTop: number,
  viewportH: number,
): RowRange {
  const n = rows.length;
  if (n === 0) return { start: 0, end: 0 };

  const top = scrollTop - OVERSCAN;
  const bottom = scrollTop + viewportH + OVERSCAN;

  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const r = rows[mid]!;
    if (r.top + r.height <= top) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  const start = lo;

  lo = start;
  hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (rows[mid]!.top < bottom) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }

  return { start, end: lo };
}

export function visibleRows(
  rows: readonly Row[],
  scrollTop: number,
  viewportH: number,
): Row[] {
  const { start, end } = visibleRowRange(rows, scrollTop, viewportH);
  return rows.slice(start, end);
}

export function findRowByAddr(
  rows: readonly Row[],
  addr: string,
): Row | undefined {
  let lo = 0;
  let hi = rows.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const row = rows[mid]!;
    const cmp = compareAddress(row.addr, addr);
    if (cmp === 0) return row;
    if (cmp < 0) lo = mid + 1;
    else hi = mid - 1;
  }
  return undefined;
}

export function linePairs(
  graph: Graph,
  expanded: ReadonlySet<string>,
): Array<[string, string]> {
  if (expanded.size < 2) return [];

  const seen = new Set<string>();
  const pairs: Array<[string, string]> = [];

  for (const addr of expanded) {
    for (const target of forwardOf(graph, addr)) {
      if (target === addr || !expanded.has(target)) continue;
      const a = addr <= target ? addr : target;
      const b = addr <= target ? target : addr;
      const key = `${a}\0${b}`;
      if (!seen.has(key)) {
        seen.add(key);
        pairs.push([a, b]);
      }
    }
  }

  return pairs;
}

export function computeLines(
  rows: readonly Row[],
  pairs: ReadonlyArray<readonly [string, string]>,
): Line[] {
  if (pairs.length === 0) return [];

  const lines: Line[] = [];
  for (const [a, b] of pairs) {
    const ra = findRowByAddr(rows, a);
    const rb = findRowByAddr(rows, b);
    if (!ra || !rb) continue;
    const y1 = ra.top + ra.height / 2;
    const y2 = rb.top + rb.height / 2;
    lines.push({
      top: Math.min(y1, y2),
      height: Math.max(2, Math.abs(y2 - y1)),
    });
  }

  return lines;
}
