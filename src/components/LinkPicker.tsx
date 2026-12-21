import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import { useSlipbox } from "../state/slipbox.tsx";

export interface LinkPickerProps {
  fromUuid: string;
}

export function LinkPicker(props: LinkPickerProps) {
  const slipbox = useSlipbox();
  const [linkText, setLinkText] = createSignal("");
  let inputEl: HTMLInputElement | undefined;

  onSettled(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) inputEl?.focus();
    });
    return () => {
      active = false;
    };
  });

  const query = createMemo(() => linkText().trim());

  const candidates = createMemo(() => {
    const q = query();
    if (q.length === 0) return [];
    const alreadyLinked = new Set(slipbox.forwardRefsOf(props.fromUuid));
    return slipbox
      .matchNodes(q, 10 + alreadyLinked.size)
      .filter(
        (uuid) =>
          uuid !== props.fromUuid &&
          !alreadyLinked.has(uuid) &&
          slipbox.nodes[uuid]?.luhmannId !== null,
      )
      .slice(0, 8);
  });

  return (
    <div class="link-picker">
      <input
        ref={(el) => {
          inputEl = el;
        }}
        class="link-input"
        value={linkText()}
        onInput={(e) => setLinkText(e.currentTarget.value)}
        placeholder="search by ID or text, e.g. 2c1 or “Redis”"
      />
      <Show when={query().length > 0}>
        <div class="link-results">
          <Show
            when={candidates().length > 0}
            fallback={<div class="search-count">no matches</div>}
          >
            <For each={candidates()}>
              {(uuid) => {
                const n = () => slipbox.nodes[uuid];
                return (
                  <button
                    type="button"
                    class="index-row"
                    onClick={() => slipbox.chooseLink(props.fromUuid, uuid)}
                  >
                    <span class="addr">{n()?.luhmannId ?? "draft"}</span>
                    <span class="snippet">{n()?.title ?? ""}</span>
                  </button>
                );
              }}
            </For>
          </Show>
        </div>
      </Show>
    </div>
  );
}
