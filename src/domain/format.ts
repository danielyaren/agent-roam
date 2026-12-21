export const COMPOSER_TEXTAREA_ID = "composer-textarea-input";
export const NOTE_EDIT_TEXTAREA_ID = "note-edit-textarea-input";

export interface WrapResult {
  text: string;
  selection: [number, number];
}

export function wrap(
  text: string,
  selection: readonly [number, number],
  left: string,
  right: string,
): WrapResult {
  const lo = Math.min(selection[0], selection[1]);
  const hi = Math.max(selection[0], selection[1]);

  const before = text.slice(0, lo);
  const selected = text.slice(lo, hi);
  const after = text.slice(hi);

  const newLo = lo + left.length;
  const newHi = newLo + selected.length;

  return {
    text: before + left + selected + right + after,
    selection: [newLo, newHi],
  };
}
