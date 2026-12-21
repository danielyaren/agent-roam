import { createMemo, createSignal, onSettled } from "solid-js";
import { COMPOSER_TEXTAREA_ID, wrap } from "../domain/format.ts";
import type { NodeKind } from "../domain/types.ts";
import { useSlipbox } from "../state/slipbox.tsx";
import { FormatToolbar } from "./FormatToolbar.tsx";

export interface ComposerProps {
  parentUuid: string;
  padLeft: number;
}

export function Composer(props: ComposerProps) {
  const slipbox = useSlipbox();
  const [title, setTitle] = createSignal("");
  const [body, setBody] = createSignal("");
  const [kind, setKind] = createSignal<NodeKind>("task");
  const [asDraft, setAsDraft] = createSignal(false);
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

  const parentNode = createMemo(() => slipbox.nodes[props.parentUuid]);
  const derived = createMemo(() => slipbox.deriveNextChildId(props.parentUuid));

  const handleFormat = (left: string, right: string) => {
    const el = textareaEl;
    if (!el) return;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const res = wrap(el.value, [start, end], left, right);
    el.value = res.text;
    setBody(res.text);
    el.focus();
    el.setSelectionRange(res.selection[0], res.selection[1]);
  };

  const handleSubmit = () => {
    slipbox.submitComposer(props.parentUuid, {
      title: title(),
      body: body(),
      kind: kind(),
      asDraft: asDraft(),
    });
  };

  return (
    <div
      class="composer-wrap"
      style={{ "padding-left": `${props.padLeft + 12}px` }}
    >
      <div class="composer">
        <div class="composer-hint">
          inserting under{" "}
          <span class="addr">{parentNode()?.luhmannId ?? "draft"}</span> —{" "}
          {asDraft() ? (
            <span class="draft-badge">unnumbered draft</span>
          ) : (
            <>
              address will be <span class="addr strong">{derived()}</span>
            </>
          )}
        </div>

        <div class="composer-meta-row">
          <input
            class="composer-title-input"
            value={title()}
            onInput={(e) => setTitle(e.currentTarget.value)}
            placeholder="Short title (e.g. Implement WebAuthn challenge TTL)…"
          />
          <select
            class="status-select"
            aria-label="Node kind"
            value={kind()}
            onChange={(e) => setKind(e.currentTarget.value as NodeKind)}
          >
            <option value="task">task</option>
            <option value="note">note</option>
            <option value="spike">spike</option>
            <option value="domain">domain</option>
            <option value="structure">structure</option>
          </select>
          <label class="draft-toggle">
            <input
              type="checkbox"
              checked={asDraft()}
              onChange={(e) => setAsDraft(e.currentTarget.checked)}
            />
            <span>provisional draft</span>
          </label>
        </div>

        <FormatToolbar onFormat={handleFormat} />
        <textarea
          ref={(el) => {
            textareaEl = el;
          }}
          class="composer-textarea"
          id={COMPOSER_TEXTAREA_ID}
          defaultValue=""
          onInput={(e) => setBody(e.currentTarget.value)}
          rows={3}
          placeholder="Specification, acceptance criteria, or permanent note — reference other nodes with [[2c1]]."
        />
        <div class="composer-buttons">
          <button
            type="button"
            class="btn btn-primary"
            onClick={handleSubmit}
          >
            {asDraft() ? "Insert as draft" : `Insert as ${derived()}`}
          </button>
          <button
            type="button"
            class="btn btn-ghost"
            onClick={() => slipbox.cancelComposer()}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
