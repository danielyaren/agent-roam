import { createMemo, For, onSettled, Show, untrack } from "solid-js";
import { NOTE_EDIT_TEXTAREA_ID, wrap } from "../domain/format.ts";
import type { ExecutionStatus } from "../domain/types.ts";
import { useSlipbox } from "../state/slipbox.tsx";
import { FormatToolbar } from "./FormatToolbar.tsx";
import { LinkPicker } from "./LinkPicker.tsx";
import { NoteText } from "./NoteText.tsx";
import { StructureBoard } from "./StructureBoard.tsx";

export interface NoteExpandedProps {
  uuid: string;
  padLeft: number;
  isNew: boolean;
}

const STATUS_OPTIONS: ExecutionStatus[] = [
  "idle",
  "queued",
  "running",
  "blocked",
  "approval_gate",
  "done",
];

function InlineEditor(props: {
  uuid: string;
  initialTitle: string;
  initialBody: string;
}) {
  const slipbox = useSlipbox();
  let textareaEl: HTMLTextAreaElement | undefined;

  onSettled(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) textareaEl?.focus();
    });
    return () => {
      active = false;
    };
  });

  const handleFormat = (left: string, right: string) => {
    const el = textareaEl;
    if (!el) return;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const res = wrap(el.value, [start, end], left, right);
    el.value = res.text;
    slipbox.updateNode(props.uuid, { body: res.text });
    el.focus();
    el.setSelectionRange(res.selection[0], res.selection[1]);
  };

  return (
    <div class="edit-wrap">
      <input
        class="note-title-edit"
        aria-label="Node title"
        defaultValue={untrack(() => props.initialTitle)}
        onInput={(e) =>
          slipbox.updateNode(props.uuid, { title: e.currentTarget.value })
        }
      />
      <FormatToolbar onFormat={handleFormat} />
      <textarea
        ref={(el) => {
          textareaEl = el;
        }}
        class="note-text-edit"
        id={NOTE_EDIT_TEXTAREA_ID}
        defaultValue={untrack(() => props.initialBody)}
        onInput={(e) =>
          slipbox.updateNode(props.uuid, { body: e.currentTarget.value })
        }
        rows={3}
      />
      <div class="edit-done-row">
        <button
          type="button"
          class="btn btn-primary btn-xs"
          onClick={() => slipbox.stopEditText()}
        >
          Done editing
        </button>
      </div>
    </div>
  );
}

export function NoteExpanded(props: NoteExpandedProps) {
  const slipbox = useSlipbox();

  const node = createMemo(() => slipbox.nodes[props.uuid]);
  const backlinks = createMemo(() => slipbox.backRefsOf(props.uuid));
  const blockers = createMemo(() => slipbox.blockersOf(props.uuid));
  const isEditing = createMemo(() => slipbox.editingTextFor() === props.uuid);
  const showLinkPicker = createMemo(() => slipbox.linkInputFor() === props.uuid);

  return (
    <Show when={node()}>
      {(n) => (
        <div
          class="note-expanded"
          style={{ "padding-left": `${props.padLeft + 12}px` }}
        >
          <Show
            when={isEditing()}
            fallback={
              <div
                class="note-text-rendered"
                onClick={() => slipbox.startEditText(props.uuid)}
              >
                <NoteText
                  text={n().body}
                  onFollow={(target) => slipbox.expandTo(target, props.uuid)}
                />
              </div>
            }
          >
            <InlineEditor
              uuid={props.uuid}
              initialTitle={untrack(() => n().title)}
              initialBody={untrack(() => n().body)}
            />
          </Show>

          <Show when={n().codeAnchors.length > 0}>
            <div class="anchor-row">
              <For each={n().codeAnchors}>
                {(anchor) => (
                  <span class="anchor-chip" title={`${anchor.repo}:${anchor.filePath}`}>
                    {`⌘ ${anchor.filePath}${anchor.symbolOrCommit ? ` · ${anchor.symbolOrCommit}` : ""}`}
                  </span>
                )}
              </For>
            </div>
          </Show>

          <Show when={blockers().length > 0}>
            <div class="blocker-row">
              <span class="section-label inline">Blocked by:</span>
              <For each={blockers()}>
                {(bUuid) => {
                  const bn = () => slipbox.nodes[bUuid];
                  return (
                    <button
                      type="button"
                      class="btn btn-ghost btn-xs"
                      onClick={() => slipbox.expandTo(bUuid, props.uuid)}
                    >
                      {`⊘ ${bn()?.luhmannId ?? bUuid} ${bn()?.title ?? ""}`}
                    </button>
                  );
                }}
              </For>
            </div>
          </Show>

          <div class="note-actions">
            <Show when={n().kind === "task" || n().kind === "spike"}>
              <button
                type="button"
                class="btn btn-primary btn-xs"
                disabled={n().status === "running"}
                onClick={() => slipbox.runAgent(props.uuid)}
              >
                {n().status === "running" ? "● Running…" : "▶ Run Agent"}
              </button>
            </Show>

            <Show when={n().kind === "task" || n().kind === "domain"}>
              <button
                type="button"
                class="btn btn-ghost btn-xs"
                onClick={() => void slipbox.autoDraftSubtasks(props.uuid)}
              >
                ✦ Auto-Draft Subtasks
              </button>
            </Show>

            <Show when={n().luhmannId !== null}>
              <select
                class={["status-select", `status-${n().status}`]}
                aria-label="Execution status"
                value={n().status}
                onChange={(e) =>
                  slipbox.updateNode(props.uuid, {
                    status: e.currentTarget.value as ExecutionStatus,
                  })
                }
              >
                <For each={STATUS_OPTIONS}>
                  {(st) => <option value={st}>{st.replace("_", " ")}</option>}
                </For>
              </select>
            </Show>

            <button
              type="button"
              class="btn btn-ghost btn-xs"
              onClick={() => slipbox.toggleLinkInput(props.uuid)}
            >
              + Reference
            </button>

            <button
              type="button"
              class="btn btn-ghost btn-xs"
              onClick={() => slipbox.openComposer(props.uuid)}
            >
              + Child
            </button>

            <Show when={props.isNew}>
              <span class="badge">
                <span class="dot" />
                just minted
              </span>
            </Show>
          </div>

          <Show when={showLinkPicker()}>
            <LinkPicker fromUuid={props.uuid} />
          </Show>

          <Show when={n().kind === "structure"}>
            <StructureBoard structureUuid={props.uuid} />
          </Show>

          <Show when={backlinks().length > 0}>
            <div>
              <div class="section-label">Referenced by</div>
              <div class="chip-row">
                <For each={backlinks()}>
                  {(bUuid) => {
                    const bn = () => slipbox.nodes[bUuid];
                    return (
                      <button
                        type="button"
                        class="btn btn-ghost btn-xs"
                        onClick={() => slipbox.expandTo(bUuid, props.uuid)}
                      >
                        {`← ${bn()?.luhmannId ?? "draft"}`}
                      </button>
                    );
                  }}
                </For>
              </div>
            </div>
          </Show>
        </div>
      )}
    </Show>
  );
}
