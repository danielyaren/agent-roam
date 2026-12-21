import { createMemo, onSettled, Show } from "solid-js";
import type { ExecutionStatus, NodeKind } from "../domain/types.ts";
import { useSlipbox } from "../state/slipbox.tsx";
import { Composer } from "./Composer.tsx";
import { NoteExpanded } from "./NoteExpanded.tsx";
import { TraceDrawer } from "./TraceDrawer.tsx";

export interface NoteRowProps {
  uuid: string;
  observeEl: (el: HTMLElement, uuid: string) => () => void;
}

const KIND_SHORT: Record<NodeKind, string> = {
  domain: "dom",
  task: "task",
  note: "note",
  structure: "str",
  spike: "spike",
};

const STATUS_LABEL: Record<ExecutionStatus, string> = {
  idle: "idle",
  draft: "draft",
  queued: "queued",
  running: "running",
  blocked: "blocked",
  approval_gate: "approval",
  done: "done",
};

export function NoteRow(props: NoteRowProps) {
  const slipbox = useSlipbox();
  let rootEl: HTMLDivElement | undefined;

  onSettled(() => {
    if (!rootEl) return;
    return props.observeEl(rootEl, props.uuid);
  });

  const node = createMemo(() => slipbox.nodes[props.uuid]);
  const noteDepth = createMemo(() => slipbox.entryDepthOf(props.uuid));
  const padLeft = createMemo(() => 24 + (noteDepth() - 1) * 22);
  const isExpanded = createMemo(() => slipbox.isExpanded(props.uuid));
  const isSelected = createMemo(() => slipbox.selectedUuid() === props.uuid);
  const isNew = createMemo(() => slipbox.lastInserted() === props.uuid);
  const showComposer = createMemo(() => slipbox.composerFor() === props.uuid);
  const isDraft = createMemo(() => node()?.luhmannId === null);
  const hasRuns = createMemo(() => slipbox.runsForNode(props.uuid).length > 0);
  const canRun = createMemo(() => {
    const k = node()?.kind;
    return k === "task" || k === "spike";
  });

  const metaText = createMemo(() => {
    const outCount = slipbox.forwardRefsOf(props.uuid).length;
    const inCount = slipbox.backRefsOf(props.uuid).length;
    const parts: string[] = [];
    if (outCount > 0) parts.push(`→ ${outCount}`);
    if (inCount > 0) parts.push(`← ${inCount}`);
    return parts.join(" · ");
  });

  const domId = createMemo(() => {
    const id = node()?.luhmannId;
    return id ? `note-${id}` : `note-${props.uuid}`;
  });

  const rowDomId = createMemo(() => {
    const id = node()?.luhmannId;
    return id ? `row-${id}` : `row-${props.uuid}`;
  });

  return (
    <Show when={node()}>
      {(n) => (
        <div
          ref={(el) => {
            rootEl = el;
          }}
          class={[
            "note-group",
            {
              "depth-1": noteDepth() === 1,
              "is-selected": isSelected(),
              "is-draft": isDraft(),
              "is-structure": n().kind === "structure",
            },
          ]}
          id={domId()}
          data-uuid={props.uuid}
          data-addr={n().luhmannId ?? "draft"}
        >
          <div class="note-row-line">
            <button
              type="button"
              class={["note-header-row", { "just-inserted": isNew() }]}
              id={rowDomId()}
              style={{ "padding-left": `${padLeft()}px` }}
              onClick={() => slipbox.toggleExpand(props.uuid)}
            >
              <Show
                when={n().luhmannId !== null}
                fallback={<span class="draft-badge">draft</span>}
              >
                <span class="note-address">{n().luhmannId}</span>
              </Show>

              <span class={["kind-chip", `kind-${n().kind}`]}>
                {KIND_SHORT[n().kind]}
              </span>

              <span
                class={["status-dot", `status-${n().status}`]}
                title={`Status: ${STATUS_LABEL[n().status]}`}
              />

              <span class="note-title-text">{n().title}</span>

              <Show when={n().worktreeBranch}>
                {(branch) => (
                  <span class="worktree-pill" title="Git worktree branch">
                    {`⌥ ${branch()}`}
                  </span>
                )}
              </Show>

              <Show when={(n().externalDriftCommits ?? 0) > 0}>
                <span
                  class="drift-badge"
                  title="Commits made outside Slipbox in your IDE"
                >
                  {`${n().externalDriftCommits} IDE commits`}
                </span>
              </Show>

              <Show when={n().status === "approval_gate"}>
                <span class="gate-badge">approval gate</span>
              </Show>

              <Show when={n().status === "blocked"}>
                <span class="blocked-badge">blocked</span>
              </Show>

              <span class="note-meta">{metaText()}</span>
            </button>

            <div class="row-quick-actions">
              <Show when={isDraft()}>
                <button
                  type="button"
                  class="btn btn-primary btn-xs"
                  title="Accept draft and mint permanent Luhmann ID"
                  onClick={(e) => {
                    e.stopPropagation();
                    slipbox.acceptDraft(props.uuid);
                  }}
                >
                  Accept
                </button>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs"
                  title="Discard provisional draft"
                  onClick={(e) => {
                    e.stopPropagation();
                    slipbox.discardDraft(props.uuid);
                  }}
                >
                  Discard
                </button>
              </Show>

              <Show when={canRun() && !isDraft()}>
                <button
                  type="button"
                  class={[
                    "btn btn-xs",
                    n().status === "running" ? "btn-running" : "btn-ghost",
                  ]}
                  title={
                    n().status === "running"
                      ? "Agent running"
                      : `Run agent on ${n().luhmannId}`
                  }
                  disabled={n().status === "running"}
                  onClick={(e) => {
                    e.stopPropagation();
                    slipbox.runAgent(props.uuid);
                  }}
                >
                  {n().status === "running" ? "● Running" : "▶ Run"}
                </button>
              </Show>

              <button
                type="button"
                class="gap-button"
                title="Zoom / hoist branch"
                onClick={(e) => {
                  e.stopPropagation();
                  slipbox.hoistNode(
                    slipbox.hoistedUuid() === props.uuid ? null : props.uuid,
                  );
                }}
              >
                ⤢
              </button>

              <button
                type="button"
                class="gap-button"
                title="Insert a child node here"
                onClick={(e) => {
                  e.stopPropagation();
                  slipbox.openComposer(props.uuid);
                }}
              >
                +
              </button>
            </div>
          </div>

          <Show when={isExpanded()}>
            <NoteExpanded
              uuid={props.uuid}
              padLeft={padLeft()}
              isNew={isNew()}
            />
          </Show>

          <Show when={hasRuns()}>
            <TraceDrawer uuid={props.uuid} padLeft={padLeft()} />
          </Show>

          <Show when={showComposer()}>
            <Composer parentUuid={props.uuid} padLeft={padLeft()} />
          </Show>
        </div>
      )}
    </Show>
  );
}
