import { createMemo, For, Show } from "solid-js";
import type { CompiledContextItem } from "../domain/context.ts";
import { useSlipbox } from "../state/slipbox.tsx";

function formatTokens(n: number): string {
  if (n >= 10_000) {
    return `${(n / 1000).toFixed(1)}k`;
  }
  return n.toLocaleString("en-US");
}

const KIND_BADGE: Record<CompiledContextItem["kind"], string> = {
  ancestry: "spine",
  target: "focus",
  reference: "ref · full",
  dependency_summary: "blocks · summary",
  code_anchor: "anchor",
};

export function ContextInspector() {
  const slipbox = useSlipbox();

  const selectedUuid = createMemo(() => slipbox.selectedUuid());
  const selectedNode = createMemo(() => {
    const id = selectedUuid();
    return id ? slipbox.nodes[id] : undefined;
  });

  const bundle = createMemo(() => {
    const id = selectedUuid();
    return id ? slipbox.compiledContextFor(id) : null;
  });

  const pct = createMemo(() => {
    const b = bundle();
    if (!b || b.budgetTokens <= 0) return 0;
    return Math.min(100, (b.usedTokens / b.budgetTokens) * 100);
  });

  const sameItems = (
    a: readonly CompiledContextItem[],
    b: readonly CompiledContextItem[],
  ) => {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      const x = a[i]!;
      const y = b[i]!;
      if (
        x.id !== y.id ||
        x.included !== y.included ||
        x.tokens !== y.tokens ||
        x.label !== y.label ||
        x.detail !== y.detail
      ) {
        return false;
      }
    }
    return true;
  };

  const ancestryItems = createMemo(
    () =>
      bundle()?.items.filter(
        (i) => i.kind === "ancestry" || i.kind === "target",
      ) ?? [],
    { equals: sameItems },
  );
  const linkItems = createMemo(
    () =>
      bundle()?.items.filter(
        (i) => i.kind === "reference" || i.kind === "dependency_summary",
      ) ?? [],
    { equals: sameItems },
  );
  const anchorItems = createMemo(
    () => bundle()?.items.filter((i) => i.kind === "code_anchor") ?? [],
    { equals: sameItems },
  );

  const renderItem = (item: () => CompiledContextItem) => {
    return (
      <label
        class={["ctx-item", { "is-excluded": !item().included }]}
        data-ctx-item={item().id}
      >
        <input
          type="checkbox"
          class="ctx-checkbox"
          checked={item().included}
          onChange={() => {
            const id = slipbox.selectedUuid();
            if (id) slipbox.toggleContextItem(id, item().id);
          }}
        />
        <div class="ctx-item-body">
          <div class="ctx-item-head">
            <Show when={item().luhmannId}>
              <span class="ctx-addr">{item().luhmannId}</span>
            </Show>
            <span class={["ctx-kind", `ctx-${item().kind}`]}>
              {KIND_BADGE[item().kind]}
            </span>
            <span class="ctx-tokens">{`${item().tokens} tok`}</span>
          </div>
          <div class="ctx-item-title">{item().label}</div>
          <div class="ctx-item-preview">{item().detail}</div>
        </div>
      </label>
    );
  };

  return (
    <Show
      when={Boolean(selectedNode() && bundle())}
      fallback={
        <div class="trail-empty">
          Select any node in the outline to inspect the live Context Compiler
          payload that will be sent to an agent.
        </div>
      }
    >
      <div class="ctx-inspector" data-testid="context-inspector">
        <div class="ctx-target-banner">
          <span class="ctx-target-id">
            {selectedNode()!.luhmannId ?? "draft"}
          </span>
          <span class="ctx-target-title">{selectedNode()!.title}</span>
        </div>

        <div class="ctx-budget">
          <div class="ctx-budget-row">
            <span class="ctx-budget-label">Token budget</span>
            <span class="ctx-budget-value" data-testid="token-budget-value">
              {`${formatTokens(bundle()!.usedTokens)} / ${formatTokens(bundle()!.budgetTokens)} tokens`}
            </span>
          </div>
          <div class="ctx-progress-track">
            <div
              class="ctx-progress-fill"
              style={{ width: `${Math.max(2, pct())}%` }}
            />
          </div>
        </div>

        <div class="ctx-section">
          <div class="ctx-section-title">
            {`Ancestry Spine (${ancestryItems().length})`}
          </div>
          <div class="ctx-list">
            <For each={ancestryItems()} keyed={false}>
              {(item) => renderItem(item)}
            </For>
          </div>
        </div>

        <Show when={linkItems().length > 0}>
          <div class="ctx-section">
            <div class="ctx-section-title">
              {`Links & Dependencies (${linkItems().length})`}
            </div>
            <div class="ctx-list">
              <For each={linkItems()} keyed={false}>
                {(item) => renderItem(item)}
              </For>
            </div>
          </div>
        </Show>

        <Show when={anchorItems().length > 0}>
          <div class="ctx-section">
            <div class="ctx-section-title">
              {`Code Anchors (${anchorItems().length})`}
            </div>
            <div class="ctx-list">
              <For each={anchorItems()} keyed={false}>
                {(item) => renderItem(item)}
              </For>
            </div>
          </div>
        </Show>
      </div>
    </Show>
  );
}
