import { compare as compareAddress } from "./address.ts";
import type { NoteLike } from "./links.ts";

export function match(
  notes: Readonly<Record<string, NoteLike>>,
  rawQuery: string,
): string[] {
  const query = rawQuery.trim().toLowerCase();
  if (query.length === 0) return [];

  return Object.keys(notes)
    .filter((addr) => {
      const text = notes[addr]?.text ?? "";
      return (
        addr.toLowerCase().includes(query) ||
        text.toLowerCase().includes(query)
      );
    })
    .sort(compareAddress);
}
