import { useLocation, useNavigate } from "@solidjs/router";
import { createMemo, For, Show } from "solid-js";
import { useSlipbox } from "../state/slipbox.tsx";

const MAX_HEADER_RESULTS = 50;

export function Header() {
  const slipbox = useSlipbox();
  const location = useLocation();
  const navigate = useNavigate();

  const hasQuery = createMemo(() => slipbox.searchQuery().trim().length > 0);
  const matches = createMemo(() => {
    const q = slipbox.searchQuery().trim();
    return q.length > 0 ? slipbox.matchNodes(q) : [];
  });
  const visibleMatches = createMemo(() =>
    matches().slice(0, MAX_HEADER_RESULTS),
  );
  const isTruncated = createMemo(
    () => matches().length > MAX_HEADER_RESULTS,
  );

  const countLabel = createMemo(() => {
    const n = matches().length;
    if (n === 0) return "no matches";
    if (n === 1) return "1 match";
    return `${n} matches`;
  });

  const handleJump = (uuid: string) => {
    slipbox.jump(uuid);
    slipbox.setSearchQuery("");
    if (location.pathname !== "/") {
      navigate("/");
    }
  };

  return (
    <header class="header">
      <button
        type="button"
        class="logo-wrap"
        title="Go to home"
        onClick={() => {
          slipbox.hoistNode(null);
          if (location.pathname !== "/") navigate("/");
        }}
      >
        <span class="logo-dot" />
        <div class="logo-title">Slipbox</div>
      </button>

      <div class="mode-tabs" role="tablist" aria-label="Outliner mode">
        <button
          type="button"
          role="tab"
          aria-selected={location.pathname === "/" ? "true" : "false"}
          class={["ws-btn", { "is-active": location.pathname === "/" }]}
          onClick={() => navigate("/")}
        >
          Luhmann
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={location.pathname === "/roam" ? "true" : "false"}
          class={["ws-btn", { "is-active": location.pathname === "/roam" }]}
          onClick={() => navigate("/roam")}
        >
          Roam Graph
        </button>
      </div>

      <Show when={location.pathname === "/"}>
        <div class="workspace-switch" role="group" aria-label="Workspace selector">
          <button
            type="button"
            class={[
              "ws-btn",
              { "is-active": slipbox.workspaceId() === "engineering" },
            ]}
            onClick={() => void slipbox.switchWorkspace("engineering")}
          >
            Engineering
          </button>
          <button
            type="button"
            class={[
              "ws-btn",
              { "is-active": slipbox.workspaceId() === "classic" },
            ]}
            onClick={() => void slipbox.switchWorkspace("classic")}
          >
            Archive 2k
          </button>
        </div>
      </Show>

      <div class="search-wrap">
        <input
          class="search-input"
          value={slipbox.searchQuery()}
          onInput={(e) => slipbox.setSearchQuery(e.currentTarget.value)}
          placeholder="search IDs, tasks, or notes…"
        />
        <Show when={hasQuery()}>
          <div class="search-dropdown">
            <div class="search-count">{countLabel()}</div>
            <For each={visibleMatches()}>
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
            <Show when={isTruncated()}>
              <div class="search-count">
                {`showing first ${MAX_HEADER_RESULTS} of ${matches().length} — type more to narrow`}
              </div>
            </Show>
          </div>
        </Show>
      </div>

      <div class="note-count">{`${slipbox.noteCount()} nodes on file`}</div>

      <div class="header-buttons">
        <button
          type="button"
          class="icon-button"
          title={
            slipbox.theme() === "dark"
              ? "Switch to light mode"
              : "Switch to dark mode"
          }
          onClick={() => slipbox.toggleTheme()}
        >
          {slipbox.theme() === "dark" ? "◑" : "◐"}
        </button>
        <button
          type="button"
          class="icon-button"
          title="Collapse all"
          onClick={() => slipbox.collapseAll()}
        >
          ⊟
        </button>
        <button
          type="button"
          class="icon-button"
          title="Quick jump (g or Cmd+K)"
          onClick={() => slipbox.openGoto()}
        >
          ⌘
        </button>
      </div>

      <button
        type="button"
        class={[
          "avatar-button",
          { "is-active": location.pathname === "/account" },
        ]}
        title="Account & workspace stats"
        onClick={() => {
          slipbox.openAccountCleanup();
          navigate("/account");
        }}
      >
        <span class="avatar-initials">YD</span>
      </button>
    </header>
  );
}
