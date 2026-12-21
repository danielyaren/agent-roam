import {
  createContext,
  createMemo,
  createSignal,
  createStore,
  onFlush,
  untrack,
  useContext,
  type ParentComponent,
} from "solid-js";
import {
  buildSortKey,
  depth as addrDepth,
  mintNextChildId,
} from "../domain/address.ts";
import {
  MockAgentRuntimeAdapter,
  type AgentRunHandle,
  type AgentRuntimeAdapter,
} from "../domain/agentRuntime.ts";
import {
  compileContextForNode,
  type CompiledContextBundle,
} from "../domain/context.ts";
import {
  visibleRowRange,
  type Line,
  type Row,
} from "../domain/layout.ts";
import { plain, references } from "../domain/markdown.ts";
import {
  buildOutlineEntries,
  type OutlineEntry,
} from "../domain/outline.ts";
import {
  CLASSIC_INDEX_DEFS,
  createWorkspaceSeed,
  ENGINEERING_INDEX_DEFS,
  estimateTokens,
} from "../domain/seeds.ts";
import {
  LocalStorageAdapter,
  type StorageAdapter,
} from "../domain/storage.ts";
import {
  expandToTrail,
  push as pushTrail,
  type TrailEntry,
} from "../domain/trail.ts";
import type {
  AgentRun,
  ExecutionStatus,
  GraphEdge,
  NodeKind,
  TraceEvent,
  WorkspaceId,
  WorkspaceSnapshot,
  ZettelNode,
} from "../domain/types.ts";

export type Theme = "dark" | "light";
export type RightPanelTab = "context" | "trail";

export interface AccountStats {
  totalNotes: number;
  topLevel: number;
  deepest: number;
  totalLinks: number;
  activeRuns: number;
  draftCount: number;
}

export interface CreateChildInput {
  title: string;
  body: string;
  kind?: NodeKind;
  asDraft?: boolean;
}

export interface UpdateNodePatch {
  title?: string;
  body?: string;
  status?: ExecutionStatus;
  kind?: NodeKind;
  summary?: string;
}

export interface SlipboxState {
  workspaceId: () => WorkspaceId;
  indexDefs: () => ReadonlyArray<readonly [string, string]>;
  nodes: Readonly<Record<string, ZettelNode>>;
  edges: () => readonly GraphEdge[];
  runs: Readonly<Record<string, AgentRun>>;

  theme: () => Theme;
  rightPanelTab: () => RightPanelTab;
  selectedUuid: () => string | null;
  hoistedUuid: () => string | null;

  isExpanded: (uuid: string) => boolean;
  isTraceOpen: (uuid: string) => boolean;
  composerFor: () => string | null;
  linkInputFor: () => string | null;
  editingTextFor: () => string | null;
  lastInserted: () => string | null;
  searchQuery: () => string;
  gotoQuery: () => string | null;
  trail: () => readonly TrailEntry[];
  scrollTop: () => number;
  viewportH: () => number;

  noteCount: () => number;
  outlineEntries: () => readonly OutlineEntry[];
  entryDepthOf: (uuid: string) => number;
  layout: () => { rows: Row[]; total: number };
  visibleAddrs: () => readonly string[];
  topSpacer: () => number;
  bottomSpacer: () => number;
  connectorLines: () => readonly Line[];
  accountStats: () => AccountStats;

  resolveUuid: (uuidOrLuhmannId: string) => string | null;
  hasNodeById: (luhmannId: string) => boolean;
  plainBodyOf: (uuid: string) => string;
  matchNodes: (query: string, limit?: number) => string[];
  deriveNextChildId: (parentUuid: string) => string;
  forwardRefsOf: (uuid: string) => readonly string[];
  backRefsOf: (uuid: string) => readonly string[];
  blockersOf: (uuid: string) => readonly string[];
  transcludedTargetsOf: (structureUuid: string) => readonly string[];
  runsForNode: (uuid: string) => readonly AgentRun[];
  latestRunForNode: (uuid: string) => AgentRun | undefined;
  compiledContextFor: (uuid: string) => CompiledContextBundle;
  isContextItemExcluded: (nodeUuid: string, itemId: string) => boolean;
  ancestryOf: (uuid: string) => readonly ZettelNode[];

  // Workspace & navigation actions
  switchWorkspace: (id: WorkspaceId) => Promise<void>;
  resetWorkspace: () => Promise<void>;
  selectNode: (uuid: string | null) => void;
  hoistNode: (uuid: string | null) => void;
  setRightPanelTab: (tab: RightPanelTab) => void;
  toggleExpand: (uuid: string) => void;
  toggleTraceDrawer: (uuid: string) => void;
  jump: (uuidOrLuhmannId: string) => void;
  expandTo: (targetUuidOrId: string, fromUuidOrId: string) => void;
  reopen: (uuidOrLuhmannId: string) => void;
  collapseAll: () => void;
  toggleTheme: () => void;
  setSearchQuery: (q: string) => void;

  // Editing & authoring
  openComposer: (parentUuid: string) => void;
  cancelComposer: () => void;
  submitComposer: (parentUuid: string, input: CreateChildInput) => string | null;
  startEditText: (uuid: string) => void;
  stopEditText: () => void;
  updateNode: (uuid: string, patch: UpdateNodePatch) => void;
  toggleLinkInput: (uuid: string) => void;
  chooseLink: (fromUuid: string, targetUuid: string) => boolean;

  // Drafts, Structure notes, Context & Agents
  acceptDraft: (uuid: string) => string | null;
  discardDraft: (uuid: string) => void;
  autoDraftSubtasks: (parentUuid: string) => Promise<string[]>;
  runAgent: (nodeUuid: string) => string | null;
  pauseAgent: (nodeUuid: string) => void;
  resumeAgent: (nodeUuid: string) => void;
  cancelAgent: (nodeUuid: string) => void;
  steerAgent: (nodeUuid: string, instruction: string) => void;
  promoteTraceEvent: (runId: string, eventId: string) => string | null;
  toggleContextItem: (nodeUuid: string, itemId: string) => void;
  addTransclusion: (structureUuid: string, targetUuid: string) => boolean;
  removeTransclusion: (structureUuid: string, targetUuid: string) => void;

  // Trail, goto, viewport
  clearTrail: () => void;
  openAccountCleanup: () => void;
  openGoto: () => void;
  setGotoQuery: (q: string) => void;
  closeGoto: () => void;
  submitGoto: () => string | null;
  setViewportMetrics: (scrollTop: number, viewportH: number) => void;
  reportHeight: (uuid: string, height: number) => void;
  reportHeights: (updates: ReadonlyArray<readonly [string, number]>) => void;
  registerScroller: (fn: (uuid: string) => void) => () => void;
}

function sameStringArray(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function sameLines(a: readonly Line[], b: readonly Line[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i]!.top !== b[i]!.top || a[i]!.height !== b[i]!.height) return false;
  }
  return true;
}

function estimateRowHeight(entry: OutlineEntry): number {
  return entry.depth === 1 ? 62 : 44;
}

function makeUuid(prefix = "n"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 24) || "task"
  );
}

export interface CreateSlipboxOptions {
  initialWorkspace?: WorkspaceId;
  initialSnapshot?: WorkspaceSnapshot;
  storage?: StorageAdapter;
  runtime?: AgentRuntimeAdapter;
}

export function createSlipboxState(
  options: CreateSlipboxOptions = {},
): SlipboxState {
  const storage = options.storage ?? new LocalStorageAdapter();
  const runtime = options.runtime ?? new MockAgentRuntimeAdapter();
  const initialWs: WorkspaceId =
    options.initialSnapshot?.workspaceId ??
    options.initialWorkspace ??
    "engineering";
  const initialSnap =
    options.initialSnapshot ?? createWorkspaceSeed(initialWs);

  const [workspaceId, setWorkspaceId] = createSignal<WorkspaceId>(initialWs);
  const [nodes, setNodes] = createStore<Record<string, ZettelNode>>(
    structuredClone(initialSnap.nodes),
  );
  const [edges, setEdges] = createSignal<GraphEdge[]>(
    structuredClone(initialSnap.edges),
  );
  const [runs, setRuns] = createStore<Record<string, AgentRun>>(
    structuredClone(initialSnap.runs),
  );
  const [nodesRev, setNodesRev] = createSignal(0);
  const [structureRev, setStructureRev] = createSignal(0);
  const [refsRev, setRefsRev] = createSignal(0);
  const [runsRev, setRunsRev] = createSignal(0);

  // Non-proxied mirrors for fast indexing and search
  let plainNodes: Record<string, ZettelNode> = structuredClone(
    initialSnap.nodes,
  );
  const idToUuid = new Map<string, string>();
  const searchIndex = new Map<string, string>();
  const plainBodyCache = new Map<string, string>();

  const rebuildMirrors = (source: Record<string, ZettelNode>) => {
    plainNodes = structuredClone(source);
    idToUuid.clear();
    searchIndex.clear();
    plainBodyCache.clear();
    for (const node of Object.values(plainNodes)) {
      if (node.luhmannId) idToUuid.set(node.luhmannId, node.uuid);
      searchIndex.set(
        node.uuid,
        `${(node.luhmannId ?? "draft").toLowerCase()}\0${node.title.toLowerCase()}\0${node.body.toLowerCase()}`,
      );
    }
  };
  rebuildMirrors(initialSnap.nodes);

  const updateMirrorNode = (node: ZettelNode) => {
    const prev = plainNodes[node.uuid];
    if (prev?.luhmannId && prev.luhmannId !== node.luhmannId) {
      idToUuid.delete(prev.luhmannId);
    }
    plainNodes[node.uuid] = structuredClone(node);
    if (node.luhmannId) idToUuid.set(node.luhmannId, node.uuid);
    searchIndex.set(
      node.uuid,
      `${(node.luhmannId ?? "draft").toLowerCase()}\0${node.title.toLowerCase()}\0${node.body.toLowerCase()}`,
    );
    plainBodyCache.delete(node.uuid);
  };

  const removeMirrorNode = (uuid: string) => {
    const prev = plainNodes[uuid];
    if (prev?.luhmannId) idToUuid.delete(prev.luhmannId);
    delete plainNodes[uuid];
    searchIndex.delete(uuid);
    plainBodyCache.delete(uuid);
  };

  // Active parallel agent handles (keyed by nodeUuid)
  const activeHandles = new Map<string, AgentRunHandle>();

  const defaultSelected =
    initialWs === "engineering" && plainNodes["n-4a2"]
      ? "n-4a2"
      : Object.keys(plainNodes)[0] ?? null;

  const [selectedUuid, setSelectedUuid] = createSignal<string | null>(
    defaultSelected,
  );
  const [hoistedUuid, setHoistedUuid] = createSignal<string | null>(null);
  const [rightPanelTab, setRightPanelTab] =
    createSignal<RightPanelTab>("context");
  const [theme, setTheme] = createSignal<Theme>("dark");

  const [expanded, setExpanded] = createStore<Record<string, true>>({});
  const [expandedRev, setExpandedRev] = createSignal(0);
  const [traceOpen, setTraceOpen] = createStore<Record<string, true>>({});
  const [excludedContext, setExcludedContext] = createStore<
    Record<string, Record<string, true>>
  >({});
  const [excludedRev, setExcludedRev] = createSignal(0);

  const [composerFor, setComposerFor] = createSignal<string | null>(null);
  const [linkInputFor, setLinkInputFor] = createSignal<string | null>(null);
  const [editingTextFor, setEditingTextFor] = createSignal<string | null>(null);
  const [lastInserted, setLastInserted] = createSignal<string | null>(null);
  const [searchQuery, setSearchQuery] = createSignal("");
  const [gotoQuery, setGotoQuery] = createSignal<string | null>(null);
  const [trail, setTrail] = createSignal<TrailEntry[]>([]);
  const [scrollTop, setScrollTop] = createSignal(0);
  const [viewportH, setViewportH] = createSignal(900);

  const heightCache: Record<string, number> = {};
  const [heightsRev, setHeightsRev] = createSignal(0);

  let scroller: ((uuid: string) => void) | null = null;
  let queuedScrollUuid: string | null = null;

  let persistTimer: ReturnType<typeof setTimeout> | null = null;
  const persistNow = () => {
    if (persistTimer !== null) clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      persistTimer = null;
      const snap: WorkspaceSnapshot = {
        workspaceId: untrack(workspaceId),
        nodes: structuredClone(plainNodes),
        edges: structuredClone(untrack(edges)),
        runs: JSON.parse(JSON.stringify(untrack(() => runs))) as Record<
          string,
          AgentRun
        >,
        updatedAt: new Date().toISOString(),
      };
      void storage.save(snap);
    }, 30);
  };

  // Attempt async hydration from StorageAdapter on startup (only if no explicit initialSnapshot was passed)
  if (!options.initialSnapshot) {
    void storage.load(initialWs).then((saved) => {
      if (saved && Object.keys(saved.nodes).length > 0 && untrack(workspaceId) === initialWs) {
        applySnapshot(saved, false);
      }
    });
  }

  const applySnapshot = (snap: WorkspaceSnapshot, shouldPersist = false) => {
    for (const handle of activeHandles.values()) {
      handle.cancel();
    }
    activeHandles.clear();

    rebuildMirrors(snap.nodes);
    setNodes((draft) => {
      for (const k of Object.keys(draft)) delete draft[k];
      for (const [k, v] of Object.entries(snap.nodes)) {
        draft[k] = structuredClone(v);
      }
    });
    setEdges(structuredClone(snap.edges));
    setRuns((draft) => {
      for (const k of Object.keys(draft)) delete draft[k];
      for (const [k, v] of Object.entries(snap.runs)) {
        draft[k] = structuredClone(v);
      }
    });
    setExpanded((draft) => {
      for (const k of Object.keys(draft)) delete draft[k];
    });
    setTraceOpen((draft) => {
      for (const k of Object.keys(draft)) delete draft[k];
    });
    for (const k of Object.keys(heightCache)) delete heightCache[k];

    setWorkspaceId(snap.workspaceId);
    setHoistedUuid(null);
    setComposerFor(null);
    setLinkInputFor(null);
    setEditingTextFor(null);
    setLastInserted(null);
    setTrail([]);
    const nextSel =
      snap.workspaceId === "engineering" && snap.nodes["n-4a2"]
        ? "n-4a2"
        : Object.keys(snap.nodes)[0] ?? null;
    setSelectedUuid(nextSel);

    setNodesRev((n) => n + 1);
    setStructureRev((n) => n + 1);
    setRefsRev((n) => n + 1);
    setRunsRev((n) => n + 1);
    setExpandedRev((n) => n + 1);
    setHeightsRev((n) => n + 1);

    if (shouldPersist) persistNow();
  };

  const requestScroll = (uuid: string) => {
    if (scroller) {
      onFlush(() => scroller?.(uuid));
    } else {
      queuedScrollUuid = uuid;
    }
  };

  const registerScroller = (fn: (uuid: string) => void): (() => void) => {
    scroller = fn;
    if (queuedScrollUuid !== null) {
      const pending = queuedScrollUuid;
      queuedScrollUuid = null;
      fn(pending);
    }
    return () => {
      if (scroller === fn) scroller = null;
    };
  };

  const indexDefs = createMemo(() =>
    workspaceId() === "engineering" ? ENGINEERING_INDEX_DEFS : CLASSIC_INDEX_DEFS,
  );

  const outlineEntries = createMemo<OutlineEntry[]>(() => {
    structureRev();
    return buildOutlineEntries(plainNodes, edges(), hoistedUuid());
  });

  const depthByUuid = createMemo(() => {
    const map = new Map<string, number>();
    for (const e of outlineEntries()) {
      map.set(e.uuid, e.depth);
    }
    return map;
  });

  const entryDepthOf = (uuid: string): number => depthByUuid().get(uuid) ?? 1;

  const noteCount = createMemo(() => {
    structureRev();
    return Object.keys(plainNodes).length;
  });

  const layout = createMemo<{ rows: Row[]; total: number }>(() => {
    heightsRev();
    const entries = outlineEntries();
    const rows: Row[] = new Array<Row>(entries.length);
    let y = 0;
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i]!;
      const h = Object.hasOwn(heightCache, entry.uuid)
        ? heightCache[entry.uuid]!
        : estimateRowHeight(entry);
      rows[i] = { addr: entry.uuid, top: y, height: h };
      y += h;
    }
    return { rows, total: y };
  });

  const visibleRange = createMemo(
    () => visibleRowRange(layout().rows, scrollTop(), viewportH()),
    { equals: (a, b) => a.start === b.start && a.end === b.end },
  );

  const visibleAddrs = createMemo(
    () => {
      const { start, end } = visibleRange();
      const rows = layout().rows;
      const out = new Array<string>(end - start);
      for (let i = start; i < end; i++) {
        out[i - start] = rows[i]!.addr;
      }
      return out;
    },
    { equals: sameStringArray },
  );

  const topSpacer = createMemo(() => {
    const { start, end } = visibleRange();
    const l = layout();
    if (start >= end) return l.total;
    return l.rows[start]!.top;
  });

  const bottomSpacer = createMemo(() => {
    const { start, end } = visibleRange();
    const l = layout();
    if (start >= end) return 0;
    const last = l.rows[end - 1]!;
    return Math.max(0, l.total - (last.top + last.height));
  });

  // Reference graph (forward & back by uuid) built from [[wikilinks]] + context_ref edges
  const refGraph = createMemo(() => {
    refsRev();
    const curEdges = edges();
    const forward = new Map<string, string[]>();
    const back = new Map<string, string[]>();

    const addPair = (src: string, dst: string) => {
      if (src === dst || !plainNodes[src] || !plainNodes[dst]) return;
      let f = forward.get(src);
      if (!f) {
        f = [];
        forward.set(src, f);
      }
      if (!f.includes(dst)) f.push(dst);

      let b = back.get(dst);
      if (!b) {
        b = [];
        back.set(dst, b);
      }
      if (!b.includes(src)) b.push(src);
    };

    for (const e of curEdges) {
      if (e.relation === "context_ref") {
        addPair(e.sourceUuid, e.targetUuid);
      }
    }
    for (const node of Object.values(plainNodes)) {
      if (node.body.includes("[[") || node.title.includes("[[")) {
        for (const refId of references(`${node.title}\n${node.body}`)) {
          const dst = idToUuid.get(refId);
          if (dst) addPair(node.uuid, dst);
        }
      }
    }

    return { forward, back };
  }, { lazy: true });

  const connectorLines = createMemo<Line[]>(
    () => {
      expandedRev();
      const expandedKeys = untrack(() => Object.keys(expanded));
      if (expandedKeys.length < 2) return [];
      const expandedSet = new Set(expandedKeys);
      const { forward } = refGraph();
      const rows = layout().rows;
      const rowMap = new Map<string, Row>();
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i]!;
        if (expandedSet.has(r.addr)) rowMap.set(r.addr, r);
      }

      const seen = new Set<string>();
      const lines: Line[] = [];
      for (const src of expandedSet) {
        const targets = forward.get(src);
        if (!targets) continue;
        const ra = rowMap.get(src);
        if (!ra) continue;
        for (const dst of targets) {
          if (!expandedSet.has(dst)) continue;
          const a = src <= dst ? src : dst;
          const b = src <= dst ? dst : src;
          const key = `${a}\0${b}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const rb = rowMap.get(dst);
          if (!rb) continue;
          const y1 = ra.top + ra.height / 2;
          const y2 = rb.top + rb.height / 2;
          lines.push({
            top: Math.min(y1, y2),
            height: Math.max(2, Math.abs(y2 - y1)),
          });
        }
      }
      return lines;
    },
    { equals: sameLines },
  );

  const accountStats = createMemo<AccountStats>(
    () => {
      nodesRev();
      runsRev();
      const all = Object.values(plainNodes);
      let topLevel = 0;
      let deepest = 0;
      let draftCount = 0;
      for (const n of all) {
        if (n.status === "draft" || n.luhmannId === null) {
          draftCount++;
          continue;
        }
        const d = /^[A-Za-z]+-\d+$/.test(n.luhmannId) ? 1 : addrDepth(n.luhmannId);
        if (d === 1) topLevel++;
        if (d > deepest) deepest = d;
      }
      let totalLinks = 0;
      for (const list of refGraph().forward.values()) {
        totalLinks += list.length;
      }
      let activeRuns = 0;
      for (const r of Object.values(untrack(() => runs))) {
        if (r.status === "running") activeRuns++;
      }
      return {
        totalNotes: all.length,
        topLevel,
        deepest,
        totalLinks,
        activeRuns,
        draftCount,
      };
    },
    { lazy: true },
  );

  const resolveUuid = (uuidOrLuhmannId: string): string | null => {
    nodesRev();
    if (Object.hasOwn(plainNodes, uuidOrLuhmannId)) return uuidOrLuhmannId;
    return idToUuid.get(uuidOrLuhmannId) ?? null;
  };

  const hasNodeById = (luhmannId: string): boolean => {
    nodesRev();
    return idToUuid.has(luhmannId);
  };

  const plainBodyOf = (uuid: string): string => {
    const body = nodes[uuid]?.body;
    if (body === undefined) return "";
    let cached = plainBodyCache.get(uuid);
    if (cached === undefined) {
      cached = plain(body);
      plainBodyCache.set(uuid, cached);
    }
    return cached;
  };

  const matchNodes = (rawQuery: string, limit?: number): string[] => {
    nodesRev();
    const q = rawQuery.trim().toLowerCase();
    if (q.length === 0) return [];
    const entries = untrack(outlineEntries);
    const out: string[] = [];
    for (let i = 0; i < entries.length; i++) {
      const uuid = entries[i]!.uuid;
      const hay = searchIndex.get(uuid);
      if (hay !== undefined && hay.includes(q)) {
        out.push(uuid);
        if (limit !== undefined && out.length >= limit) break;
      }
    }
    return out;
  };

  const deriveNextChildId = (parentUuid: string): string => {
    nodesRev();
    const parentNode = plainNodes[parentUuid];
    const parentId = parentNode?.luhmannId ?? "";
    const existingIds = Object.values(plainNodes).map((n) => n.luhmannId);
    return mintNextChildId(parentId, existingIds);
  };

  const forwardRefsOf = (uuid: string): readonly string[] =>
    refGraph().forward.get(uuid) ?? [];

  const backRefsOf = (uuid: string): readonly string[] =>
    refGraph().back.get(uuid) ?? [];

  const blockersOf = (uuid: string): readonly string[] =>
    edges()
      .filter((e) => e.relation === "blocks" && e.targetUuid === uuid)
      .map((e) => e.sourceUuid)
      .filter((id) => Boolean(plainNodes[id]));

  const transcludedTargetsOf = (structureUuid: string): readonly string[] =>
    edges()
      .filter((e) => e.relation === "transcludes" && e.sourceUuid === structureUuid)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      .map((e) => e.targetUuid)
      .filter((id) => Boolean(plainNodes[id]));

  const runsForNode = (uuid: string): readonly AgentRun[] => {
    runsRev();
    return Object.values(runs).filter((r) => r.nodeUuid === uuid);
  };

  const latestRunForNode = (uuid: string): AgentRun | undefined => {
    const list = runsForNode(uuid);
    return list.length > 0 ? list[list.length - 1] : undefined;
  };

  const isContextItemExcluded = (nodeUuid: string, itemId: string): boolean => {
    excludedRev();
    return Boolean(excludedContext[nodeUuid]?.[itemId]);
  };

  const compiledContextFor = (uuid: string): CompiledContextBundle => {
    nodesRev();
    excludedRev();
    const excludedMap = untrack(() => excludedContext[uuid] ?? {});
    const excludedSet = new Set(Object.keys(excludedMap));
    return compileContextForNode(uuid, plainNodes, edges(), excludedSet);
  };

  const ancestryOf = (uuid: string): readonly ZettelNode[] => {
    nodesRev();
    const parentMap = new Map<string, string>();
    for (const e of edges()) {
      if (e.relation === "parent") parentMap.set(e.targetUuid, e.sourceUuid);
    }
    const chain: ZettelNode[] = [];
    let cur: string | undefined = uuid;
    const seen = new Set<string>();
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      const n = plainNodes[cur];
      if (!n) break;
      chain.push(n);
      cur = parentMap.get(cur);
    }
    chain.reverse();
    return chain;
  };

  const expandUuid = (uuid: string) => {
    const already = untrack(() => Object.hasOwn(expanded, uuid));
    if (!already) {
      setExpanded((draft) => {
        draft[uuid] = true;
      });
      setExpandedRev((n) => n + 1);
    }
  };

  const switchWorkspace = async (id: WorkspaceId) => {
    if (id === untrack(workspaceId)) return;
    const saved = await storage.load(id);
    const snap = saved && Object.keys(saved.nodes).length > 0
      ? saved
      : createWorkspaceSeed(id);
    applySnapshot(snap, false);
  };

  const resetWorkspace = async () => {
    const ws = untrack(workspaceId);
    await storage.clear(ws);
    applySnapshot(createWorkspaceSeed(ws), true);
  };

  const selectNode = (uuid: string | null) => {
    setSelectedUuid(uuid);
  };

  const hoistNode = (uuid: string | null) => {
    setHoistedUuid(uuid);
    if (uuid) {
      setSelectedUuid(uuid);
      expandUuid(uuid);
    }
    setScrollTop(0);
  };

  const toggleExpand = (uuid: string) => {
    const wasExpanded = untrack(() => Object.hasOwn(expanded, uuid));
    setExpanded((draft) => {
      if (wasExpanded) delete draft[uuid];
      else draft[uuid] = true;
    });
    setExpandedRev((n) => n + 1);
    setLinkInputFor(null);
    setSelectedUuid(uuid);
  };

  const toggleTraceDrawer = (uuid: string) => {
    const wasOpen = untrack(() => Object.hasOwn(traceOpen, uuid));
    setTraceOpen((draft) => {
      if (wasOpen) delete draft[uuid];
      else draft[uuid] = true;
    });
  };

  const jump = (uuidOrLuhmannId: string) => {
    const uuid = resolveUuid(uuidOrLuhmannId);
    if (!uuid) return;
    // If hoisted outside this node's subtree, unhoist so the jump target is visible
    if (
      untrack(hoistedUuid) !== null &&
      !untrack(outlineEntries).some((e) => e.uuid === uuid)
    ) {
      setHoistedUuid(null);
    }
    expandUuid(uuid);
    setSelectedUuid(uuid);
    setLinkInputFor(null);
    setGotoQuery(null);
    const label = plainNodes[uuid]?.luhmannId ?? uuid;
    setTrail((t) => pushTrail(t, label, null));
    requestScroll(uuid);
  };

  const expandTo = (targetUuidOrId: string, fromUuidOrId: string) => {
    const targetUuid = resolveUuid(targetUuidOrId);
    if (!targetUuid) return;
    const fromUuid = resolveUuid(fromUuidOrId);
    if (
      untrack(hoistedUuid) !== null &&
      !untrack(outlineEntries).some((e) => e.uuid === targetUuid)
    ) {
      setHoistedUuid(null);
    }
    expandUuid(targetUuid);
    setSelectedUuid(targetUuid);
    setLinkInputFor(null);
    const targetLabel = plainNodes[targetUuid]?.luhmannId ?? targetUuid;
    const fromLabel =
      (fromUuid ? plainNodes[fromUuid]?.luhmannId : null) ?? fromUuidOrId;
    setTrail((t) => expandToTrail(t, targetLabel, fromLabel));
    requestScroll(targetUuid);
  };

  const reopen = (uuidOrLuhmannId: string) => {
    const uuid = resolveUuid(uuidOrLuhmannId);
    if (!uuid) return;
    expandUuid(uuid);
    setSelectedUuid(uuid);
    setLinkInputFor(null);
    requestScroll(uuid);
  };

  const collapseAll = () => {
    setExpanded((draft) => {
      for (const k of Object.keys(draft)) delete draft[k];
    });
    setTraceOpen((draft) => {
      for (const k of Object.keys(draft)) delete draft[k];
    });
    setExpandedRev((n) => n + 1);
    setLinkInputFor(null);
    setComposerFor(null);
    setEditingTextFor(null);
    for (const k of Object.keys(heightCache)) delete heightCache[k];
    setHeightsRev((n) => n + 1);
  };

  const toggleTheme = () => {
    setTheme((t) => (t === "dark" ? "light" : "dark"));
  };

  const openComposer = (parentUuid: string) => {
    setComposerFor(parentUuid);
    setSelectedUuid(parentUuid);
  };

  const cancelComposer = () => {
    setComposerFor(null);
  };

  const submitComposer = (
    parentUuid: string,
    input: CreateChildInput,
  ): string | null => {
    const title = input.title.trim();
    const body = input.body.trim();
    if (!title && !body) return null;

    const parentNode = plainNodes[parentUuid];
    if (!parentNode) return null;

    const isDraft = Boolean(input.asDraft);
    const existingIds = Object.values(plainNodes).map((n) => n.luhmannId);
    const luhmannId = isDraft
      ? null
      : mintNextChildId(parentNode.luhmannId ?? "", existingIds);

    const uuid = makeUuid(isDraft ? "draft" : "n");
    const now = new Date().toISOString();
    const finalTitle = title || body.slice(0, 64);
    const finalBody = body || title;

    const newNode: ZettelNode = {
      uuid,
      luhmannId,
      sortKey: buildSortKey(luhmannId),
      kind: input.kind ?? "task",
      title: finalTitle,
      body: finalBody,
      status: isDraft ? "draft" : "idle",
      tokenCount: estimateTokens(`${finalTitle}\n${finalBody}`, 0),
      codeAnchors: [],
      createdAt: now,
      updatedAt: now,
    };

    updateMirrorNode(newNode);
    setNodes((draft) => {
      draft[uuid] = structuredClone(newNode);
    });
    setEdges((prev) => [
      ...prev,
      {
        id: makeUuid("e"),
        sourceUuid: parentUuid,
        targetUuid: uuid,
        relation: "parent",
        position: prev.filter(
          (e) => e.relation === "parent" && e.sourceUuid === parentUuid,
        ).length,
      },
    ]);
    setNodesRev((n) => n + 1);
    setStructureRev((n) => n + 1);
    setRefsRev((n) => n + 1);
    setComposerFor(null);
    setLastInserted(uuid);
    setSelectedUuid(uuid);
    expandUuid(uuid);
    requestScroll(uuid);
    persistNow();
    return uuid;
  };

  const startEditText = (uuid: string) => {
    setEditingTextFor(uuid);
    setSelectedUuid(uuid);
  };

  const stopEditText = () => {
    setEditingTextFor(null);
  };

  const updateNode = (uuid: string, patch: UpdateNodePatch) => {
    const existing = plainNodes[uuid];
    if (!existing) return;

    const nextTitle = patch.title !== undefined ? patch.title : existing.title;
    const nextBody = patch.body !== undefined ? patch.body : existing.body;
    const nextStatus = patch.status ?? existing.status;
    const nextKind = patch.kind ?? existing.kind;
    const nextSummary =
      patch.summary !== undefined ? patch.summary : existing.summary;
    const nextTokens = estimateTokens(
      `${nextTitle}\n${nextBody}`,
      existing.codeAnchors.length,
    );
    const updatedAt = new Date().toISOString();

    const updated: ZettelNode = {
      ...existing,
      title: nextTitle,
      body: nextBody,
      status: nextStatus,
      kind: nextKind,
      summary: nextSummary,
      tokenCount: nextTokens,
      updatedAt,
    };

    const prevRefs = references(`${existing.title}\n${existing.body}`);
    const nextRefs = references(`${nextTitle}\n${nextBody}`);
    const refsChanged = !sameStringArray(prevRefs, nextRefs);

    updateMirrorNode(updated);
    setNodes((draft) => {
      const target = draft[uuid];
      if (!target) return;
      target.title = nextTitle;
      target.body = nextBody;
      target.status = nextStatus;
      target.kind = nextKind;
      target.summary = nextSummary;
      target.tokenCount = nextTokens;
      target.updatedAt = updatedAt;
    });
    setNodesRev((n) => n + 1);
    if (refsChanged) setRefsRev((n) => n + 1);
    persistNow();
  };

  const toggleLinkInput = (uuid: string) => {
    setLinkInputFor((cur) => (cur === uuid ? null : uuid));
  };

  const chooseLink = (fromUuid: string, targetUuid: string): boolean => {
    const fromNode = plainNodes[fromUuid];
    const targetNode = plainNodes[targetUuid];
    if (!fromNode || !targetNode || fromUuid === targetUuid) return false;
    if (!targetNode.luhmannId) return false;

    const alreadyRef = forwardRefsOf(fromUuid).includes(targetUuid);
    if (alreadyRef) return false;

    const nextBody = `${fromNode.body.trimEnd()} [[${targetNode.luhmannId}]]`;
    updateNode(fromUuid, { body: nextBody });
    setEdges((prev) => {
      const exists = prev.some(
        (e) =>
          e.relation === "context_ref" &&
          e.sourceUuid === fromUuid &&
          e.targetUuid === targetUuid,
      );
      if (exists) return prev;
      return [
        ...prev,
        {
          id: makeUuid("e"),
          sourceUuid: fromUuid,
          targetUuid,
          relation: "context_ref",
        },
      ];
    });
    setLinkInputFor(null);
    persistNow();
    return true;
  };

  const acceptDraft = (uuid: string): string | null => {
    const draftNode = plainNodes[uuid];
    if (!draftNode || draftNode.luhmannId !== null) return null;

    const parentEdge = untrack(edges).find(
      (e) => e.relation === "parent" && e.targetUuid === uuid,
    );
    const parentId = parentEdge
      ? (plainNodes[parentEdge.sourceUuid]?.luhmannId ?? "")
      : "";
    const existingIds = Object.values(plainNodes).map((n) => n.luhmannId);
    const mintedId = mintNextChildId(parentId, existingIds);
    const nextSortKey = buildSortKey(mintedId);
    const updatedAt = new Date().toISOString();

    const updated: ZettelNode = {
      ...draftNode,
      luhmannId: mintedId,
      sortKey: nextSortKey,
      status: "idle",
      updatedAt,
    };

    updateMirrorNode(updated);
    setNodes((draft) => {
      const target = draft[uuid];
      if (!target) return;
      target.luhmannId = mintedId;
      target.sortKey = nextSortKey;
      target.status = "idle";
      target.updatedAt = updatedAt;
    });
    setLastInserted(uuid);
    setNodesRev((n) => n + 1);
    setStructureRev((n) => n + 1);
    setRefsRev((n) => n + 1);
    persistNow();
    return mintedId;
  };

  const discardDraft = (uuid: string) => {
    const draftNode = plainNodes[uuid];
    if (!draftNode || draftNode.status !== "draft") return;

    removeMirrorNode(uuid);
    setNodes((draft) => {
      delete draft[uuid];
    });
    setEdges((prev) =>
      prev.filter((e) => e.sourceUuid !== uuid && e.targetUuid !== uuid),
    );
    if (untrack(selectedUuid) === uuid) {
      setSelectedUuid(null);
    }
    if (untrack(editingTextFor) === uuid) {
      setEditingTextFor(null);
    }
    setNodesRev((n) => n + 1);
    setStructureRev((n) => n + 1);
    setRefsRev((n) => n + 1);
    persistNow();
  };

  const autoDraftSubtasks = async (parentUuid: string): Promise<string[]> => {
    const parentNode = plainNodes[parentUuid];
    if (!parentNode) return [];

    const proposals = await runtime.draftSubtasks(parentNode);
    const createdUuids: string[] = [];
    const now = new Date().toISOString();
    const existingChildCount = untrack(edges).filter(
      (e) => e.relation === "parent" && e.sourceUuid === parentUuid,
    ).length;

    const newEdges: GraphEdge[] = [];
    for (let i = 0; i < proposals.length; i++) {
      const prop = proposals[i]!;
      const uuid = makeUuid("draft");
      const node: ZettelNode = {
        uuid,
        luhmannId: null,
        sortKey: "",
        kind: prop.kind,
        title: prop.title,
        body: prop.body,
        status: "draft",
        tokenCount: estimateTokens(`${prop.title}\n${prop.body}`, 0),
        codeAnchors: [],
        createdAt: now,
        updatedAt: now,
      };
      updateMirrorNode(node);
      setNodes((draft) => {
        draft[uuid] = structuredClone(node);
      });
      newEdges.push({
        id: makeUuid("e"),
        sourceUuid: parentUuid,
        targetUuid: uuid,
        relation: "parent",
        position: existingChildCount + i,
      });
      createdUuids.push(uuid);
    }

    setEdges((prev) => [...prev, ...newEdges]);
    setNodesRev((n) => n + 1);
    setStructureRev((n) => n + 1);
    persistNow();
    return createdUuids;
  };

  const runAgent = (nodeUuid: string): string | null => {
    let node = plainNodes[nodeUuid];
    if (!node) return null;

    // Invariant 3: starting a draft mints its permanent Luhmann ID first
    if (node.luhmannId === null) {
      acceptDraft(nodeUuid);
      node = plainNodes[nodeUuid]!;
    }

    // Cancel any existing run on this same node (sibling nodes remain untouched!)
    const prevHandle = activeHandles.get(nodeUuid);
    if (prevHandle) {
      prevHandle.cancel();
      activeHandles.delete(nodeUuid);
    }

    const bundle = compiledContextFor(nodeUuid);
    const worktree =
      node.worktreeBranch ??
      `zk/${(node.luhmannId ?? "task").toLowerCase()}-${slugify(node.title)}`;

    // Update node status & worktree without touching editingTextFor (Invariant 4)
    const updatedNode: ZettelNode = {
      ...node,
      status: "running",
      worktreeBranch: worktree,
      updatedAt: new Date().toISOString(),
    };
    updateMirrorNode(updatedNode);
    setNodes((draft) => {
      const target = draft[nodeUuid];
      if (!target) return;
      target.status = "running";
      target.worktreeBranch = worktree;
      target.updatedAt = updatedNode.updatedAt;
    });
    setNodesRev((n) => n + 1);

    // Open this node's trace drawer so the user sees the live stream
    setTraceOpen((draft) => {
      draft[nodeUuid] = true;
    });

    let capturedRunId = "";
    const handle = runtime.startRun({
      node: updatedNode,
      compiledContextUuids: bundle.includedUuids,
      onEvent: (event: TraceEvent) => {
        if (!capturedRunId) return;
        setRuns((draft) => {
          const run = draft[capturedRunId];
          if (run) {
            run.trace.push(event);
          }
        });
        setRunsRev((n) => n + 1);
        persistNow();
      },
      onStatus: (status: AgentRun["status"]) => {
        if (!capturedRunId) return;
        setRuns((draft) => {
          const run = draft[capturedRunId];
          if (run) run.status = status;
        });
        if (status === "completed") {
          activeHandles.delete(nodeUuid);
          updateNode(nodeUuid, { status: "done" });
        } else if (status === "paused") {
          updateNode(nodeUuid, { status: "approval_gate" });
        } else if (status === "failed") {
          activeHandles.delete(nodeUuid);
          updateNode(nodeUuid, { status: "blocked" });
        }
        setRunsRev((n) => n + 1);
        persistNow();
      },
    });

    capturedRunId = handle.runId;
    activeHandles.set(nodeUuid, handle);

    const newRun: AgentRun = {
      runId: capturedRunId,
      nodeUuid,
      status: "running",
      compiledContextUuids: bundle.includedUuids,
      trace: [],
    };
    setRuns((draft) => {
      draft[capturedRunId] = newRun;
    });
    setRunsRev((n) => n + 1);
    persistNow();
    return capturedRunId;
  };

  const pauseAgent = (nodeUuid: string) => {
    activeHandles.get(nodeUuid)?.pause();
  };

  const resumeAgent = (nodeUuid: string) => {
    activeHandles.get(nodeUuid)?.resume();
    updateNode(nodeUuid, { status: "running" });
  };

  const cancelAgent = (nodeUuid: string) => {
    const handle = activeHandles.get(nodeUuid);
    if (handle) {
      handle.cancel();
      activeHandles.delete(nodeUuid);
    }
  };

  const steerAgent = (nodeUuid: string, instruction: string) => {
    const trimmed = instruction.trim();
    if (!trimmed) return;

    // 1. Parse any [[luhmannId]] references in the steering instruction & add context_ref edges
    const refs = references(trimmed);
    if (refs.length > 0) {
      setEdges((prev) => {
        const next = prev.slice();
        let changed = false;
        for (const refId of refs) {
          const targetUuid = idToUuid.get(refId);
          if (!targetUuid || targetUuid === nodeUuid) continue;
          const exists = next.some(
            (e) =>
              e.relation === "context_ref" &&
              e.sourceUuid === nodeUuid &&
              e.targetUuid === targetUuid,
          );
          if (!exists) {
            next.push({
              id: makeUuid("e"),
              sourceUuid: nodeUuid,
              targetUuid,
              relation: "context_ref",
            });
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }

    // 2. Deliver to active handle (which appends human_steer & queues agent acknowledgement)
    const handle = activeHandles.get(nodeUuid);
    if (handle) {
      handle.steer(trimmed);
      return;
    }

    // Fallback if run is paused/completed without active handle: append directly to latest run
    const latest = latestRunForNode(nodeUuid);
    if (latest) {
      setRuns((draft) => {
        const run = draft[latest.runId];
        if (run) {
          run.trace.push({
            id: makeUuid("steer"),
            timestamp: new Date().toTimeString().slice(0, 8),
            type: "human_steer",
            label: "Human steer",
            detail: trimmed,
          });
        }
      });
      setRunsRev((n) => n + 1);
      persistNow();
    }
  };

  const promoteTraceEvent = (runId: string, eventId: string): string | null => {
    const run = untrack(() => runs[runId]);
    if (!run) return null;
    const evIdx = run.trace.findIndex((e) => e.id === eventId);
    if (evIdx === -1) return null;
    const ev = run.trace[evIdx]!;
    if (ev.promotedNodeUuid) return ev.promotedNodeUuid;

    const parentNode = plainNodes[run.nodeUuid];
    if (!parentNode || !parentNode.luhmannId) return null;

    const existingIds = Object.values(plainNodes).map((n) => n.luhmannId);
    const mintedId = mintNextChildId(parentNode.luhmannId, existingIds);
    const uuid = makeUuid("n");
    const now = new Date().toISOString();
    const title = ev.label;
    const body = `${ev.detail}\n\nPromoted from run \`${run.runId}\` on [[${parentNode.luhmannId}]].`;

    const newNode: ZettelNode = {
      uuid,
      luhmannId: mintedId,
      sortKey: buildSortKey(mintedId),
      kind: "note",
      title,
      body,
      summary: ev.detail.slice(0, 120),
      status: "done",
      tokenCount: estimateTokens(`${title}\n${body}`, 0),
      codeAnchors: [],
      createdAt: now,
      updatedAt: now,
    };

    updateMirrorNode(newNode);
    setNodes((draft) => {
      draft[uuid] = structuredClone(newNode);
    });
    setEdges((prev) => [
      ...prev,
      {
        id: makeUuid("e"),
        sourceUuid: parentNode.uuid,
        targetUuid: uuid,
        relation: "parent",
      },
    ]);
    setRuns((draft) => {
      const targetRun = draft[runId];
      if (targetRun && targetRun.trace[evIdx]) {
        targetRun.trace[evIdx]!.promotedNodeUuid = uuid;
      }
    });
    setLastInserted(uuid);
    setNodesRev((n) => n + 1);
    setStructureRev((n) => n + 1);
    setRefsRev((n) => n + 1);
    setRunsRev((n) => n + 1);
    persistNow();
    return uuid;
  };

  const toggleContextItem = (nodeUuid: string, itemId: string) => {
    const currentlyExcluded = untrack(() =>
      Boolean(excludedContext[nodeUuid]?.[itemId]),
    );
    setExcludedContext((draft) => {
      if (!draft[nodeUuid]) draft[nodeUuid] = {};
      if (currentlyExcluded) {
        delete draft[nodeUuid]![itemId];
      } else {
        draft[nodeUuid]![itemId] = true;
      }
    });
    setExcludedRev((n) => n + 1);
  };

  const addTransclusion = (
    structureUuid: string,
    targetUuid: string,
  ): boolean => {
    if (
      structureUuid === targetUuid ||
      !plainNodes[structureUuid] ||
      !plainNodes[targetUuid]
    ) {
      return false;
    }
    const existing = untrack(edges).some(
      (e) =>
        e.relation === "transcludes" &&
        e.sourceUuid === structureUuid &&
        e.targetUuid === targetUuid,
    );
    if (existing) return false;
    const count = untrack(edges).filter(
      (e) => e.relation === "transcludes" && e.sourceUuid === structureUuid,
    ).length;
    setEdges((prev) => [
      ...prev,
      {
        id: makeUuid("tr"),
        sourceUuid: structureUuid,
        targetUuid,
        relation: "transcludes",
        position: count,
      },
    ]);
    persistNow();
    return true;
  };

  const removeTransclusion = (structureUuid: string, targetUuid: string) => {
    setEdges((prev) =>
      prev.filter(
        (e) =>
          !(
            e.relation === "transcludes" &&
            e.sourceUuid === structureUuid &&
            e.targetUuid === targetUuid
          ),
      ),
    );
    persistNow();
  };

  const clearTrail = () => setTrail([]);

  const openAccountCleanup = () => {
    setSearchQuery("");
    setGotoQuery(null);
  };

  const openGoto = () => setGotoQuery("");
  const closeGoto = () => setGotoQuery(null);

  const submitGoto = (): string | null => {
    const q = untrack(gotoQuery);
    if (q === null) return null;
    const first = matchNodes(q, 1)[0];
    if (!first) return null;
    jump(first);
    return first;
  };

  const setViewportMetrics = (nextScrollTop: number, nextViewportH: number) => {
    setScrollTop(nextScrollTop);
    setViewportH(nextViewportH);
  };

  const reportHeights = (
    updates: ReadonlyArray<readonly [string, number]>,
  ) => {
    let changed = false;
    for (let i = 0; i < updates.length; i++) {
      const [uuid, height] = updates[i]!;
      if (height <= 0) continue;
      const prev = Object.hasOwn(heightCache, uuid)
        ? heightCache[uuid]!
        : undefined;
      if (prev !== undefined && Math.abs(prev - height) < 0.5) continue;
      heightCache[uuid] = height;
      changed = true;
    }
    if (changed) {
      setHeightsRev((n) => n + 1);
    }
  };

  const reportHeight = (uuid: string, height: number) => {
    reportHeights([[uuid, height]]);
  };

  return {
    workspaceId,
    indexDefs,
    nodes,
    edges,
    runs,
    theme,
    rightPanelTab,
    selectedUuid,
    hoistedUuid,
    isExpanded: (uuid) => Boolean(expanded[uuid]),
    isTraceOpen: (uuid) => Boolean(traceOpen[uuid]),
    composerFor,
    linkInputFor,
    editingTextFor,
    lastInserted,
    searchQuery,
    gotoQuery,
    trail,
    scrollTop,
    viewportH,
    noteCount,
    outlineEntries,
    entryDepthOf,
    layout,
    visibleAddrs,
    topSpacer,
    bottomSpacer,
    connectorLines,
    accountStats,
    resolveUuid,
    hasNodeById,
    plainBodyOf,
    matchNodes,
    deriveNextChildId,
    forwardRefsOf,
    backRefsOf,
    blockersOf,
    transcludedTargetsOf,
    runsForNode,
    latestRunForNode,
    compiledContextFor,
    isContextItemExcluded,
    ancestryOf,
    switchWorkspace,
    resetWorkspace,
    selectNode,
    hoistNode,
    setRightPanelTab,
    toggleExpand,
    toggleTraceDrawer,
    jump,
    expandTo,
    reopen,
    collapseAll,
    toggleTheme,
    setSearchQuery,
    openComposer,
    cancelComposer,
    submitComposer,
    startEditText,
    stopEditText,
    updateNode,
    toggleLinkInput,
    chooseLink,
    acceptDraft,
    discardDraft,
    autoDraftSubtasks,
    runAgent,
    pauseAgent,
    resumeAgent,
    cancelAgent,
    steerAgent,
    promoteTraceEvent,
    toggleContextItem,
    addTransclusion,
    removeTransclusion,
    clearTrail,
    openAccountCleanup,
    openGoto,
    setGotoQuery,
    closeGoto,
    submitGoto,
    setViewportMetrics,
    reportHeight,
    reportHeights,
    registerScroller,
  };
}

export const SlipboxContext = createContext<SlipboxState>();

export const SlipboxProvider: ParentComponent<CreateSlipboxOptions> = (
  props,
) => {
  const state = createSlipboxState(
    untrack(() => ({
      initialWorkspace: props.initialWorkspace,
      initialSnapshot: props.initialSnapshot,
      storage: props.storage,
      runtime: props.runtime,
    })),
  );
  return <SlipboxContext value={state}>{props.children}</SlipboxContext>;
};

export function useSlipbox(): SlipboxState {
  return useContext(SlipboxContext);
}
