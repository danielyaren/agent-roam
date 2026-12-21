import { createMemo, createSignal, For, Show } from "solid-js";
import type { TraceEvent } from "../domain/types.ts";
import { useSlipbox } from "../state/slipbox.tsx";
import { NoteText } from "./NoteText.tsx";

export interface TraceDrawerProps {
  uuid: string;
  padLeft: number;
}

const EVENT_TYPE_LABEL: Record<TraceEvent["type"], string> = {
  thought: "thought",
  tool_call: "tool",
  diff: "diff",
  test_result: "test",
  human_steer: "steer",
};

export function TraceDrawer(props: TraceDrawerProps) {
  const slipbox = useSlipbox();
  const [steerInput, setSteerInput] = createSignal("");

  const nodeRuns = createMemo(() => slipbox.runsForNode(props.uuid));
  const latestRun = createMemo(() => {
    const list = nodeRuns();
    return list.length > 0 ? list[list.length - 1] : undefined;
  });
  const isOpen = createMemo(() => slipbox.isTraceOpen(props.uuid));

  const canSteer = createMemo(() => {
    const r = latestRun();
    return r !== undefined && (r.status === "running" || r.status === "paused");
  });

  const handleSteerSubmit = (e: Event) => {
    e.preventDefault();
    const val = steerInput().trim();
    if (!val) return;
    slipbox.steerAgent(props.uuid, val);
    setSteerInput("");
  };

  return (
    <Show when={latestRun()}>
      {(run) => (
        <div
          class="trace-drawer"
          style={{ "margin-left": `${props.padLeft + 18}px` }}
          data-trace-node={props.uuid}
        >
          <div class="trace-header">
            <button
              type="button"
              class="trace-toggle"
              onClick={() => slipbox.toggleTraceDrawer(props.uuid)}
            >
              <span class="trace-caret">{isOpen() ? "▾" : "▸"}</span>
              <span class="trace-tag">unnumbered log</span>
              <span class={["trace-status", `is-${run().status}`]}>
                {run().status}
              </span>
              <span class="trace-meta">
                {`${nodeRuns().length} ${nodeRuns().length === 1 ? "run" : "runs"} · ${run().trace.length} events`}
              </span>
            </button>

            <div class="trace-controls">
              <Show when={run().status === "running"}>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs"
                  onClick={() => slipbox.pauseAgent(props.uuid)}
                >
                  Pause
                </button>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs"
                  onClick={() => slipbox.cancelAgent(props.uuid)}
                >
                  Stop
                </button>
              </Show>
              <Show when={run().status === "paused"}>
                <button
                  type="button"
                  class="btn btn-primary btn-xs"
                  onClick={() => slipbox.resumeAgent(props.uuid)}
                >
                  Resume
                </button>
              </Show>
            </div>
          </div>

          <Show when={isOpen()}>
            <div class="trace-body">
              <Show
                when={run().trace.length > 0}
                fallback={
                  <div class="trace-empty">
                    Initializing worktree &amp; streaming execution trace…
                  </div>
                }
              >
                <div class="trace-events">
                  <For each={run().trace}>
                    {(ev) => {
                      const promotedNode = createMemo(() =>
                        ev.promotedNodeUuid
                          ? slipbox.nodes[ev.promotedNodeUuid]
                          : undefined,
                      );

                      return (
                        <div class={["trace-event", `ev-${ev.type}`]}>
                          <div class="trace-event-head">
                            <span class="trace-time">{ev.timestamp}</span>
                            <span class={["trace-type-pill", `pill-${ev.type}`]}>
                              {EVENT_TYPE_LABEL[ev.type]}
                            </span>
                            <span class="trace-event-label">{ev.label}</span>

                            <Show when={ev.promotable}>
                              <Show
                                when={promotedNode()}
                                fallback={
                                  <button
                                    type="button"
                                    class="btn btn-ghost btn-xs promote-btn"
                                    onClick={() =>
                                      slipbox.promoteTraceEvent(
                                        run().runId,
                                        ev.id,
                                      )
                                    }
                                  >
                                    ↑ Promote to Zettel
                                  </button>
                                }
                              >
                                {(pNode) => (
                                  <button
                                    type="button"
                                    class="promoted-chip"
                                    onClick={() =>
                                      slipbox.jump(pNode().uuid)
                                    }
                                  >
                                    {`Promoted → ${pNode().luhmannId}`}
                                  </button>
                                )}
                              </Show>
                            </Show>
                          </div>

                          <Show
                            when={ev.type === "diff"}
                            fallback={
                              <div class="trace-event-detail">
                                <NoteText
                                  text={ev.detail}
                                  onFollow={(target) =>
                                    slipbox.expandTo(target, props.uuid)
                                  }
                                />
                              </div>
                            }
                          >
                            <pre class="trace-diff">{ev.detail}</pre>
                          </Show>
                        </div>
                      );
                    }}
                  </For>
                </div>
              </Show>

              <Show when={canSteer()}>
                <form class="steer-form" onSubmit={handleSteerSubmit}>
                  <input
                    class="steer-input"
                    value={steerInput()}
                    onInput={(e) => setSteerInput(e.currentTarget.value)}
                    placeholder='Steer active agent (e.g. "Reuse Redis rate limiter [[2c1]]")…'
                  />
                  <button type="submit" class="btn btn-primary btn-xs">
                    Steer
                  </button>
                </form>
              </Show>
            </div>
          </Show>
        </div>
      )}
    </Show>
  );
}
