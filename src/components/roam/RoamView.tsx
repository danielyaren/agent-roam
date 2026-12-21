import { createMemo, createSignal, For, Match, Show, Switch } from "solid-js";
import { ROAM_GRAPHS } from "../../roam/seeds.ts";
import { useRoam } from "../../roam/state.tsx";
import type { GraphId, RepoAccess, RoamBlock } from "../../roam/types.ts";
import { GraphCanvas } from "./GraphCanvas.tsx";

type RoamInlineToken =
  | { kind: "text"; value: string }
  | { kind: "page"; title: string }
  | { kind: "blockref"; uid: string }
  | { kind: "tag"; tag: string }
  | { kind: "code"; value: string };

function tokenizeRoam(input: string): RoamInlineToken[] {
  const out: RoamInlineToken[] = [];
  const regex = /(\[\[[^\]]+\]\]|\(\([^)]+\)\)|`[^`]+`|(?:^|\s)#[A-Za-z0-9_-]+)/g;
  let lastIndex = 0;
  let m: RegExpExecArray | null;

  while ((m = regex.exec(input)) !== null) {
    if (m.index > lastIndex) {
      out.push({ kind: "text", value: input.slice(lastIndex, m.index) });
    }
    const raw = m[0]!;
    if (raw.startsWith("[[") && raw.endsWith("]]")) {
      out.push({ kind: "page", title: raw.slice(2, -2).trim() });
    } else if (raw.startsWith("((") && raw.endsWith("))")) {
      out.push({ kind: "blockref", uid: raw.slice(2, -2).trim() });
    } else if (raw.startsWith("`") && raw.endsWith("`")) {
      out.push({ kind: "code", value: raw.slice(1, -1) });
    } else {
      const leadingSpace = raw.startsWith(" ") ? " " : "";
      if (leadingSpace) out.push({ kind: "text", value: leadingSpace });
      out.push({ kind: "tag", tag: raw.trim().slice(1) });
    }
    lastIndex = m.index + raw.length;
  }

  if (lastIndex < input.length) {
    out.push({ kind: "text", value: input.slice(lastIndex) });
  }
  return out;
}

function RoamTokenView(props: { token: RoamInlineToken }) {
  const roam = useRoam();

  return (
    <Switch>
      <Match when={props.token.kind === "page"}>
        <button
          type="button"
          class="roam-wikilink"
          title="Click to open · Shift+Click for sidebar"
          onClick={(e) => {
            e.stopPropagation();
            roam.openPageByTitle(
              (props.token as Extract<RoamInlineToken, { kind: "page" }>).title,
              e.shiftKey,
            );
          }}
        >
          {`[[${(props.token as Extract<RoamInlineToken, { kind: "page" }>).title}]]`}
        </button>
      </Match>
      <Match when={props.token.kind === "blockref"}>
        {(() => {
          const uid = () =>
            (props.token as Extract<RoamInlineToken, { kind: "blockref" }>).uid;
          const target = () => roam.blocks[uid()];
          return (
            <button
              type="button"
              class="roam-blockref"
              title={`Transcluded block ((${uid()})) — click to zoom`}
              onClick={(e) => {
                e.stopPropagation();
                const t = target();
                if (t) {
                  if (e.shiftKey) roam.pinToSidebar(t.pageId);
                  else roam.zoomBlock(uid());
                }
              }}
            >
              {target() ? target()!.text : `((${uid()}))`}
            </button>
          );
        })()}
      </Match>
      <Match when={props.token.kind === "tag"}>
        <span class="roam-tag">
          {`#${(props.token as Extract<RoamInlineToken, { kind: "tag" }>).tag}`}
        </span>
      </Match>
      <Match when={props.token.kind === "code"}>
        <code class="roam-code">
          {(props.token as Extract<RoamInlineToken, { kind: "code" }>).value}
        </code>
      </Match>
      <Match when={props.token.kind === "text"}>
        {(props.token as Extract<RoamInlineToken, { kind: "text" }>).value}
      </Match>
    </Switch>
  );
}

function RoamInlineText(props: { text: string }) {
  const tokens = createMemo(() => tokenizeRoam(props.text));

  return (
    <For each={tokens()} keyed={false}>
      {(tok) => <RoamTokenView token={tok()} />}
    </For>
  );
}

function RoamBlockItem(props: { uid: string; depth: number }) {
  const roam = useRoam();
  const [editing, setEditing] = createSignal(false);

  const block = createMemo(() => roam.blocks[props.uid]);
  const children = createMemo(() => {
    const b = block();
    return b ? roam.childBlocksOf(b.pageId, b.uid) : [];
  });
  const blockAgents = createMemo(() => roam.agentsForBlock(props.uid));

  return (
    <Show when={block()}>
      {(b) => (
        <div
          class={[
            "roam-block",
            {
              "is-agent-out": Boolean(b().agentGenerated),
              "is-done": Boolean(b().done),
            },
          ]}
          data-roam-block={b().uid}
        >
          <div class="roam-block-row">
            <button
              type="button"
              class={["roam-caret", { "is-empty": children().length === 0 }]}
              aria-label="Toggle children"
              onClick={() => roam.toggleBlockCollapse(b().uid)}
            >
              {children().length > 0 ? (b().collapsed ? "▸" : "▾") : ""}
            </button>

            <button
              type="button"
              class="roam-bullet"
              title="Zoom into block"
              onClick={() => roam.zoomBlock(b().uid)}
            >
              •
            </button>

            <Show when={b().isTask}>
              <input
                type="checkbox"
                class="roam-task-check"
                checked={Boolean(b().done)}
                onChange={() => roam.toggleTaskDone(b().uid)}
              />
            </Show>

            <div class="roam-block-content">
              <Show
                when={editing()}
                fallback={
                  <div
                    class="roam-block-text"
                    onClick={() => setEditing(true)}
                  >
                    <RoamInlineText text={b().text} />
                  </div>
                }
              >
                <textarea
                  class="roam-block-input"
                  value={b().text}
                  rows={2}
                  onInput={(e) =>
                    roam.updateBlockText(b().uid, e.currentTarget.value)
                  }
                  onBlur={() => setEditing(false)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setEditing(false);
                  }}
                />
              </Show>

              <Show when={blockAgents().length > 0}>
                <div class="roam-agent-strip">
                  <For each={blockAgents()}>
                    {(ag) => (
                      <button
                        type="button"
                        class="roam-agent-pill"
                        style={{ "border-color": ag.color, color: ag.color }}
                        onClick={() => roam.selectAgent(ag.agentId)}
                      >
                        {`${ag.name} · ${ag.status} · ${ag.hops.length} hops`}
                      </button>
                    )}
                  </For>
                </div>
              </Show>
            </div>

            <div class="roam-block-actions">
              <button
                type="button"
                class="btn btn-ghost btn-xs"
                title="Dispatch an agent to traverse linked graphs from this node"
                onClick={() => roam.dispatchAgent(b().uid)}
              >
                ▶ Agent
              </button>
              <button
                type="button"
                class="btn btn-ghost btn-xs"
                title="Add nested child bullet"
                onClick={() =>
                  roam.addChildBlock(b().pageId, b().uid, "New note…", false)
                }
              >
                +
              </button>
            </div>
          </div>

          <Show when={!b().collapsed && children().length > 0}>
            <div class="roam-children">
              <For each={children()}>
                {(child) => (
                  <RoamBlockItem uid={child.uid} depth={props.depth + 1} />
                )}
              </For>
            </div>
          </Show>
        </div>
      )}
    </Show>
  );
}

function GraphMountCard(props: { graphId: GraphId; name: string; color: string }) {
  const roam = useRoam();
  const [adding, setAdding] = createSignal(false);
  const [repoName, setRepoName] = createSignal("");
  const [branch, setBranch] = createSignal("main");
  const [access, setAccess] = createSignal<RepoAccess>("read-write");

  const enabled = createMemo(() => roam.isGraphEnabled(props.graphId));
  const repos = createMemo(() => roam.reposForGraph(props.graphId));

  const handleAdd = (e: Event) => {
    e.preventDefault();
    if (
      roam.linkRepoToGraph(props.graphId, {
        name: repoName(),
        defaultBranch: branch(),
        access: access(),
      })
    ) {
      setRepoName("");
      setBranch("main");
      setAccess("read-write");
      setAdding(false);
    }
  };

  return (
    <div
      class={["roam-graph-mount", { "is-enabled": enabled() }]}
      data-graph-card={props.graphId}
    >
      <div class="roam-graph-mount-head">
        <button
          type="button"
          class={["roam-graph-pill", { "is-enabled": enabled() }]}
          data-graph-toggle={props.graphId}
          onClick={() => roam.toggleGraph(props.graphId)}
        >
          <span class="roam-graph-dot" style={{ background: props.color }} />
          <span>{props.name}</span>
        </button>
        <button
          type="button"
          class="btn btn-ghost btn-xs"
          title={`Link a Git repository to ${props.name}`}
          onClick={() => setAdding((v) => !v)}
        >
          {adding() ? "×" : "+ repo"}
        </button>
      </div>

      <div class="roam-repo-list">
        <For each={repos()}>
          {(repo) => (
            <div class="roam-repo-chip" data-repo-chip={repo.name}>
              <span class="roam-repo-name" title={`${repo.localPath} (${repo.defaultBranch})`}>
                {repo.name}
              </span>
              <button
                type="button"
                class={[
                  "roam-access-badge",
                  repo.access === "read-write" ? "is-rw" : "is-ro",
                ]}
                title="Click to toggle read-write / read-only"
                onClick={() => roam.toggleRepoAccess(props.graphId, repo.id)}
              >
                {repo.access === "read-write" ? "rw" : "ro"}
              </button>
              <button
                type="button"
                class="roam-repo-remove"
                title={`Unlink ${repo.name} from ${props.name}`}
                onClick={() => roam.unlinkRepoFromGraph(props.graphId, repo.id)}
              >
                ×
              </button>
            </div>
          )}
        </For>
        <Show when={repos().length === 0}>
          <div class="roam-repo-empty">no linked repos (docs-only graph)</div>
        </Show>
      </div>

      <Show when={adding()}>
        <form class="roam-repo-form" onSubmit={handleAdd}>
          <input
            class="roam-repo-input"
            aria-label={`Repository name for ${props.name}`}
            value={repoName()}
            onInput={(e) => setRepoName(e.currentTarget.value)}
            placeholder="org/repo (e.g. acme/payments)"
          />
          <div class="roam-repo-form-row">
            <input
              class="roam-repo-input branch"
              aria-label="Default branch"
              value={branch()}
              onInput={(e) => setBranch(e.currentTarget.value)}
              placeholder="main"
            />
            <select
              class="status-select"
              aria-label="Repository access"
              value={access()}
              onChange={(e) => setAccess(e.currentTarget.value as RepoAccess)}
            >
              <option value="read-write">rw</option>
              <option value="read-only">ro</option>
            </select>
            <button type="submit" class="btn btn-primary btn-xs">
              Link
            </button>
          </div>
        </form>
      </Show>
    </div>
  );
}

export function RoamView() {
  const roam = useRoam();

  const activePage = createMemo(() => roam.pages[roam.activePageId()]);
  const zoomedBlock = createMemo(() => {
    const z = roam.zoomedBlockUid();
    return z ? roam.blocks[z] : undefined;
  });

  const rootBlocks = createMemo(() => {
    const z = zoomedBlock();
    if (z) return [z];
    const p = activePage();
    return p ? roam.childBlocksOf(p.id, null) : [];
  });

  const backlinks = createMemo(() => {
    const p = activePage();
    return p ? roam.backlinksOf(p.id) : [];
  });

  const selectedAgent = createMemo(() => {
    const id = roam.selectedAgentId();
    if (id && roam.agents[id]) return roam.agents[id];
    const list = roam.agentList();
    return list.length > 0 ? list[list.length - 1] : undefined;
  });

  return (
    <div class="roam-layout" data-testid="roam-view">
      {/* Left Rail: Multi-Graph Scope + Page Index */}
      <aside class="roam-left-rail">
        <div class="roam-rail-section">
          <div class="roam-rail-title">Mounted Graphs &amp; Repos</div>
          <div class="roam-graph-toggles">
            <For each={ROAM_GRAPHS}>
              {(g) => (
                <GraphMountCard graphId={g.id} name={g.name} color={g.color} />
              )}
            </For>
          </div>

          <div class="roam-scope-box" data-testid="mounted-repo-scope">
            <div class="roam-scope-title">
              {`Active Repo Scope (${roam.mountedRepos().length})`}
            </div>
            <div class="roam-scope-chips">
              <For each={roam.mountedRepos()} keyed={false}>
                {(repo) => (
                  <span class="roam-scope-chip">
                    <span>{repo().name}</span>
                    <span
                      class={[
                        "roam-access-badge",
                        repo().access === "read-write" ? "is-rw" : "is-ro",
                      ]}
                    >
                      {repo().access === "read-write" ? "rw" : "ro"}
                    </span>
                  </span>
                )}
              </For>
            </div>
          </div>

          <div class="roam-hop-row">
            <span class="roam-hop-label">Traversal depth</span>
            <select
              class="status-select"
              aria-label="Traversal depth"
              value={roam.maxHops()}
              onChange={(e) => roam.setMaxHops(Number(e.currentTarget.value))}
            >
              <option value={1}>1 hop</option>
              <option value={2}>2 hops</option>
              <option value={3}>3 hops</option>
            </select>
          </div>
        </div>

        <div class="roam-rail-section">
          <div class="roam-rail-title">Pages across graphs</div>
          <div class="roam-page-list">
            <For each={roam.allPages()}>
              {(page) => {
                const graphColor = () =>
                  ROAM_GRAPHS.find((g) => g.id === page.graphId)?.color ??
                  "var(--accent)";
                return (
                  <button
                    type="button"
                    class={[
                      "roam-page-link",
                      {
                        "is-active": roam.activePageId() === page.id,
                        "is-dim": !roam.isGraphEnabled(page.graphId),
                      },
                    ]}
                    onClick={(e) => {
                      if (e.shiftKey) roam.pinToSidebar(page.id);
                      else roam.openPage(page.id);
                    }}
                  >
                    <span
                      class="roam-graph-dot"
                      style={{ background: graphColor() }}
                    />
                    <span class="roam-page-name">
                      {page.isDaily ? `📅 ${page.title}` : page.title}
                    </span>
                  </button>
                );
              }}
            </For>
          </div>
        </div>

        <button
          type="button"
          class="btn btn-ghost btn-xs"
          onClick={() => roam.resetRoam()}
        >
          ↺ Reset Roam sandbox
        </button>
      </aside>

      {/* Center: Roam Outliner & Linked References */}
      <main class="roam-main">
        <Show when={activePage()}>
          {(page) => (
            <div class="roam-page-sheet">
              <div class="roam-page-header">
                <div class="roam-page-crumbs">
                  <span class="roam-graph-badge">{page().graphId}</span>
                  <Show when={zoomedBlock()}>
                    <button
                      type="button"
                      class="btn btn-ghost btn-xs"
                      onClick={() => roam.zoomBlock(null)}
                    >
                      {`← Back to ${page().title}`}
                    </button>
                  </Show>
                </div>

                <div class="roam-page-title-row">
                  <h1 class="roam-page-title">{page().title}</h1>
                  <button
                    type="button"
                    class="btn btn-ghost btn-xs"
                    onClick={() =>
                      roam.addChildBlock(
                        page().id,
                        null,
                        "New task referencing [[Redis Rate Limiter]] #agent-task",
                        true,
                      )
                    }
                  >
                    + Add block
                  </button>
                </div>
              </div>

              <div class="roam-blocks">
                <For each={rootBlocks()}>
                  {(blk) => <RoamBlockItem uid={blk.uid} depth={0} />}
                </For>
              </div>

              {/* Linked References (Backlinks) */}
              <div class="roam-backlinks">
                <div class="roam-backlinks-head">
                  {`Linked References (${backlinks().length})`}
                </div>
                <Show
                  when={backlinks().length > 0}
                  fallback={
                    <div class="roam-empty-note">
                      No backlinks from currently mounted graphs.
                    </div>
                  }
                >
                  <div class="roam-backlinks-list">
                    <For each={backlinks()}>
                      {(bl: RoamBlock) => {
                        const srcPage = () => roam.pages[bl.pageId];
                        return (
                          <div class="roam-backlink-card">
                            <div class="roam-backlink-src">
                              <button
                                type="button"
                                class="roam-wikilink"
                                onClick={(e) => {
                                  if (e.shiftKey) roam.pinToSidebar(bl.pageId);
                                  else roam.openPage(bl.pageId);
                                }}
                              >
                                {srcPage()?.title ?? bl.pageId}
                              </button>
                              <span class="roam-graph-badge">{bl.graphId}</span>
                            </div>
                            <div class="roam-backlink-text">
                              <RoamInlineText text={bl.text} />
                            </div>
                          </div>
                        );
                      }}
                    </For>
                  </div>
                </Show>
              </div>
            </div>
          )}
        </Show>
      </main>

      {/* Right Sidebar: Live Graph Canvas + Agent Traversal Log + Pinned Pages */}
      <aside class="roam-right-sidebar">
        <GraphCanvas />

        <div class="roam-agents-card">
          <div class="roam-card-head">
            <span class="section-label inline">
              {`Graph Agents (${roam.agentList().length})`}
            </span>
          </div>

          <Show
            when={roam.agentList().length > 0}
            fallback={
              <div class="roam-empty-note">
                Click <strong>▶ Agent</strong> on any block to watch an agent
                traverse linked pages &amp; cross-graph references live.
              </div>
            }
          >
            <div class="roam-agent-tabs">
              <For each={roam.agentList()}>
                {(ag) => (
                  <button
                    type="button"
                    class={[
                      "roam-agent-tab",
                      { "is-active": selectedAgent()?.agentId === ag.agentId },
                    ]}
                    style={{ "border-color": ag.color }}
                    onClick={() => roam.selectAgent(ag.agentId)}
                  >
                    <span
                      class="roam-graph-dot"
                      style={{ background: ag.color }}
                    />
                    <span>{ag.name}</span>
                    <span class="roam-agent-status">{ag.status}</span>
                  </button>
                )}
              </For>
            </div>

            <Show when={selectedAgent()}>
              {(ag) => (
                <div class="roam-hop-log" data-testid="roam-hop-log">
                  <div class="roam-hop-log-head">
                    <span>
                      {`Scope: ${ag().allowedGraphs.join(", ")} · max ${ag().maxHops} hops`}
                    </span>
                    <Show
                      when={
                        ag().status === "traversing" ||
                        ag().status === "synthesizing"
                      }
                    >
                      <button
                        type="button"
                        class="btn btn-ghost btn-xs"
                        onClick={() => roam.stopAgent(ag().agentId)}
                      >
                        Stop
                      </button>
                    </Show>
                  </div>

                  <Show when={ag().worktrees.length > 0}>
                    <div class="roam-agent-worktrees" data-testid="agent-worktrees">
                      <div class="roam-scope-title">
                        {`Provisioned Worktrees (${ag().worktrees.length})`}
                      </div>
                      <For each={ag().worktrees} keyed={false}>
                        {(wt) => (
                          <div class="roam-wt-row">
                            <span class="roam-wt-repo">{wt().repoName}</span>
                            <span class="roam-wt-branch">{`⌥ ${wt().branch}`}</span>
                            <span
                              class={[
                                "roam-access-badge",
                                wt().access === "read-write" ? "is-rw" : "is-ro",
                              ]}
                            >
                              {wt().access === "read-write" ? "rw" : "ro"}
                            </span>
                          </div>
                        )}
                      </For>
                    </div>
                  </Show>

                  <For each={ag().hops}>
                    {(h) => (
                      <div class="roam-hop-item">
                        <span class="roam-hop-badge">{`h${h.hop}`}</span>
                        <span class="roam-via-badge">{h.via}</span>
                        <button
                          type="button"
                          class="roam-wikilink"
                          onClick={() => roam.openPage(h.pageId)}
                        >
                          {h.pageTitle}
                        </button>
                        <div class="roam-hop-note">{h.note}</div>
                      </div>
                    )}
                  </For>

                  <Show when={ag().outputSummary}>
                    <div class="roam-agent-summary">{ag().outputSummary}</div>
                  </Show>
                </div>
              )}
            </Show>
          </Show>
        </div>

        <Show when={roam.sidebarPageIds().length > 0}>
          <div class="roam-pinned-section">
            <div class="section-label">Pinned Sidebar Pages</div>
            <For each={roam.sidebarPageIds()}>
              {(pid) => {
                const p = () => roam.pages[pid];
                const topBlocks = () => roam.childBlocksOf(pid, null);
                return (
                  <Show when={p()}>
                    {(page) => (
                      <div class="roam-pinned-card">
                        <div class="roam-pinned-head">
                          <button
                            type="button"
                            class="roam-wikilink"
                            onClick={() => roam.openPage(page().id)}
                          >
                            {page().title}
                          </button>
                          <span class="roam-graph-badge">{page().graphId}</span>
                          <button
                            type="button"
                            class="btn btn-ghost btn-xs"
                            onClick={() => roam.unpinFromSidebar(page().id)}
                          >
                            ×
                          </button>
                        </div>
                        <div class="roam-pinned-blocks">
                          <For each={topBlocks()}>
                            {(b) => <RoamBlockItem uid={b.uid} depth={0} />}
                          </For>
                        </div>
                      </div>
                    )}
                  </Show>
                );
              }}
            </For>
          </div>
        </Show>
      </aside>
    </div>
  );
}
