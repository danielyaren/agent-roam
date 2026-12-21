import { compare as compareAddress } from "./address.ts";
import { references } from "./markdown.ts";

export interface NoteLike {
  text: string;
}

export interface Graph {
  forward: Record<string, string[]>;
  back: Record<string, string[]>;
}

export function build(notes: Readonly<Record<string, NoteLike>>): Graph {
  const forward: Record<string, string[]> = {};
  const back: Record<string, string[]> = {};

  for (const addr of Object.keys(notes)) {
    const note = notes[addr];
    if (!note) continue;
    const targets = references(note.text).filter(
      (link) => link !== addr && Object.hasOwn(notes, link),
    );
    forward[addr] = targets;
    for (const to of targets) {
      const list = back[to];
      if (list) {
        list.push(addr);
      } else {
        back[to] = [addr];
      }
    }
  }

  for (const to of Object.keys(back)) {
    back[to]!.sort(compareAddress);
  }

  return { forward, back };
}

function sameStringList(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function updateForNote(
  graph: Graph,
  notes: Readonly<Record<string, NoteLike>>,
  addr: string,
  isNew = false,
): Graph | null {
  const note = notes[addr];
  if (!note) return null;

  const prevForward = forwardOf(graph, addr);
  const nextForward = references(note.text).filter(
    (link) => link !== addr && Object.hasOwn(notes, link),
  );

  const forwardChanged = isNew || !sameStringList(prevForward, nextForward);

  // A newly added address may resolve previously broken [[addr]] refs in existing notes.
  const newlyResolvedSources: string[] = [];
  if (isNew) {
    for (const [src, srcNote] of Object.entries(notes)) {
      if (
        src !== addr &&
        srcNote.text.includes("[[") &&
        references(srcNote.text).includes(addr)
      ) {
        newlyResolvedSources.push(src);
      }
    }
  }

  if (!forwardChanged && newlyResolvedSources.length === 0) {
    return null;
  }

  const forward: Record<string, string[]> = { ...graph.forward };
  const back: Record<string, string[]> = { ...graph.back };

  if (forwardChanged) {
    for (const oldTo of prevForward) {
      if (!nextForward.includes(oldTo)) {
        const filtered = (back[oldTo] ?? []).filter((s) => s !== addr);
        if (filtered.length > 0) {
          back[oldTo] = filtered;
        } else {
          delete back[oldTo];
        }
      }
    }
    for (const newTo of nextForward) {
      if (!prevForward.includes(newTo)) {
        back[newTo] = [...(back[newTo] ?? []), addr].sort(compareAddress);
      }
    }
    forward[addr] = nextForward;
  }

  for (const src of newlyResolvedSources) {
    const srcNote = notes[src];
    if (!srcNote) continue;
    forward[src] = references(srcNote.text).filter(
      (link) => link !== src && Object.hasOwn(notes, link),
    );
    const curBack = back[addr] ?? [];
    if (!curBack.includes(src)) {
      back[addr] = [...curBack, src].sort(compareAddress);
    }
  }

  return { forward, back };
}

export function forwardOf(graph: Graph, addr: string): readonly string[] {
  return Object.hasOwn(graph.forward, addr) ? graph.forward[addr]! : [];
}

export function backOf(graph: Graph, addr: string): readonly string[] {
  return Object.hasOwn(graph.back, addr) ? graph.back[addr]! : [];
}

export function total(graph: Graph): number {
  let count = 0;
  for (const links of Object.values(graph.forward)) {
    count += links.length;
  }
  return count;
}
