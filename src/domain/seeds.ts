import { buildSortKey, parent as parentAddr } from "./address.ts";
import { references } from "./markdown.ts";
import { createSeedNotes, INDEX_DEFS, type Note } from "./notes.ts";
import type {
  AgentRun,
  CodeAnchor,
  GraphEdge,
  NodeKind,
  WorkspaceId,
  WorkspaceSnapshot,
  ZettelNode,
} from "./types.ts";

export function estimateTokens(text: string, anchorCount = 0): number {
  const words = text.trim().length === 0 ? 0 : text.trim().split(/\s+/).length;
  const textTokens = Math.max(24, Math.round(words * 1.45));
  return textTokens + anchorCount * 380;
}

export const ENGINEERING_INDEX_DEFS: ReadonlyArray<
  readonly [label: string, luhmannId: string]
> = [
  ["Infrastructure", "2"],
  ["Rate Limiter", "2c1"],
  ["Auth Architecture", "4"],
  ["Passkey Epic", "4a"],
  ["Backend API", "4a2"],
  ["Frontend Modal", "4a3"],
  ["Networking", "9"],
  ["Release v2.4", "S-24"],
];

export const CLASSIC_INDEX_DEFS = INDEX_DEFS;

interface SeedNodeInput {
  uuid: string;
  luhmannId: string | null;
  kind: NodeKind;
  title: string;
  body: string;
  summary?: string;
  status: ZettelNode["status"];
  worktreeBranch?: string;
  externalDriftCommits?: number;
  codeAnchors?: CodeAnchor[];
  createdAt?: string;
}

function makeNode(input: SeedNodeInput): ZettelNode {
  const anchors = input.codeAnchors ?? [];
  const createdAt = input.createdAt ?? "2026-12-18T14:00:00Z";
  return {
    uuid: input.uuid,
    luhmannId: input.luhmannId,
    sortKey: buildSortKey(input.luhmannId),
    kind: input.kind,
    title: input.title,
    body: input.body,
    summary: input.summary,
    status: input.status,
    tokenCount: estimateTokens(`${input.title}\n${input.body}`, anchors.length),
    worktreeBranch: input.worktreeBranch,
    externalDriftCommits: input.externalDriftCommits,
    codeAnchors: anchors,
    createdAt,
    updatedAt: createdAt,
  };
}

export function createEngineeringSeed(): WorkspaceSnapshot {
  const nodeList: ZettelNode[] = [
    makeNode({
      uuid: "n-2",
      luhmannId: "2",
      kind: "domain",
      title: "Infrastructure",
      body: "Shared platform primitives, Redis caching, rate limiting, and deployment topology. Cross-cutting services live here so feature epics can reference them without duplicating policy.",
      summary: "Platform primitives: Redis rate limiting, observability, edge config.",
      status: "idle",
      createdAt: "2026-12-10T09:00:00Z",
    }),
    makeNode({
      uuid: "n-2c1",
      luhmannId: "2c1",
      kind: "note",
      title: "Redis Rate Limiter Middleware",
      body: "Sliding-window token bucket backed by Redis `EVALSHA` Lua script. Key format: `rl:{route}:{ip_or_user}`. Default burst is 20 req / 60s; auth endpoints must pass `{ strict: true, keyPrefix: 'auth' }` so credential stuffing is throttled before DB lookup.",
      summary: "Sliding-window Redis Lua rate limiter; pass `{ strict: true, keyPrefix: 'auth' }` on auth routes.",
      status: "done",
      codeAnchors: [
        {
          id: "ca-2c1-1",
          repo: "core-api",
          filePath: "src/middleware/rateLimit.ts",
          symbolOrCommit: "redisRateLimiter",
        },
      ],
      createdAt: "2026-12-11T11:30:00Z",
    }),
    makeNode({
      uuid: "n-4",
      luhmannId: "4",
      kind: "domain",
      title: "Authentication Architecture",
      body: "Identity, session lifecycle, WebAuthn/Passkey enrollment, and legacy 2FA deprecation. All authentication flows must degrade gracefully on Safari and maintain audit logs.",
      summary: "Session lifecycle, Passkey migration, and legacy SMS 2FA sunset.",
      status: "idle",
      createdAt: "2026-12-12T10:00:00Z",
    }),
    makeNode({
      uuid: "n-4a",
      luhmannId: "4a",
      kind: "task",
      title: "Migrate Login to Passkeys",
      body: "Replace password + SMS 2FA default flow with FIDO2 / WebAuthn passkeys. Preserve fallback recovery codes during rollout and ship behind `ff_passkey_beta`.",
      summary: "Active epic: FIDO2/WebAuthn login migration behind `ff_passkey_beta`.",
      status: "running",
      createdAt: "2026-12-13T09:15:00Z",
    }),
    makeNode({
      uuid: "n-4a1",
      luhmannId: "4a1",
      kind: "task",
      title: "Evaluate WebAuthn libraries & schema",
      body: "Benchmarked `@simplewebauthn/server` v11 vs raw CBOR verification. Selected `@simplewebauthn/server` for attestation parsing and added `webauthn_credentials` table (`credential_id`, `public_key`, `counter`, `transports`). See discovery note [[4a1a]].",
      summary: "Selected `@simplewebauthn/server` v11 and finalized `webauthn_credentials` SQL schema.",
      status: "done",
      worktreeBranch: "zk/4a1-webauthn-eval",
      codeAnchors: [
        {
          id: "ca-4a1-1",
          repo: "core-api",
          filePath: "db/migrations/20261215_webauthn_credentials.sql",
          symbolOrCommit: "webauthn_credentials",
        },
      ],
      createdAt: "2026-12-14T10:00:00Z",
    }),
    makeNode({
      uuid: "n-4a1a",
      luhmannId: "4a1a",
      kind: "note",
      title: "Safari RP Origin quirk on localhost",
      body: "WebKit rejects `rpID: '127.0.0.1'` during `navigator.credentials.create()` and requires an explicit domain (`localhost`) with matching `origin` port. Always derive `expectedOrigin` from `APP_ORIGIN` env rather than `req.hostname`.",
      summary: "Safari requires `rpID: 'localhost'` (never `127.0.0.1`) and exact origin port match.",
      status: "done",
      codeAnchors: [
        {
          id: "ca-4a1a-1",
          repo: "core-api",
          filePath: "src/config/webauthn.ts",
          symbolOrCommit: "resolveExpectedOrigin",
        },
      ],
      createdAt: "2026-12-15T16:40:00Z",
    }),
    makeNode({
      uuid: "n-4a2",
      luhmannId: "4a2",
      kind: "task",
      title: "Backend /register-options & /verify endpoints",
      body: "Implement `POST /api/auth/passkeys/register-options` and `POST /api/auth/passkeys/verify` with single-use Redis challenges (TTL 300s). Protect both endpoints with [[2c1]] strict auth rate limiting and respect [[4a1a]] origin resolution.",
      summary: "WebAuthn registration challenge & verification endpoints with Redis TTL and rate limiting.",
      status: "queued",
      worktreeBranch: "zk/4a2-passkey-api",
      externalDriftCommits: 2,
      codeAnchors: [
        {
          id: "ca-4a2-1",
          repo: "core-api",
          filePath: "src/api/auth.ts",
          symbolOrCommit: "registerPasskeyRoutes",
        },
        {
          id: "ca-4a2-2",
          repo: "core-api",
          filePath: "src/services/challengeStore.ts",
          symbolOrCommit: "consumeChallenge",
        },
      ],
      createdAt: "2026-12-16T09:00:00Z",
    }),
    makeNode({
      uuid: "n-4a3",
      luhmannId: "4a3",
      kind: "task",
      title: "Frontend enrollment modal",
      body: "Build the passkey enrollment modal triggered post-login for beta users. Must handle WebAuthn `NotAllowedError` gracefully and offer device-name labeling. Blocked until [[4a2]] contract is finalized; requires human sign-off before merging UI copy.",
      summary: "Post-login passkey enrollment modal; blocked by 4a2 with human approval gate.",
      status: "approval_gate",
      codeAnchors: [
        {
          id: "ca-4a3-1",
          repo: "web-client",
          filePath: "src/components/PasskeyEnrollModal.tsx",
          symbolOrCommit: "PasskeyEnrollModal",
        },
      ],
      createdAt: "2026-12-16T11:20:00Z",
    }),
    makeNode({
      uuid: "n-draft-1",
      luhmannId: null,
      kind: "task",
      title: "Add conditional UI autofill detection (`isConditionalMediationAvailable`)",
      body: "Feature-detect `PublicKeyCredential.isConditionalMediationAvailable()` before rendering the inline passkey prompt so older browsers fall back cleanly to the standard modal button.",
      status: "draft",
      createdAt: "2026-12-18T15:01:00Z",
    }),
    makeNode({
      uuid: "n-draft-2",
      luhmannId: null,
      kind: "task",
      title: "Implement fallback recovery code confirmation step",
      body: "After successful WebAuthn attestation, prompt the user to confirm or download single-use recovery codes before dismissing the enrollment dialog.",
      status: "draft",
      createdAt: "2026-12-18T15:02:00Z",
    }),
    makeNode({
      uuid: "n-4b",
      luhmannId: "4b",
      kind: "task",
      title: "Deprecate legacy SMS 2FA",
      body: "Sunset Twilio SMS OTP delivery for accounts that have at least two registered passkeys. Keep admin override flag for enterprise tenants during Q1.",
      summary: "Sunset SMS OTP once users enroll 2+ passkeys.",
      status: "idle",
      createdAt: "2026-12-17T08:30:00Z",
    }),
    makeNode({
      uuid: "n-9",
      luhmannId: "9",
      kind: "domain",
      title: "Networking",
      body: "Edge routing, TLS termination, CORS policies, and cross-subdomain cookie attributes.",
      summary: "Edge routing, TLS, CORS, and cookie policy.",
      status: "idle",
      createdAt: "2026-12-10T14:00:00Z",
    }),
    makeNode({
      uuid: "n-9b2",
      luhmannId: "9b2",
      kind: "task",
      title: "Fix Safari SameSite cookie header",
      body: "Safari 18 drops `SameSite=Lax` session cookies on top-level POST redirects from SSO providers unless `Partitioned` or an intermediate GET handoff is used. Audit `Set-Cookie` builder and add WebKit Playwright regression test.",
      summary: "Fix Safari 18 `SameSite=Lax` cookie drop on SSO POST redirects.",
      status: "idle",
      worktreeBranch: "zk/9b2-safari-cookie",
      codeAnchors: [
        {
          id: "ca-9b2-1",
          repo: "core-api",
          filePath: "src/http/cookies.ts",
          symbolOrCommit: "serializeSessionCookie",
        },
      ],
      createdAt: "2026-12-17T13:15:00Z",
    }),
    makeNode({
      uuid: "n-s24",
      luhmannId: "S-24",
      kind: "structure",
      title: "Release v2.4: Passkey Beta",
      body: "Release train transcluding all passkey beta deliverables and blocking Safari cookie fixes. Nodes retain their permanent birth IDs across domains.",
      summary: "Structure note for Release v2.4 (Passkey Beta).",
      status: "running",
      createdAt: "2026-12-18T09:00:00Z",
    }),
  ];

  const nodes: Record<string, ZettelNode> = {};
  for (const n of nodeList) {
    nodes[n.uuid] = n;
  }

  const edges: GraphEdge[] = [
    // Parent hierarchy
    { id: "e-p-2c1", sourceUuid: "n-2", targetUuid: "n-2c1", relation: "parent", position: 0 },
    { id: "e-p-4a", sourceUuid: "n-4", targetUuid: "n-4a", relation: "parent", position: 0 },
    { id: "e-p-4a1", sourceUuid: "n-4a", targetUuid: "n-4a1", relation: "parent", position: 0 },
    { id: "e-p-4a1a", sourceUuid: "n-4a1", targetUuid: "n-4a1a", relation: "parent", position: 0 },
    { id: "e-p-4a2", sourceUuid: "n-4a", targetUuid: "n-4a2", relation: "parent", position: 1 },
    { id: "e-p-4a3", sourceUuid: "n-4a", targetUuid: "n-4a3", relation: "parent", position: 2 },
    { id: "e-p-draft1", sourceUuid: "n-4a3", targetUuid: "n-draft-1", relation: "parent", position: 0 },
    { id: "e-p-draft2", sourceUuid: "n-4a3", targetUuid: "n-draft-2", relation: "parent", position: 1 },
    { id: "e-p-4b", sourceUuid: "n-4", targetUuid: "n-4b", relation: "parent", position: 1 },
    { id: "e-p-9b2", sourceUuid: "n-9", targetUuid: "n-9b2", relation: "parent", position: 0 },

    // Dependencies (blocks: source blocks target)
    { id: "e-blk-4a2-4a3", sourceUuid: "n-4a2", targetUuid: "n-4a3", relation: "blocks" },

    // Explicit context references
    { id: "e-ref-4a2-2c1", sourceUuid: "n-4a2", targetUuid: "n-2c1", relation: "context_ref" },
    { id: "e-ref-4a2-4a1a", sourceUuid: "n-4a2", targetUuid: "n-4a1a", relation: "context_ref" },

    // Structure Note transclusions (S-24 -> 4a1, 4a2, 9b2)
    { id: "e-tr-s24-4a1", sourceUuid: "n-s24", targetUuid: "n-4a1", relation: "transcludes", position: 0 },
    { id: "e-tr-s24-4a2", sourceUuid: "n-s24", targetUuid: "n-4a2", relation: "transcludes", position: 1 },
    { id: "e-tr-s24-9b2", sourceUuid: "n-s24", targetUuid: "n-9b2", relation: "transcludes", position: 2 },
  ];

  const runs: Record<string, AgentRun> = {
    "run-4a1-01": {
      runId: "run-4a1-01",
      nodeUuid: "n-4a1",
      status: "completed",
      compiledContextUuids: ["n-4", "n-4a", "n-4a1"],
      trace: [
        {
          id: "tr-4a1-1",
          timestamp: "14:12:04",
          type: "thought",
          label: "Compare WebAuthn server libraries",
          detail:
            "Evaluating @simplewebauthn/server v11 vs fido2-lib for attestation format coverage (packed, apple, tpm) and TypeScript ergonomics.",
        },
        {
          id: "tr-4a1-2",
          timestamp: "14:12:19",
          type: "tool_call",
          label: "run_test: pnpm test webauthn-spike",
          detail:
            "Executed 14 verification vectors across Chromium and WebKit. Chromium passed 14/14; WebKit failed 2/14 on 127.0.0.1 origin check.",
        },
        {
          id: "tr-4a1-3",
          timestamp: "14:12:41",
          type: "diff",
          label: "db/migrations/20261215_webauthn_credentials.sql",
          detail:
            "+ CREATE TABLE webauthn_credentials (\n+   credential_id BYTEA PRIMARY KEY,\n+   user_id UUID NOT NULL REFERENCES users(id),\n+   public_key BYTEA NOT NULL,\n+   counter BIGINT NOT NULL DEFAULT 0,\n+   transports TEXT[] NOT NULL DEFAULT '{}'\n+ );",
        },
        {
          id: "tr-4a1-4",
          timestamp: "14:13:02",
          type: "test_result",
          label: "WebKit localhost origin discovery",
          detail:
            "Safari rejects rpID='127.0.0.1' in navigator.credentials.create(). Switching dev config to rpID='localhost' with exact APP_ORIGIN port makes 14/14 vectors pass.",
          promotable: true,
          promotedNodeUuid: "n-4a1a",
        },
      ],
    },
  };

  return {
    workspaceId: "engineering",
    nodes,
    edges,
    runs,
    updatedAt: "2026-12-18T16:00:00Z",
  };
}

export function createClassicSeed(
  rawNotes?: Record<string, Note>,
): WorkspaceSnapshot {
  const source = rawNotes ?? createSeedNotes();
  const nodes: Record<string, ZettelNode> = {};
  const addrToUuid = new Map<string, string>();
  const now = "2026-12-01T00:00:00Z";

  for (const addr of Object.keys(source)) {
    const uuid = `classic-${addr}`;
    addrToUuid.set(addr, uuid);
  }

  const edges: GraphEdge[] = [];
  let edgeSeq = 0;

  for (const [addr, note] of Object.entries(source)) {
    const uuid = addrToUuid.get(addr)!;
    const firstSentenceEnd = note.text.search(/[.!?:—]\s/);
    const title =
      firstSentenceEnd > 0 && firstSentenceEnd < 72
        ? note.text.slice(0, firstSentenceEnd)
        : note.text.slice(0, 64);

    nodes[uuid] = {
      uuid,
      luhmannId: addr,
      sortKey: buildSortKey(addr),
      kind: "note",
      title,
      body: note.text,
      status: "idle",
      tokenCount: estimateTokens(note.text),
      codeAnchors: [],
      createdAt: now,
      updatedAt: now,
    };

    const pAddr = parentAddr(addr);
    if (pAddr && addrToUuid.has(pAddr)) {
      edges.push({
        id: `ce-p-${edgeSeq++}`,
        sourceUuid: addrToUuid.get(pAddr)!,
        targetUuid: uuid,
        relation: "parent",
      });
    }

    for (const refAddr of references(note.text)) {
      const targetUuid = addrToUuid.get(refAddr);
      if (targetUuid && targetUuid !== uuid) {
        edges.push({
          id: `ce-r-${edgeSeq++}`,
          sourceUuid: uuid,
          targetUuid,
          relation: "context_ref",
        });
      }
    }
  }

  return {
    workspaceId: "classic",
    nodes,
    edges,
    runs: {},
    updatedAt: now,
  };
}

export function createWorkspaceSeed(workspaceId: WorkspaceId): WorkspaceSnapshot {
  return workspaceId === "classic"
    ? createClassicSeed()
    : createEngineeringSeed();
}
