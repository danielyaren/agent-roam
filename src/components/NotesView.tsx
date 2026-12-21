import { createMemo, For, onSettled, Show } from "solid-js";
import { LIST_VIEWPORT_ID } from "../domain/layout.ts";
import { useSlipbox } from "../state/slipbox.tsx";
import { NoteRow } from "./NoteRow.tsx";
import { TrailSidebar } from "./TrailSidebar.tsx";

export function NotesView() {
  const slipbox = useSlipbox();
  let viewportEl: HTMLDivElement | undefined;
  let scrollRafId: number | undefined;

  const observedUuids = new WeakMap<Element, string>();
  let rowObserver: ResizeObserver | undefined;

  const hoistedAncestry = createMemo(() => {
    const h = slipbox.hoistedUuid();
    return h ? slipbox.ancestryOf(h) : [];
  });

  const ensureRowObserver = (): ResizeObserver | undefined => {
    if (rowObserver || typeof ResizeObserver === "undefined") {
      return rowObserver;
    }
    rowObserver = new ResizeObserver((entries) => {
      const updates: Array<readonly [string, number]> = [];
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i]!;
        const uuid = observedUuids.get(entry.target);
        if (!uuid) continue;
        const borderSize = entry.borderBoxSize?.[0]?.blockSize;
        const height =
          borderSize !== undefined && borderSize > 0
            ? borderSize
            : entry.target.getBoundingClientRect().height;
        updates.push([uuid, height]);
      }
      if (updates.length > 0) {
        slipbox.reportHeights(updates);
      }
    });
    return rowObserver;
  };

  const observeEl = (el: HTMLElement, uuid: string): (() => void) => {
    observedUuids.set(el, uuid);
    const observer = ensureRowObserver();
    observer?.observe(el);
    return () => {
      observer?.unobserve(el);
      observedUuids.delete(el);
    };
  };

  onSettled(() => {
    const vp = viewportEl;
    if (!vp) return;

    let didQueuedScroll = false;
    const scrollToUuid = (uuid: string) => {
      const row = slipbox.layout().rows.find((r) => r.addr === uuid);
      if (!row) return;
      didQueuedScroll = true;
      const nextTop = Math.max(0, row.top - 100);
      vp.scrollTop = nextTop;
      slipbox.setViewportMetrics(
        nextTop,
        vp.clientHeight > 0 ? vp.clientHeight : slipbox.viewportH(),
      );
    };

    const unregister = slipbox.registerScroller(scrollToUuid);

    if (!didQueuedScroll) {
      const savedScroll = slipbox.scrollTop();
      if (savedScroll > 0) {
        vp.scrollTop = savedScroll;
      }
      if (vp.clientHeight > 0) {
        slipbox.setViewportMetrics(vp.scrollTop, vp.clientHeight);
      }
    }

    let vpObserver: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      vpObserver = new ResizeObserver(() => {
        if (vp.clientHeight > 0) {
          slipbox.setViewportMetrics(vp.scrollTop, vp.clientHeight);
        }
      });
      vpObserver.observe(vp);
    }

    return () => {
      unregister();
      if (scrollRafId !== undefined) {
        cancelAnimationFrame(scrollRafId);
        scrollRafId = undefined;
      }
      vpObserver?.disconnect();
      rowObserver?.disconnect();
      rowObserver = undefined;
    };
  });

  const handleScroll = (el: HTMLDivElement) => {
    if (typeof requestAnimationFrame !== "function") {
      slipbox.setViewportMetrics(
        el.scrollTop,
        el.clientHeight > 0 ? el.clientHeight : slipbox.viewportH(),
      );
      return;
    }
    if (scrollRafId !== undefined) return;
    scrollRafId = requestAnimationFrame(() => {
      scrollRafId = undefined;
      const vp = viewportEl;
      if (!vp) return;
      slipbox.setViewportMetrics(
        vp.scrollTop,
        vp.clientHeight > 0 ? vp.clientHeight : slipbox.viewportH(),
      );
    });
  };

  return (
    <div class="layout">
      <main class="main-col">
        <div class="jumpin-bar">
          <div class="jumpin-buttons">
            <span class="jumpin-label">Jump in:</span>
            <For each={slipbox.indexDefs()}>
              {([label, addr]) => (
                <button
                  type="button"
                  class="btn btn-ghost"
                  onClick={() => slipbox.jump(addr)}
                >
                  {`${label} · ${addr}`}
                </button>
              )}
            </For>
          </div>
        </div>

        <Show when={slipbox.hoistedUuid() !== null}>
          <div class="hoist-bar">
            <button
              type="button"
              class="btn btn-ghost btn-xs"
              onClick={() => slipbox.hoistNode(null)}
            >
              ← All branches
            </button>
            <div class="hoist-crumbs">
              <For each={hoistedAncestry()}>
                {(anc, i) => (
                  <>
                    <Show when={i() > 0}>
                      <span class="hoist-sep">›</span>
                    </Show>
                    <button
                      type="button"
                      class="hoist-crumb"
                      onClick={() => slipbox.hoistNode(anc.uuid)}
                    >
                      <span class="addr">{anc.luhmannId ?? "draft"}</span>
                      <span>{anc.title}</span>
                    </button>
                  </>
                )}
              </For>
            </div>
          </div>
        </Show>

        <div
          ref={(el) => {
            viewportEl = el;
          }}
          class="list-viewport"
          id={LIST_VIEWPORT_ID}
          onScroll={(e) => handleScroll(e.currentTarget)}
        >
          <div
            class="list-content"
            style={{ height: `${slipbox.layout().total}px` }}
          >
            <div class="connector-gutter">
              <For each={slipbox.connectorLines()} keyed={false}>
                {(line) => (
                  <div
                    class="connector-line"
                    style={{
                      top: `${line().top}px`,
                      height: `${line().height}px`,
                    }}
                  />
                )}
              </For>
            </div>
            <div
              class="vspacer"
              style={{ height: `${slipbox.topSpacer()}px` }}
            />
            <For each={slipbox.visibleAddrs()}>
              {(uuid) => <NoteRow uuid={uuid} observeEl={observeEl} />}
            </For>
            <div
              class="vspacer"
              style={{ height: `${slipbox.bottomSpacer()}px` }}
            />
          </div>
        </div>
      </main>

      <TrailSidebar />
    </div>
  );
}
