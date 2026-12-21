import { useLocation, useNavigate } from "@solidjs/router";
import { createMemo, For, onSettled, Show } from "solid-js";
import { useSlipbox } from "../state/slipbox.tsx";

export function GotoModal() {
  const slipbox = useSlipbox();
  const location = useLocation();
  const navigate = useNavigate();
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

  const query = createMemo(() => (slipbox.gotoQuery() ?? "").trim());
  const results = createMemo(() => {
    const q = query();
    return q.length > 0 ? slipbox.matchNodes(q, 8) : [];
  });

  const handleJump = (uuid: string) => {
    slipbox.jump(uuid);
    if (location.pathname !== "/") {
      navigate("/");
    }
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const hit = slipbox.submitGoto();
      if (hit && location.pathname !== "/") {
        navigate("/");
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      slipbox.closeGoto();
    }
  };

  return (
    <div class="goto-overlay" onClick={() => slipbox.closeGoto()}>
      <div class="goto-box" onClick={(e) => e.stopPropagation()}>
        <input
          ref={(el) => {
            inputEl = el;
          }}
          class="goto-input"
          id="goto-input"
          value={slipbox.gotoQuery() ?? ""}
          onInput={(e) => slipbox.setGotoQuery(e.currentTarget.value)}
          onKeyDown={handleKeyDown}
          placeholder="Jump to a node — ID (4a2, S-24) or text…"
        />
        <Show
          when={query().length > 0}
          fallback={
            <div class="goto-hint">
              Type a Luhmann ID (e.g. 4a2, 2c1, S-24) or keyword, then Enter.
            </div>
          }
        >
          <Show
            when={results().length > 0}
            fallback={<div class="goto-hint">no matches</div>}
          >
            <div class="goto-results">
              <For each={results()}>
                {(uuid) => {
                  const n = () => slipbox.nodes[uuid];
                  return (
                    <button
                      type="button"
                      class="index-row"
                      onClick={() => handleJump(uuid)}
                    >
                      <span class="addr">{n()?.luhmannId ?? "draft"}</span>
                      <span class="snippet">{n()?.title ?? ""}</span>
                    </button>
                  );
                }}
              </For>
            </div>
          </Show>
        </Show>
      </div>
    </div>
  );
}
