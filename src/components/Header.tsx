import { createMemo, For, Show } from "solid-js";
import { useRoam } from "../roam/state.tsx";

export function Header() {
  const roam = useRoam();

  const hasQuery = createMemo(() => roam.searchQuery().trim().length > 0);
  const matches = createMemo(() => {
    const q = roam.searchQuery().trim();
    return q.length > 0 ? roam.searchPages(q) : [];
  });

  const countLabel = createMemo(() => {
    const n = matches().length;
    if (n === 0) return "no matches";
    if (n === 1) return "1 page";
    return `${n} pages`;
  });

  const handleOpen = (pageId: string, inSidebar = false) => {
    if (inSidebar) roam.pinToSidebar(pageId);
    else roam.openPage(pageId);
    roam.setSearchQuery("");
  };

  return (
    <header class="header">
      <button
        type="button"
        class="logo-wrap"
        title="Go to first page"
        onClick={() => {
          roam.zoomBlock(null);
          const first = roam.allPages()[0];
          if (first) roam.openPage(first.id);
        }}
      >
        <span class="logo-dot" />
        <div class="logo-title">Agent Roam</div>
      </button>

      <div class="search-wrap">
        <input
          class="search-input"
          value={roam.searchQuery()}
          onInput={(e) => roam.setSearchQuery(e.currentTarget.value)}
          placeholder="search pages, blocks, or graphs…"
        />
        <Show when={hasQuery()}>
          <div class="search-dropdown">
            <div class="search-count">{countLabel()}</div>
            <For each={matches()}>
              {(page) => (
                <button
                  type="button"
                  class="index-row"
                  onClick={(e) => handleOpen(page.id, e.shiftKey)}
                >
                  <span class="addr">{page.graphId}</span>
                  <span class="snippet">{page.title}</span>
                </button>
              )}
            </For>
          </div>
        </Show>
      </div>

      <div class="note-count">
        {`${roam.allPages().length} pages · ${roam.mountedRepos().length} repos`}
      </div>

      <div class="header-buttons">
        <button
          type="button"
          class="icon-button"
          title={
            roam.theme() === "dark"
              ? "Switch to light mode"
              : "Switch to dark mode"
          }
          onClick={() => roam.toggleTheme()}
        >
          {roam.theme() === "dark" ? "◑" : "◐"}
        </button>
      </div>
    </header>
  );
}
