import {
  createContext,
  createMemo,
  createSignal,
  createStore,
  untrack,
  useContext,
  type ParentComponent,
} from "solid-js";
import {
  fetchHealth,
  fetchWorkspace,
  persistWorkspace,
  streamMapRepo,
} from "./api.ts";
import {
  buildPageEdges,
  findBacklinksForPage,
  planGraphTraversal,
  type PageEdge,
} from "./traversal.ts";
import type {
  AgentCliId,
  AgentCliInfo,
  AgentWorktree,
  GraphId,
  LinkedRepo,
  MappedBlockInput,
  MappedRepoGraph,
  RepoAccess,
  RepoMapRun,
  RoamAgentRun,
  RoamBlock,
  RoamGraphMeta,
  RoamPage,
} from "./types.ts";

export const GRAPH_COLOR_PALETTE = [
  "#7d9ec0",
  "#9b7ec4",
  "#d96b59",
  "#5e9a6e",
  "#d49b38",
  "#c96f98",
  "#5ca4a9",
] as const;

const AGENT_PALETTE = [
  { name: "Agent α", color: "#d96b59" },
  { name: "Agent β", color: "#5e9a6e" },
  { name: "Agent γ", color: "#d49b38" },
  { name: "Agent δ", color: "#7d9ec0" },
];

function timeLabel(): string {
  return new Date().toTimeString().slice(0, 8);
}

function slugifyGraphId(name: string, existing: Set<string>): GraphId {
  const base =
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "graph";
  if (!existing.has(base)) return base;
  let i = 2;
  while (existing.has(`${base}-${i}`)) i++;
  return `${base}-${i}`;
}

export interface CreateGraphInput {
  name: string;
  description?: string;
  color?: string;
  repo?: {
    name: string;
    localPath: string;
    defaultBranch?: string;
    access?: RepoAccess;
  };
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
  graphList: () => readonly RoamGraphMeta[];
  mountedRepos: () => readonly LinkedRepo[];
  maxHops: () => number;
  selectedAgentId: () => string | null;

  availableClis: () => readonly AgentCliInfo[];
  selectedCli: () => AgentCliId | null;
  setSelectedCli: (cli: AgentCliId | null) => void;
  selectedModel: () => string;
  setSelectedModel: (model: string) => void;
  modelsForSelectedCli: () => readonly string[];
  repoMapRunFor: (graphId: GraphId) => RepoMapRun | undefined;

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
  createGraph: (input: CreateGraphInput) => GraphId | null;
  deleteGraph: (graphId: GraphId) => boolean;
  linkRepoToGraph: (
    graphId: GraphId,
    input: {
      name: string;
      defaultBranch?: string;
      localPath?: string;
      access?: RepoAccess;
    },
  ) => boolean;
  unlinkRepoFromGraph: (graphId: GraphId, repoId: string) => void;
  toggleRepoAccess: (graphId: GraphId, repoId: string) => void;
  setMaxHops: (hops: number) => void;
  selectAgent: (agentId: string | null) => void;

  toggleBlockCollapse: (uid: string) => void;
  toggleTaskDone: (uid: string) => void;
  updateBlockText: (uid: string, text: string) => void;
  addChildBlock: (
    pageId: string,
    parentUid: string | null,
    text?: string,
    isTask?: boolean,
  ) => string;

  applyMappedGraph: (
    graphId: GraphId,
    mapped: MappedRepoGraph,
    meta?: { repoName?: string; cli?: AgentCliId },
  ) => { pagesCreated: number; blocksCreated: number; firstPageId: string | null };
  mapRepoForGraph: (
    graphId: GraphId,
    repoId?: string,
    cli?: AgentCliId,
    model?: string,
  ) => Promise<void>;
  cancelRepoMap: (graphId: GraphId) => void;

  dispatchAgent: (blockUid: string) => string | null;
  stopAgent: (agentId: string) => void;
  resetRoam: () => void;
}

export interface CreateRoamOptions {
  stepDelayMs?: number;
  persist?: boolean;
}

export function createRoamState(options: CreateRoamOptions = {}): RoamState {
  const stepDelayMs = options.stepDelayMs ?? 750;
  const shouldPersist =
    options.persist ??
    (typeof window !== "undefined" && !import.meta.env.VITEST);

  const [graphs, setGraphs] =
    createStore<Record<GraphId, RoamGraphMeta>>({});
  const [graphOrder, setGraphOrder] = createSignal<GraphId[]>([]);
  const [reposRev, setReposRev] = createSignal(0);

  const [pages, setPages] = createStore<Record<string, RoamPage>>({});
  const [blocks, setBlocks] = createStore<Record<string, RoamBlock>>({});
  const [agents, setAgents] = createStore<Record<string, RoamAgentRun>>({});
  const [repoMapRuns, setRepoMapRuns] = createStore<Record<GraphId, RepoMapRun>>(
    {},
  );
  const [mapRunRev, setMapRunRev] = createSignal(0);

  const [availableClis, setAvailableClis] = createSignal<AgentCliInfo[]>([]);
  const [selectedCli, setSelectedCliRaw] = createSignal<AgentCliId | null>(null);
  const [selectedModel, setSelectedModel] = createSignal<string>("");

  const setSelectedCli = (cli: AgentCliId | null) => {
    setSelectedCliRaw(cli);
    const cliInfo = untrack(availableClis).find((c) => c.id === cli);
    const curModel = untrack(selectedModel);
    if (curModel && cliInfo && !cliInfo.models.includes(curModel)) {
      setSelectedModel("");
    }
  };

  const modelsForSelectedCli = createMemo<readonly string[]>(() => {
    const cli = selectedCli();
    if (!cli) return [];
    return availableClis().find((c) => c.id === cli)?.models ?? [];
  });

  const [graphRev, setGraphRev] = createSignal(0);
  const [agentRev, setAgentRev] = createSignal(0);
  const [agentIds, setAgentIds] = createSignal<string[]>([]);
  const [theme, setTheme] = createSignal<"dark" | "light">("dark");
  const [searchQuery, setSearchQuery] = createSignal<string>("");
  const [activePageId, setActivePageId] = createSignal<string>("");
  const [zoomedBlockUid, setZoomedBlockUid] = createSignal<string | null>(null);
  const [sidebarPageIds, setSidebarPageIds] = createSignal<string[]>([]);
  const [enabledGraphs, setEnabledGraphs] = createSignal<GraphId[]>([]);
  const [maxHops, setMaxHops] = createSignal<number>(2);
  const [selectedAgentId, setSelectedAgentId] = createSignal<string | null>(
    null,
  );

  let agentSeq = 0;
  let blockSeq = 1;
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let hydrating = false;
  const activeTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const mapAbortControllers = new Map<GraphId, AbortController>();

  const schedulePersist = () => {
    if (!shouldPersist || hydrating) return;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      const snapshot = {
        graphs: structuredClone(untrack(() => graphs)),
        pages: structuredClone(untrack(() => pages)),
        blocks: structuredClone(untrack(() => blocks)),
        enabledGraphs: untrack(enabledGraphs).slice(),
        activePageId: untrack(activePageId),
      };
      void persistWorkspace(snapshot).catch(() => undefined);
    }, 300);
  };

  if (shouldPersist) {
    void fetchHealth()
      .then((res) => {
        setAvailableClis(res.availableClis);
        const first = res.availableClis.find((c) => c.available);
        if (first && !untrack(selectedCli)) {
          setSelectedCli(first.id);
        }
      })
      .catch(() => undefined);

    void fetchWorkspace()
      .then(({ exists, workspace }) => {
        if (!exists || !workspace) return;
        hydrating = true;
        try {
          const loadedGraphs = workspace.graphs ?? {};
          const loadedIds = Object.keys(loadedGraphs);
          if (loadedIds.length > 0) {
            setGraphs((draft) => {
              for (const k of Object.keys(draft)) delete draft[k];
              for (const [k, v] of Object.entries(loadedGraphs)) {
                draft[k] = structuredClone(v);
              }
            });
            setGraphOrder(loadedIds);
            setReposRev((n) => n + 1);
          }
          if (workspace.pages && Object.keys(workspace.pages).length > 0) {
            setPages((draft) => {
              for (const k of Object.keys(draft)) delete draft[k];
              for (const [k, v] of Object.entries(workspace.pages)) {
                draft[k] = structuredClone(v);
              }
            });
          }
          if (workspace.blocks) {
            setBlocks((draft) => {
              for (const k of Object.keys(draft)) delete draft[k];
              for (const [k, v] of Object.entries(workspace.blocks)) {
                draft[k] = structuredClone(v);
              }
            });
          }
          if (
            Array.isArray(workspace.enabledGraphs) &&
            workspace.enabledGraphs.length > 0
          ) {
            setEnabledGraphs(
              workspace.enabledGraphs.filter((id) => Boolean(loadedGraphs[id])),
            );
          }
          if (
            workspace.activePageId &&
            workspace.pages?.[workspace.activePageId]
          ) {
            setActivePageId(workspace.activePageId);
          }
          setGraphRev((n) => n + 1);
        } finally {
          hydrating = false;
        }
      })
      .catch(() => undefined);
  }

  const clearAllTimers = () => {
    for (const t of activeTimers.values()) clearTimeout(t);
    activeTimers.clear();
  };

  const graphList = createMemo(() => {
    reposRev();
    const order = graphOrder();
    const gMap = untrack(() => graphs);
    return order
      .map((id) => gMap[id])
      .filter((g): g is RoamGraphMeta => Boolean(g));
  });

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
      if (
        p.title.toLowerCase().includes(q) ||
        p.graphId.toLowerCase().includes(q)
      ) {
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

  const repoMapRunFor = (graphId: GraphId): RepoMapRun | undefined => {
    mapRunRev();
    return untrack(() => repoMapRuns[graphId]);
  };

  const resolveReposForGraphs = (graphIds: readonly GraphId[]): LinkedRepo[] => {
    const byName = new Map<string, LinkedRepo>();
    for (const gid of graphIds) {
      const list = untrack(() => graphs[gid]?.linkedRepos ?? []);
      for (const r of list) {
        const existing = byName.get(r.name);
        if (!existing) {
          byName.set(r.name, { ...r });
        } else if (
          existing.access === "read-only" &&
          r.access === "read-write"
        ) {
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
    const curPage = untrack(() => pages[activePageId()]);
    const graphId = curPage?.graphId ?? untrack(graphOrder)[0];
    if (!graphId) return;
    const id = `p-${Date.now().toString(36)}-${blockSeq++}`;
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
    schedulePersist();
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
        if (prev.length === 1) return prev;
        return prev.filter((g) => g !== graphId);
      }
      return [...prev, graphId];
    });
    schedulePersist();
  };

  const createGraph = (input: CreateGraphInput): GraphId | null => {
    const name = input.name.trim();
    if (!name) return null;

    const existingIds = new Set(untrack(graphOrder));
    const id = slugifyGraphId(name, existingIds);
    const color =
      input.color ??
      GRAPH_COLOR_PALETTE[existingIds.size % GRAPH_COLOR_PALETTE.length]!;

    const linkedRepos: LinkedRepo[] = [];
    if (input.repo && input.repo.name.trim()) {
      linkedRepos.push({
        id: `repo-${Date.now().toString(36)}-${blockSeq++}`,
        name: input.repo.name.trim(),
        defaultBranch: (input.repo.defaultBranch ?? "main").trim() || "main",
        localPath: input.repo.localPath.trim(),
        access: input.repo.access ?? "read-write",
      });
    }

    const newGraph: RoamGraphMeta = {
      id,
      name,
      color,
      description:
        input.description?.trim() ||
        (linkedRepos[0]
          ? `Knowledge graph linked to ${linkedRepos[0].localPath}`
          : `Local knowledge graph for ${name}`),
      linkedRepos,
    };

    const pageId = `p-${id}-index`;
    const blockUid = `b-${id}-intro-${blockSeq++}`;
    const introText = linkedRepos[0]
      ? `Attached local repo \`${linkedRepos[0].localPath}\` (\`${linkedRepos[0].defaultBranch}\`). Click **Map repo** in the left rail to have an agent map this codebase into pages and wikilinks. #repo-graph`
      : `New graph **${name}** created. Attach a local Git repo to map it with an agent, or start outlining here.`;

    setGraphs((draft) => {
      draft[id] = newGraph;
    });
    setGraphOrder((prev) => [...prev, id]);
    setEnabledGraphs((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setPages((draft) => {
      draft[pageId] = { id: pageId, graphId: id, title: `${name} Overview` };
    });
    setBlocks((draft) => {
      draft[blockUid] = {
        uid: blockUid,
        pageId,
        graphId: id,
        parentUid: null,
        order: 0,
        text: introText,
      };
    });
    setReposRev((n) => n + 1);
    setGraphRev((n) => n + 1);
    setActivePageId(pageId);
    setZoomedBlockUid(null);
    schedulePersist();
    return id;
  };

  const deleteGraph = (graphId: GraphId): boolean => {
    const order = untrack(graphOrder);
    if (!order.includes(graphId)) return false;

    const controller = mapAbortControllers.get(graphId);
    if (controller) {
      controller.abort();
      mapAbortControllers.delete(graphId);
    }

    const removedPageIds = new Set<string>();
    const curPages = untrack(() => pages);
    for (const p of Object.values(curPages)) {
      if (p.graphId === graphId) removedPageIds.add(p.id);
    }

    setGraphs((draft) => {
      delete draft[graphId];
    });
    setGraphOrder((prev) => prev.filter((id) => id !== graphId));
    setEnabledGraphs((prev) => {
      const next = prev.filter((id) => id !== graphId);
      if (next.length > 0) return next;
      const fallback = order.find((id) => id !== graphId);
      return fallback ? [fallback] : [];
    });
    setPages((draft) => {
      for (const pid of removedPageIds) delete draft[pid];
    });
    setBlocks((draft) => {
      for (const [uid, blk] of Object.entries(draft)) {
        if (blk.graphId === graphId || removedPageIds.has(blk.pageId)) {
          delete draft[uid];
        }
      }
    });
    setSidebarPageIds((prev) => prev.filter((id) => !removedPageIds.has(id)));
    if (removedPageIds.has(untrack(activePageId))) {
      const remaining = Object.keys(untrack(() => pages));
      setActivePageId(remaining[0] ?? "");
      setZoomedBlockUid(null);
    }
    setReposRev((n) => n + 1);
    setGraphRev((n) => n + 1);
    schedulePersist();
    return true;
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
    schedulePersist();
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
    schedulePersist();
  };

  const toggleRepoAccess = (graphId: GraphId, repoId: string) => {
    setGraphs((draft) => {
      const repo = draft[graphId]?.linkedRepos.find((r) => r.id === repoId);
      if (repo) {
        repo.access = repo.access === "read-write" ? "read-only" : "read-write";
      }
    });
    setReposRev((n) => n + 1);
    schedulePersist();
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
    schedulePersist();
  };

  const updateBlockText = (uid: string, text: string) => {
    setBlocks((draft) => {
      const b = draft[uid];
      if (b) b.text = text;
    });
    setGraphRev((n) => n + 1);
    schedulePersist();
  };

  const addChildBlock = (
    pageId: string,
    parentUid: string | null,
    text = "",
    isTask = false,
  ): string => {
    const page = untrack(() => pages[pageId]);
    const graphId: GraphId = page?.graphId ?? untrack(graphOrder)[0] ?? "";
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
    schedulePersist();
    return uid;
  };

  const applyMappedGraph = (
    graphId: GraphId,
    mapped: MappedRepoGraph,
    meta?: { repoName?: string; cli?: AgentCliId },
  ): { pagesCreated: number; blocksCreated: number; firstPageId: string | null } => {
    if (!untrack(() => graphs[graphId])) {
      return { pagesCreated: 0, blocksCreated: 0, firstPageId: null };
    }

    // Replace existing pages in this graph so re-mapping produces a clean, up-to-date map
    const existingPages = untrack(() => pages);
    const oldPageIds = new Set<string>();
    for (const p of Object.values(existingPages)) {
      if (p.graphId === graphId) oldPageIds.add(p.id);
    }

    const newPages: Record<string, RoamPage> = {};
    const newBlocks: Record<string, RoamBlock> = {};
    let firstPageId: string | null = null;
    let blocksCreated = 0;

    const addMappedBlocks = (
      pageId: string,
      parentUid: string | null,
      items: MappedBlockInput[],
    ) => {
      items.forEach((item, idx) => {
        const uid = `b-map-${Date.now().toString(36)}-${blockSeq++}`;
        newBlocks[uid] = {
          uid,
          pageId,
          graphId,
          parentUid,
          order: idx,
          text: item.text,
          isTask: item.isTask,
          done: false,
          agentGenerated: true,
        };
        blocksCreated++;
        if (item.children && item.children.length > 0) {
          addMappedBlocks(pageId, uid, item.children);
        }
      });
    };

    mapped.pages.forEach((pageInput, pageIdx) => {
      const slug =
        pageInput.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 32) || `page-${pageIdx + 1}`;
      const pageId = `p-${graphId}-${slug}-${blockSeq++}`;
      if (!firstPageId) firstPageId = pageId;

      newPages[pageId] = {
        id: pageId,
        graphId,
        title: pageInput.title,
      };

      const topBlocks: MappedBlockInput[] =
        pageIdx === 0 && mapped.summary
          ? [
              {
                text: `${mapped.summary}${meta?.cli ? ` #mapped-by-${meta.cli}` : " #repo-map"}`,
              },
              ...pageInput.blocks,
            ]
          : pageInput.blocks;

      addMappedBlocks(pageId, null, topBlocks);
    });

    setPages((draft) => {
      for (const pid of oldPageIds) delete draft[pid];
      for (const [pid, p] of Object.entries(newPages)) draft[pid] = p;
    });
    setBlocks((draft) => {
      for (const [uid, b] of Object.entries(draft)) {
        if (b.graphId === graphId || oldPageIds.has(b.pageId)) {
          delete draft[uid];
        }
      }
      for (const [uid, b] of Object.entries(newBlocks)) draft[uid] = b;
    });
    setSidebarPageIds((prev) => prev.filter((id) => !oldPageIds.has(id)));
    setEnabledGraphs((prev) =>
      prev.includes(graphId) ? prev : [...prev, graphId],
    );
    setGraphRev((n) => n + 1);

    if (firstPageId) {
      setActivePageId(firstPageId);
      setZoomedBlockUid(null);
    }

    schedulePersist();
    return {
      pagesCreated: Object.keys(newPages).length,
      blocksCreated,
      firstPageId,
    };
  };

  const cancelRepoMap = (graphId: GraphId) => {
    const controller = mapAbortControllers.get(graphId);
    if (controller) {
      controller.abort();
      mapAbortControllers.delete(graphId);
    }
    setRepoMapRuns((draft) => {
      const run = draft[graphId];
      if (run && run.status === "running") {
        run.status = "cancelled";
        run.finishedAt = timeLabel();
        run.logs.push("Cancelled by user.");
      }
    });
    setMapRunRev((n) => n + 1);
  };

  const mapRepoForGraph = async (
    graphId: GraphId,
    repoId?: string,
    cli?: AgentCliId,
    model?: string,
  ): Promise<void> => {
    const graph = untrack(() => graphs[graphId]);
    if (!graph) return;
    const repo =
      (repoId && graph.linkedRepos.find((r) => r.id === repoId)) ||
      graph.linkedRepos[0];
    if (!repo) return;

    const existing = mapAbortControllers.get(graphId);
    if (existing) existing.abort();
    const controller = new AbortController();
    mapAbortControllers.set(graphId, controller);

    const chosenCli = cli ?? untrack(selectedCli) ?? undefined;
    const chosenModel = (model ?? untrack(selectedModel)).trim() || undefined;

    setRepoMapRuns((draft) => {
      draft[graphId] = {
        graphId,
        repoName: repo.name,
        repoPath: repo.localPath,
        cli: chosenCli,
        model: chosenModel,
        status: "running",
        logs: [
          `Starting repo map for ${repo.name} (${repo.localPath})${chosenModel ? ` using ${chosenModel}` : ""}…`,
        ],
        startedAt: timeLabel(),
      };
    });
    setMapRunRev((n) => n + 1);

    try {
      const result = await streamMapRepo(
        {
          graphId,
          graphName: graph.name,
          repoPath: repo.localPath,
          repoName: repo.name,
          cli: chosenCli,
          model: chosenModel,
        },
        {
          onStatus: (st) => {
            setRepoMapRuns((draft) => {
              const run = draft[graphId];
              if (!run) return;
              run.cli = st.cli;
              run.model = st.model ?? run.model;
              run.repoPath = st.repoPath;
              run.logs.push(
                `Using ${st.cli}${st.model ? ` (${st.model})` : ""} on ${st.repoPath}`,
              );
            });
            setMapRunRev((n) => n + 1);
          },
          onLog: (line) => {
            setRepoMapRuns((draft) => {
              const run = draft[graphId];
              if (!run) return;
              run.logs.push(line);
              if (run.logs.length > 80) {
                run.logs.splice(0, run.logs.length - 80);
              }
            });
            setMapRunRev((n) => n + 1);
          },
        },
        controller.signal,
      );

      const applied = applyMappedGraph(graphId, result.mapped, {
        repoName: result.repoName,
        cli: result.cli,
      });

      setRepoMapRuns((draft) => {
        const run = draft[graphId];
        if (!run) return;
        run.status = "completed";
        run.cli = result.cli;
        run.finishedAt = timeLabel();
        run.summary = result.mapped.summary;
        run.pagesCreated = applied.pagesCreated;
        run.blocksCreated = applied.blocksCreated;
        run.logs.push(
          `Mapped ${applied.pagesCreated} pages and ${applied.blocksCreated} blocks.`,
        );
      });
      setMapRunRev((n) => n + 1);
    } catch (err) {
      if (controller.signal.aborted) return;
      const message = err instanceof Error ? err.message : String(err);
      setRepoMapRuns((draft) => {
        const run = draft[graphId];
        if (!run) return;
        run.status = "error";
        run.finishedAt = timeLabel();
        run.error = message;
        run.logs.push(`Error: ${message}`);
      });
      setMapRunRev((n) => n + 1);
    } finally {
      if (mapAbortControllers.get(graphId) === controller) {
        mapAbortControllers.delete(graphId);
      }
    }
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
    for (const c of mapAbortControllers.values()) c.abort();
    mapAbortControllers.clear();

    setGraphs((draft) => {
      for (const k of Object.keys(draft)) delete draft[k];
    });
    setGraphOrder([]);
    setReposRev((n) => n + 1);
    setPages((draft) => {
      for (const k of Object.keys(draft)) delete draft[k];
    });
    setBlocks((draft) => {
      for (const k of Object.keys(draft)) delete draft[k];
    });
    setAgents((draft) => {
      for (const k of Object.keys(draft)) delete draft[k];
    });
    setRepoMapRuns((draft) => {
      for (const k of Object.keys(draft)) delete draft[k];
    });
    setMapRunRev((n) => n + 1);
    setAgentIds([]);
    setActivePageId("");
    setZoomedBlockUid(null);
    setSidebarPageIds([]);
    setEnabledGraphs([]);
    setSelectedAgentId(null);
    setGraphRev((n) => n + 1);
    setAgentRev((n) => n + 1);
    schedulePersist();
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
    graphList,
    mountedRepos,
    maxHops,
    selectedAgentId,
    availableClis,
    selectedCli,
    setSelectedCli,
    selectedModel,
    setSelectedModel,
    modelsForSelectedCli,
    repoMapRunFor,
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
    createGraph,
    deleteGraph,
    linkRepoToGraph,
    unlinkRepoFromGraph,
    toggleRepoAccess,
    setMaxHops,
    selectAgent: setSelectedAgentId,
    toggleBlockCollapse,
    toggleTaskDone,
    updateBlockText,
    addChildBlock,
    applyMappedGraph,
    mapRepoForGraph,
    cancelRepoMap,
    dispatchAgent,
    stopAgent,
    resetRoam,
  };
}

export const RoamContext = createContext<RoamState>();

export const RoamProvider: ParentComponent<CreateRoamOptions> = (props) => {
  const state = createRoamState(
    untrack(() => ({ stepDelayMs: props.stepDelayMs, persist: props.persist })),
  );
  return <RoamContext value={state}>{props.children}</RoamContext>;
};

export function useRoam(): RoamState {
  return useContext(RoamContext);
}
