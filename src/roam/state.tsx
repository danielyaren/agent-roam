import {
  createContext,
  createMemo,
  createSignal,
  createStore,
  untrack,
  useContext,
  type ParentComponent,
} from "solid-js";
import { createRoamSeed, ROAM_GRAPHS } from "./seeds.ts";
import {
  buildPageEdges,
  findBacklinksForPage,
  planGraphTraversal,
  type PageEdge,
} from "./traversal.ts";
import type {
  AgentWorktree,
  GraphId,
  LinkedRepo,
  RepoAccess,
  RoamAgentRun,
  RoamBlock,
  RoamGraphMeta,
  RoamPage,
} from "./types.ts";

const AGENT_PALETTE = [
  { name: "Agent α", color: "#d96b59" },
  { name: "Agent β", color: "#5e9a6e" },
  { name: "Agent γ", color: "#d49b38" },
  { name: "Agent δ", color: "#7d9ec0" },
];

function timeLabel(): string {
  return new Date().toTimeString().slice(0, 8);
}

export interface RoamState {
  graphs: Readonly<Record<GraphId, RoamGraphMeta>>;
  pages: Readonly<Record<string, RoamPage>>;
  blocks: Readonly<Record<string, RoamBlock>>;
  agents: Readonly<Record<string, RoamAgentRun>>;

  theme: () => "dark" | "light";
  toggleTheme: () => void;
  searchQuery: () => string;
  setSearchQuery: (query: string) => void;
  searchPages: (query: string) => RoamPage[];

  activePageId: () => string;
  zoomedBlockUid: () => string | null;
  sidebarPageIds: () => readonly string[];
  enabledGraphs: () => readonly GraphId[];
  mountedRepos: () => readonly LinkedRepo[];
  maxHops: () => number;
  selectedAgentId: () => string | null;

  allPages: () => readonly RoamPage[];
  pageEdges: () => readonly PageEdge[];
  agentList: () => readonly RoamAgentRun[];

  isGraphEnabled: (graphId: GraphId) => boolean;
  reposForGraph: (graphId: GraphId) => readonly LinkedRepo[];
  childBlocksOf: (pageId: string, parentUid: string | null) => RoamBlock[];
  backlinksOf: (pageId: string) => RoamBlock[];
  findPageByTitle: (title: string) => RoamPage | undefined;
  agentsForBlock: (blockUid: string) => RoamAgentRun[];

  openPage: (pageId: string) => void;
  openPageByTitle: (title: string, inSidebar?: boolean) => void;
  pinToSidebar: (pageId: string) => void;
  unpinFromSidebar: (pageId: string) => void;
  zoomBlock: (uid: string | null) => void;
  toggleGraph: (graphId: GraphId) => void;
  linkRepoToGraph: (
    graphId: GraphId,
    input: { name: string; defaultBranch?: string; localPath?: string; access?: RepoAccess },
  ) => boolean;
  unlinkRepoFromGraph: (graphId: GraphId, repoId: string) => void;
  toggleRepoAccess: (graphId: GraphId, repoId: string) => void;
  setMaxHops: (hops: number) => void;
  selectAgent: (agentId: string | null) => void;

  toggleBlockCollapse: (uid: string) => void;
  toggleTaskDone: (uid: string) => void;
  updateBlockText: (uid: string, text: string) => void;
  addChildBlock: (pageId: string, parentUid: string | null, text?: string, isTask?: boolean) => string;

  dispatchAgent: (blockUid: string) => string | null;
  stopAgent: (agentId: string) => void;
  resetRoam: () => void;
}

export interface CreateRoamOptions {
  stepDelayMs?: number;
}

export function createRoamState(options: CreateRoamOptions = {}): RoamState {
  const stepDelayMs = options.stepDelayMs ?? 750;
  const seed = createRoamSeed();

  const initialGraphs = {} as Record<GraphId, RoamGraphMeta>;
  for (const g of ROAM_GRAPHS) {
    initialGraphs[g.id] = structuredClone(g);
  }
  const [graphs, setGraphs] =
    createStore<Record<GraphId, RoamGraphMeta>>(initialGraphs);
  const [reposRev, setReposRev] = createSignal(0);

  const [pages, setPages] = createStore<Record<string, RoamPage>>(
    structuredClone(seed.pages),
  );
  const [blocks, setBlocks] = createStore<Record<string, RoamBlock>>(
    structuredClone(seed.blocks),
  );
  const [agents, setAgents] = createStore<Record<string, RoamAgentRun>>({});

  const [graphRev, setGraphRev] = createSignal(0);
  const [agentRev, setAgentRev] = createSignal(0);
  const [agentIds, setAgentIds] = createSignal<string[]>([]);
  const [theme, setTheme] = createSignal<"dark" | "light">("dark");
  const [searchQuery, setSearchQuery] = createSignal<string>("");
  const [activePageId, setActivePageId] = createSignal<string>("p-daily-dec19");
  const [zoomedBlockUid, setZoomedBlockUid] = createSignal<string | null>(null);
  const [sidebarPageIds, setSidebarPageIds] = createSignal<string[]>([]);
  const [enabledGraphs, setEnabledGraphs] = createSignal<GraphId[]>([
    "core-api",
    "web-client",
    "infra-runbooks",
  ]);
  const [maxHops, setMaxHops] = createSignal<number>(2);
  const [selectedAgentId, setSelectedAgentId] = createSignal<string | null>(
    null,
  );

  let agentSeq = 0;
  let blockSeq = 1;
  const activeTimers = new Map<string, ReturnType<typeof setTimeout>>();

  const clearAllTimers = () => {
    for (const t of activeTimers.values()) clearTimeout(t);
    activeTimers.clear();
  };

  const allPages = createMemo(() => {
    graphRev();
    return Object.values(untrack(() => pages));
  });

  const pageEdges = createMemo(() => {
    graphRev();
    return buildPageEdges(
      untrack(() => pages),
      untrack(() => blocks),
    );
  });

  const agentList = createMemo(() =>
    agentIds()
      .map((id) => agents[id])
      .filter((a): a is RoamAgentRun => Boolean(a)),
  );

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  const searchPages = (query: string): RoamPage[] => {
    graphRev();
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const allP = untrack(() => pages);
    const allB = untrack(() => blocks);
    const matchedIds = new Set<string>();
    for (const p of Object.values(allP)) {
      if (p.title.toLowerCase().includes(q) || p.graphId.toLowerCase().includes(q)) {
        matchedIds.add(p.id);
      }
    }
    for (const b of Object.values(allB)) {
      if (b.text.toLowerCase().includes(q)) {
        matchedIds.add(b.pageId);
      }
    }
    return Array.from(matchedIds)
      .map((id) => allP[id])
      .filter((p): p is RoamPage => Boolean(p));
  };

  const isGraphEnabled = (graphId: GraphId): boolean =>
    enabledGraphs().includes(graphId);

  const reposForGraph = (graphId: GraphId): readonly LinkedRepo[] => {
    reposRev();
    return untrack(() => graphs[graphId]?.linkedRepos ?? []);
  };

  const resolveReposForGraphs = (graphIds: readonly GraphId[]): LinkedRepo[] => {
    const byName = new Map<string, LinkedRepo>();
    for (const gid of graphIds) {
      const list = untrack(() => graphs[gid]?.linkedRepos ?? []);
      for (const r of list) {
        const existing = byName.get(r.name);
        if (!existing) {
          byName.set(r.name, { ...r });
        } else if (existing.access === "read-only" && r.access === "read-write") {
          byName.set(r.name, { ...existing, access: "read-write" });
        }
      }
    }
    return Array.from(byName.values());
  };

  const mountedRepos = createMemo<LinkedRepo[]>(() => {
    reposRev();
    return resolveReposForGraphs(enabledGraphs());
  });

  const childBlocksOf = (
    pageId: string,
    parentUid: string | null,
  ): RoamBlock[] => {
    graphRev();
    return Object.values(untrack(() => blocks))
      .filter((b) => b.pageId === pageId && b.parentUid === parentUid)
      .sort((a, b) => a.order - b.order);
  };

  const backlinksOf = (pageId: string): RoamBlock[] => {
    graphRev();
    const allowed = new Set(enabledGraphs());
    return findBacklinksForPage(
      pageId,
      untrack(() => pages),
      untrack(() => blocks),
      allowed,
    );
  };

  const findPageByTitle = (title: string): RoamPage | undefined => {
    graphRev();
    const lower = title.trim().toLowerCase();
    return Object.values(untrack(() => pages)).find(
      (p) => p.title.toLowerCase() === lower,
    );
  };

  const agentsForBlock = (blockUid: string): RoamAgentRun[] => {
    agentRev();
    return Object.values(untrack(() => agents)).filter(
      (a) => a.originBlockUid === blockUid,
    );
  };

  const openPage = (pageId: string) => {
    if (!untrack(() => pages[pageId])) return;
    setActivePageId(pageId);
    setZoomedBlockUid(null);
  };

  const pinToSidebar = (pageId: string) => {
    if (!untrack(() => pages[pageId])) return;
    setSidebarPageIds((prev) =>
      prev.includes(pageId) ? prev : [pageId, ...prev],
    );
  };

  const unpinFromSidebar = (pageId: string) => {
    setSidebarPageIds((prev) => prev.filter((id) => id !== pageId));
  };

  const openPageByTitle = (title: string, inSidebar = false) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    const existing = findPageByTitle(trimmed);
    if (existing) {
      if (inSidebar) pinToSidebar(existing.id);
      else openPage(existing.id);
      return;
    }
    // Create new page on the fly (classic Roam behavior!)
    const curPage = untrack(() => pages[activePageId()]);
    const graphId: GraphId = curPage?.graphId ?? "core-api";
    const id = `p-${Date.now().toString(36)}-${blockSeq++}`;
    setGraphs((draft) => {
      for (const g of ROAM_GRAPHS) {
        draft[g.id] = structuredClone(g);
      }
    });
    setReposRev((n) => n + 1);
    setPages((draft) => {
      draft[id] = { id, graphId, title: trimmed };
    });
    const uid = `b-${Date.now().toString(36)}-${blockSeq++}`;
    setBlocks((draft) => {
      draft[uid] = {
        uid,
        pageId: id,
        graphId,
        parentUid: null,
        order: 0,
        text: `Notes for [[${trimmed}]]…`,
      };
    });
    setGraphRev((n) => n + 1);
    if (inSidebar) pinToSidebar(id);
    else openPage(id);
  };

  const zoomBlock = (uid: string | null) => {
    if (uid === null) {
      setZoomedBlockUid(null);
      return;
    }
    const blk = untrack(() => blocks[uid]);
    if (!blk) return;
    setActivePageId(blk.pageId);
    setZoomedBlockUid(uid);
  };

  const toggleGraph = (graphId: GraphId) => {
    setEnabledGraphs((prev) => {
      if (prev.includes(graphId)) {
        if (prev.length === 1) return prev; // keep at least 1 graph mounted
        return prev.filter((g) => g !== graphId);
      }
      return [...prev, graphId];
    });
  };

  const linkRepoToGraph = (
    graphId: GraphId,
    input: {
      name: string;
      defaultBranch?: string;
      localPath?: string;
      access?: RepoAccess;
    },
  ): boolean => {
    const name = input.name.trim();
    if (!name) return false;
    const existing = untrack(() =>
      graphs[graphId]?.linkedRepos.some(
        (r) => r.name.toLowerCase() === name.toLowerCase(),
      ),
    );
    if (existing) return false;

    const repoSlug = name.split("/").pop() ?? name;
    const newRepo: LinkedRepo = {
      id: `repo-${Date.now().toString(36)}-${blockSeq++}`,
      name,
      defaultBranch: (input.defaultBranch ?? "main").trim() || "main",
      localPath: (input.localPath ?? `~/Repos/${repoSlug}`).trim(),
      access: input.access ?? "read-write",
    };

    setGraphs((draft) => {
      draft[graphId]?.linkedRepos.push(newRepo);
    });
    setReposRev((n) => n + 1);
    return true;
  };

  const unlinkRepoFromGraph = (graphId: GraphId, repoId: string) => {
    setGraphs((draft) => {
      const g = draft[graphId];
      if (!g) return;
      const idx = g.linkedRepos.findIndex((r) => r.id === repoId);
      if (idx !== -1) g.linkedRepos.splice(idx, 1);
    });
    setReposRev((n) => n + 1);
  };

  const toggleRepoAccess = (graphId: GraphId, repoId: string) => {
    setGraphs((draft) => {
      const repo = draft[graphId]?.linkedRepos.find((r) => r.id === repoId);
      if (repo) {
        repo.access = repo.access === "read-write" ? "read-only" : "read-write";
      }
    });
    setReposRev((n) => n + 1);
  };

  const toggleBlockCollapse = (uid: string) => {
    setBlocks((draft) => {
      const b = draft[uid];
      if (b) b.collapsed = !b.collapsed;
    });
  };

  const toggleTaskDone = (uid: string) => {
    setBlocks((draft) => {
      const b = draft[uid];
      if (b) {
        b.isTask = true;
        b.done = !b.done;
      }
    });
  };

  const updateBlockText = (uid: string, text: string) => {
    setBlocks((draft) => {
      const b = draft[uid];
      if (b) b.text = text;
    });
    setGraphRev((n) => n + 1);
  };

  const addChildBlock = (
    pageId: string,
    parentUid: string | null,
    text = "",
    isTask = false,
  ): string => {
    const page = untrack(() => pages[pageId]);
    const graphId: GraphId = page?.graphId ?? "core-api";
    const siblings = childBlocksOf(pageId, parentUid);
    const uid = `b-${Date.now().toString(36)}-${blockSeq++}`;
    setBlocks((draft) => {
      draft[uid] = {
        uid,
        pageId,
        graphId,
        parentUid,
        order: siblings.length,
        text,
        isTask,
        done: false,
      };
    });
    setGraphRev((n) => n + 1);
    return uid;
  };

  const dispatchAgent = (blockUid: string): string | null => {
    const origin = untrack(() => blocks[blockUid]);
    if (!origin) return null;

    const allowedList = untrack(enabledGraphs).slice();
    const allowedSet = new Set<GraphId>(allowedList);
    const hopsLimit = untrack(maxHops);

    const plan = planGraphTraversal(
      blockUid,
      untrack(() => pages),
      untrack(() => blocks),
      allowedSet,
      hopsLimit,
    );
    if (plan.length === 0) return null;

    const palette = AGENT_PALETTE[agentSeq % AGENT_PALETTE.length]!;
    agentSeq++;
    const agentId = `agent-${Date.now().toString(36)}-${agentSeq}`;
    const agentSlug = palette.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

    const buildWorktreesForGraphs = (
      touchedGraphs: readonly GraphId[],
    ): { linkedRepos: LinkedRepo[]; worktrees: AgentWorktree[] } => {
      const linked = resolveReposForGraphs(touchedGraphs);
      const worktrees: AgentWorktree[] = linked.map((r) => ({
        repoName: r.name,
        branch:
          r.access === "read-write"
            ? `roam/${agentSlug}-${blockUid}`
            : r.defaultBranch,
        access: r.access,
      }));
      return { linkedRepos: linked, worktrees };
    };

    const initialScope = buildWorktreesForGraphs([origin.graphId]);

    const initialRun: RoamAgentRun = {
      agentId,
      name: palette.name,
      color: palette.color,
      originBlockUid: blockUid,
      originPageId: origin.pageId,
      status: "traversing",
      maxHops: hopsLimit,
      allowedGraphs: allowedList,
      linkedRepos: initialScope.linkedRepos,
      worktrees: initialScope.worktrees,
      visitedPageIds: [],
      activePageId: origin.pageId,
      hops: [],
      spawnedBlockUids: [],
    };

    setAgents((draft) => {
      draft[agentId] = initialRun;
    });
    setAgentIds((prev) => [...prev, agentId]);
    setSelectedAgentId(agentId);
    setAgentRev((n) => n + 1);

    let stepIdx = 0;

    const tick = () => {
      const cur = untrack(() => agents[agentId]);
      if (!cur || cur.status === "stopped") {
        activeTimers.delete(agentId);
        return;
      }

      if (stepIdx < plan.length) {
        const nextHop = plan[stepIdx++]!;
        setAgents((draft) => {
          const run = draft[agentId];
          if (!run) return;
          run.activePageId = nextHop.pageId;
          if (!run.visitedPageIds.includes(nextHop.pageId)) {
            run.visitedPageIds.push(nextHop.pageId);
          }
          run.hops.push({
            ...nextHop,
            id: `hop-${agentId}-${stepIdx}`,
            timestamp: timeLabel(),
          });
          // Expand agent's repo & worktree scope as it traverses into newly touched graphs
          const touchedGraphs = Array.from(
            new Set([origin.graphId, ...run.hops.map((h) => h.graphId)]),
          );
          const scope = buildWorktreesForGraphs(touchedGraphs);
          run.linkedRepos = scope.linkedRepos;
          run.worktrees = scope.worktrees;
          if (stepIdx === plan.length) {
            run.status = "synthesizing";
          }
        });
        setAgentRev((n) => n + 1);

        const timer = setTimeout(tick, stepDelayMs);
        activeTimers.set(agentId, timer);
        return;
      }

      // Synthesis complete: write an agent-generated finding child block under originBlockUid
      const visitedTitles = plan
        .slice(1, 4)
        .map((h) => `[[${h.pageTitle}]]`)
        .join(", ");
      const graphsTouched = Array.from(new Set(plan.map((h) => h.graphId)));
      const finalRepos = resolveReposForGraphs(graphsTouched);
      const repoListLabel =
        finalRepos.length > 0
          ? ` across repos ${finalRepos.map((r) => `\`${r.name}\``).join(", ")}`
          : "";
      const summary =
        plan.length > 1
          ? `${palette.name} traversed ${plan.length} nodes (${visitedTitles})${repoListLabel} and synthesized an implementation plan.`
          : `${palette.name} analyzed local block context${repoListLabel} (no linked pages within ${hopsLimit} hop(s) in mounted graphs).`;

      const childUid = addChildBlock(
        origin.pageId,
        origin.uid,
        `${summary} #agent-output`,
        false,
      );
      setBlocks((draft) => {
        const cb = draft[childUid];
        if (cb) cb.agentGenerated = true;
      });

      setAgents((draft) => {
        const run = draft[agentId];
        if (!run) return;
        run.status = "completed";
        run.activePageId = null;
        run.outputSummary = summary;
        run.spawnedBlockUids.push(childUid);
      });
      setAgentRev((n) => n + 1);
      activeTimers.delete(agentId);
    };

    const firstTimer = setTimeout(tick, Math.min(200, stepDelayMs));
    activeTimers.set(agentId, firstTimer);
    return agentId;
  };

  const stopAgent = (agentId: string) => {
    const t = activeTimers.get(agentId);
    if (t) {
      clearTimeout(t);
      activeTimers.delete(agentId);
    }
    setAgents((draft) => {
      const run = draft[agentId];
      if (run) {
        run.status = "stopped";
        run.activePageId = null;
      }
    });
    setAgentRev((n) => n + 1);
  };

  const resetRoam = () => {
    clearAllTimers();
    const fresh = createRoamSeed();
    setGraphs((draft) => {
      for (const g of ROAM_GRAPHS) {
        draft[g.id] = structuredClone(g);
      }
    });
    setReposRev((n) => n + 1);
    setPages((draft) => {
      for (const k of Object.keys(draft)) delete draft[k];
      for (const [k, v] of Object.entries(fresh.pages)) draft[k] = v;
    });
    setBlocks((draft) => {
      for (const k of Object.keys(draft)) delete draft[k];
      for (const [k, v] of Object.entries(fresh.blocks)) draft[k] = v;
    });
    setAgents((draft) => {
      for (const k of Object.keys(draft)) delete draft[k];
    });
    setAgentIds([]);
    setActivePageId("p-daily-dec19");
    setZoomedBlockUid(null);
    setSidebarPageIds([]);
    setEnabledGraphs(ROAM_GRAPHS.map((g) => g.id));
    setSelectedAgentId(null);
    setGraphRev((n) => n + 1);
    setAgentRev((n) => n + 1);
  };

  return {
    graphs,
    pages,
    blocks,
    agents,
    theme,
    toggleTheme,
    searchQuery,
    setSearchQuery,
    searchPages,
    activePageId,
    zoomedBlockUid,
    sidebarPageIds,
    enabledGraphs,
    mountedRepos,
    maxHops,
    selectedAgentId,
    allPages,
    pageEdges,
    agentList,
    isGraphEnabled,
    reposForGraph,
    childBlocksOf,
    backlinksOf,
    findPageByTitle,
    agentsForBlock,
    openPage,
    openPageByTitle,
    pinToSidebar,
    unpinFromSidebar,
    zoomBlock,
    toggleGraph,
    linkRepoToGraph,
    unlinkRepoFromGraph,
    toggleRepoAccess,
    setMaxHops,
    selectAgent: setSelectedAgentId,
    toggleBlockCollapse,
    toggleTaskDone,
    updateBlockText,
    addChildBlock,
    dispatchAgent,
    stopAgent,
    resetRoam,
  };
}

export const RoamContext = createContext<RoamState>();

export const RoamProvider: ParentComponent<CreateRoamOptions> = (props) => {
  const state = createRoamState(
    untrack(() => ({ stepDelayMs: props.stepDelayMs })),
  );
  return <RoamContext value={state}>{props.children}</RoamContext>;
};

export function useRoam(): RoamState {
  return useContext(RoamContext);
}
