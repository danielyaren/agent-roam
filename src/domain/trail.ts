export const MAX_TRAIL = 15;

export interface TrailEntry {
  address: string;
  from: string | null;
}

function cap(entries: readonly TrailEntry[]): TrailEntry[] {
  if (entries.length > MAX_TRAIL) {
    return entries.slice(entries.length - MAX_TRAIL);
  }
  return [...entries];
}

export function push(
  trail: readonly TrailEntry[],
  address: string,
  from: string | null,
): TrailEntry[] {
  const last = trail.at(-1);
  if (last && last.address === address) {
    return [...trail];
  }
  return cap([...trail, { address, from }]);
}

export function expandToTrail(
  trail: readonly TrailEntry[],
  address: string,
  from: string,
): TrailEntry[] {
  const withFrom = push(trail, from, null);
  return push(withFrom, address, from);
}
