import { createMemo, createSignal, For, Show } from "solid-js";
import type { ExecutionStatus } from "../domain/types.ts";
import { useSlipbox } from "../state/slipbox.tsx";

export interface StructureBoardProps {
  structureUuid: string;
}

const STATUS_OPTIONS: ExecutionStatus[] = [
  "idle",
  "queued",
  "running",
  "blocked",
  "approval_gate",
  "done",
];

export function StructureBoard(props: StructureBoardProps) {
  const slipbox = useSlipbox();
  const [pickerOpen, setPickerOpen] = createSignal(false);
  const [query, setQuery] = createSignal("");

  const targets = createMemo(() =>
    slipbox.transcludedTargetsOf(props.structureUuid),
  );

  const candidates = createMemo(() => {
    const q = query().trim();
    if (!q) return [];
    const existing = new Set(targets());
    return slipbox
      .matchNodes(q, 12)
      .filter(
        (uuid) =>
          uuid !== props.structureUuid &&
          !existing.has(uuid) &&
          slipbox.nodes[uuid]?.luhmannId !== null,
      )
      .slice(0, 8);
  });

  return (
    <div class="structure-board" data-structure-board={props.structureUuid}>
      <div class="structure-board-head">
        <span class="section-label">
          {`Transcluded nodes (${targets().length}) — birth IDs preserved`}
        </span>
        <button
          type="button"
          class="btn btn-ghost btn-xs"
          onClick={() => setPickerOpen((v) => !v)}
        >
          {pickerOpen() ? "Close picker" : "+ Add to Structure Note"}
        </button>
      </div>

      <Show when={pickerOpen()}>
        <div class="structure-picker">
          <input
            class="link-input"
            value={query()}
            onInput={(e) => setQuery(e.currentTarget.value)}
            placeholder="Search node by ID or title to transclude (e.g. 4b or 2c1)…"
          />
          <Show when={query().trim().length > 0}>
            <div class="link-results">
              <Show
                when={candidates().length > 0}
                fallback={<div class="search-count">no matching nodes</div>}
              >
                <For each={candidates()}>
                  {(uuid) => {
                    const n = () => slipbox.nodes[uuid];
                    return (
                      <button
                        type="button"
                        class="index-row"
                        onClick={() => {
                          slipbox.addTransclusion(props.structureUuid, uuid);
                          setQuery("");
                          setPickerOpen(false);
                        }}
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
      </Show>

      <Show
        when={targets().length > 0}
        fallback={
          <div class="structure-empty">
            No transcluded nodes yet. Pull tasks or notes in by reference
            without moving or renumbering them.
          </div>
        }
      >
        <div class="structure-list">
          <For each={targets()}>
            {(targetUuid) => {
              const target = createMemo(() => slipbox.nodes[targetUuid]);
              return (
                <Show when={target()}>
                  {(node) => (
                    <div
                      class="structure-row"
                      data-transcluded-uuid={targetUuid}
                    >
                      <button
                        type="button"
                        class="structure-id-chip"
                        title={`Jump to canonical ${node().luhmannId}`}
                        onClick={() => slipbox.jump(targetUuid)}
                      >
                        {node().luhmannId ?? "draft"}
                      </button>

                      <input
                        class="structure-title-input"
                        aria-label={`Title for ${node().luhmannId ?? targetUuid}`}
                        value={node().title}
                        onInput={(e) =>
                          slipbox.updateNode(targetUuid, {
                            title: e.currentTarget.value,
                          })
                        }
                      />

                      <select
                        class={["status-select", `status-${node().status}`]}
                        aria-label={`Status for ${node().luhmannId ?? targetUuid}`}
                        value={node().status}
                        onChange={(e) =>
                          slipbox.updateNode(targetUuid, {
                            status: e.currentTarget.value as ExecutionStatus,
                          })
                        }
                      >
                        <For each={STATUS_OPTIONS}>
                          {(st) => <option value={st}>{st.replace("_", " ")}</option>}
                        </For>
                      </select>

                      <Show
                        when={
                          node().kind === "task" || node().kind === "spike"
                        }
                      >
                        <button
                          type="button"
                          class="btn btn-ghost btn-xs"
                          disabled={node().status === "running"}
                          onClick={() => slipbox.runAgent(targetUuid)}
                        >
                          {node().status === "running" ? "Running…" : "▶ Run"}
                        </button>
                      </Show>

                      <button
                        type="button"
                        class="btn btn-ghost btn-xs"
                        title="Remove from structure note (keeps canonical node)"
                        onClick={() =>
                          slipbox.removeTransclusion(
                            props.structureUuid,
                            targetUuid,
                          )
                        }
                      >
                        ×
                      </button>
                    </div>
                  )}
                </Show>
              );
            }}
          </For>
        </div>
      </Show>
    </div>
  );
}
