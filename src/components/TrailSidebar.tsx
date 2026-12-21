import { createMemo, For, Show } from "solid-js";
import { useSlipbox } from "../state/slipbox.tsx";
import { ContextInspector } from "./ContextInspector.tsx";

export function TrailSidebar() {
  const slipbox = useSlipbox();
  const entries = createMemo(() => [...slipbox.trail()].reverse());
  const tab = createMemo(() => slipbox.rightPanelTab());

  return (
    <aside class="trail-aside">
      <div class="aside-tabs">
        <button
          type="button"
          class={["aside-tab", { "is-active": tab() === "context" }]}
          onClick={() => slipbox.setRightPanelTab("context")}
        >
          Context Compiler
        </button>
        <button
          type="button"
          class={["aside-tab", { "is-active": tab() === "trail" }]}
          onClick={() => slipbox.setRightPanelTab("trail")}
        >
          {entries().length > 0 ? `Trail (${entries().length})` : "Trail"}
        </button>
      </div>

      <Show
        when={tab() === "context"}
        fallback={
          <>
            <div class="trail-head">
              <div class="trail-title">Navigation Trail</div>
              <Show when={entries().length > 0}>
                <button
                  type="button"
                  class="trail-clear"
                  onClick={() => slipbox.clearTrail()}
                >
                  clear
                </button>
              </Show>
            </div>

            <Show
              when={entries().length > 0}
              fallback={
                <div class="trail-empty">
                  Follow a [[reference]] or &quot;referenced by&quot; link to
                  build a trail of what led you here.
                </div>
              }
            >
              <div class="trail-list">
                <For each={entries()}>
                  {(entry, i) => {
                    const resolved = () => slipbox.resolveUuid(entry.address);
                    const node = () => {
                      const u = resolved();
                      return u ? slipbox.nodes[u] : undefined;
                    };
                    return (
                      <div
                        class={["trail-card", { newest: i() === 0 }]}
                        onClick={() => slipbox.reopen(entry.address)}
                      >
                        <div class="trail-card-head">
                          <span class="trail-card-addr">{entry.address}</span>
                          <span class="trail-card-via">
                            {entry.from !== null
                              ? `via ${entry.from}`
                              : "entry point"}
                          </span>
                        </div>
                        <div class="trail-card-text">
                          {node()?.title ?? "(removed)"}
                        </div>
                      </div>
                    );
                  }}
                </For>
              </div>
            </Show>
          </>
        }
      >
        <ContextInspector />
      </Show>
    </aside>
  );
}
