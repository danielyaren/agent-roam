import type { GraphId, RoamBlock, RoamGraphMeta, RoamPage } from "./types.ts";

export const ROAM_GRAPHS: readonly RoamGraphMeta[] = [
  {
    id: "core-api",
    name: "core-api",
    color: "#d96b59",
    description: "Auth endpoints, session cookies, and DB schema",
    linkedRepos: [
      {
        id: "repo-core-api",
        name: "acme/core-api",
        defaultBranch: "main",
        localPath: "~/Repos/core-api",
        access: "read-write",
      },
      {
        id: "repo-auth-sdk",
        name: "acme/auth-sdk",
        defaultBranch: "main",
        localPath: "~/Repos/auth-sdk",
        access: "read-write",
      },
    ],
  },
  {
    id: "web-client",
    name: "web-client",
    color: "#5e9a6e",
    description: "Passkey UI modal, WebAuthn browser quirks, and UX",
    linkedRepos: [
      {
        id: "repo-web-client",
        name: "acme/web-client",
        defaultBranch: "main",
        localPath: "~/Repos/web-client",
        access: "read-write",
      },
      {
        id: "repo-design-sys",
        name: "acme/design-system",
        defaultBranch: "main",
        localPath: "~/Repos/design-system",
        access: "read-only",
      },
    ],
  },
  {
    id: "infra-runbooks",
    name: "infra-runbooks",
    color: "#d49b38",
    description: "Redis rate limiting, Edge TLS, and incident runbooks",
    linkedRepos: [
      {
        id: "repo-tf-edge",
        name: "acme/terraform-edge",
        defaultBranch: "main",
        localPath: "~/Repos/terraform-edge",
        access: "read-write",
      },
      {
        id: "repo-core-ro",
        name: "acme/core-api",
        defaultBranch: "main",
        localPath: "~/Repos/core-api",
        access: "read-only",
      },
    ],
  },
];

export interface RoamSeedData {
  pages: Record<string, RoamPage>;
  blocks: Record<string, RoamBlock>;
}

export function createRoamSeed(): RoamSeedData {
  const pagesList: RoamPage[] = [
    {
      id: "p-daily-dec19",
      graphId: "core-api",
      title: "Dec 19, 2026",
      isDaily: true,
      dateLabel: "Today",
    },
    {
      id: "p-passkey-migration",
      graphId: "core-api",
      title: "Passkey Migration",
    },
    {
      id: "p-register-api",
      graphId: "core-api",
      title: "/register-options API",
    },
    {
      id: "p-safari-origin",
      graphId: "core-api",
      title: "Safari RP Origin Quirk",
    },
    {
      id: "p-enroll-modal",
      graphId: "web-client",
      title: "Passkey Enrollment Modal",
    },
    {
      id: "p-conditional-ui",
      graphId: "web-client",
      title: "WebAuthn Conditional UI",
    },
    {
      id: "p-redis-rl",
      graphId: "infra-runbooks",
      title: "Redis Rate Limiter",
    },
    {
      id: "p-edge-cookies",
      graphId: "infra-runbooks",
      title: "Edge Cookie Policy",
    },
  ];

  const blocksList: RoamBlock[] = [
    // Daily Note — Dec 19, 2026
    {
      uid: "b-day-1",
      pageId: "p-daily-dec19",
      graphId: "core-api",
      parentUid: null,
      order: 0,
      text: "Sprint focus: ship [[Passkey Migration]] beta across `core-api` and `web-client` #sprint-24",
    },
    {
      uid: "b-day-2",
      pageId: "p-daily-dec19",
      graphId: "core-api",
      parentUid: "b-day-1",
      order: 0,
      isTask: true,
      done: false,
      text: "Implement atomic challenge verification in [[/register-options API]] respecting [[Redis Rate Limiter]] and [[Safari RP Origin Quirk]] #agent-task",
    },
    {
      uid: "b-day-3",
      pageId: "p-daily-dec19",
      graphId: "core-api",
      parentUid: "b-day-1",
      order: 1,
      isTask: true,
      done: false,
      text: "Audit [[Passkey Enrollment Modal]] fallback UX and verify ((b-modal-2)) against [[WebAuthn Conditional UI]] #agent-task",
    },
    {
      uid: "b-day-4",
      pageId: "p-daily-dec19",
      graphId: "core-api",
      parentUid: null,
      order: 1,
      isTask: true,
      done: false,
      text: "Investigate Safari 18 SSO cookie drop documented in [[Edge Cookie Policy]] #agent-task #safari",
    },

    // Page: Passkey Migration (core-api)
    {
      uid: "b-pm-1",
      pageId: "p-passkey-migration",
      graphId: "core-api",
      parentUid: null,
      order: 0,
      text: "Goal: replace password + SMS OTP with FIDO2 passkeys behind `ff_passkey_beta` #rfc",
    },
    {
      uid: "b-pm-2",
      pageId: "p-passkey-migration",
      graphId: "core-api",
      parentUid: "b-pm-1",
      order: 0,
      text: "Backend contract lives in [[/register-options API]]",
    },
    {
      uid: "b-pm-3",
      pageId: "p-passkey-migration",
      graphId: "core-api",
      parentUid: "b-pm-1",
      order: 1,
      text: "Frontend flow lives in [[Passkey Enrollment Modal]] (cross-graph: `web-client`)",
    },

    // Page: /register-options API (core-api)
    {
      uid: "b-api-1",
      pageId: "p-register-api",
      graphId: "core-api",
      parentUid: null,
      order: 0,
      text: "Endpoints: `POST /api/auth/passkeys/register-options` and `POST /api/auth/passkeys/verify`",
    },
    {
      uid: "b-api-2",
      pageId: "p-register-api",
      graphId: "core-api",
      parentUid: "b-api-1",
      order: 0,
      text: "Must apply ((b-rl-2)) from [[Redis Rate Limiter]] before DB lookup #security",
    },
    {
      uid: "b-api-3",
      pageId: "p-register-api",
      graphId: "core-api",
      parentUid: "b-api-1",
      order: 1,
      isTask: true,
      done: false,
      text: "Switch Redis challenge consume from `GET + DEL` to atomic `GETDEL` to close double-submit race #agent-task",
    },
    {
      uid: "b-api-4",
      pageId: "p-register-api",
      graphId: "core-api",
      parentUid: "b-api-1",
      order: 2,
      text: "See [[Safari RP Origin Quirk]] for `expectedOrigin` derivation",
    },

    // Page: Safari RP Origin Quirk (core-api)
    {
      uid: "b-saf-1",
      pageId: "p-safari-origin",
      graphId: "core-api",
      parentUid: null,
      order: 0,
      text: "WebKit rejects `rpID: '127.0.0.1'` during `navigator.credentials.create()` #gotcha #safari",
    },
    {
      uid: "b-saf-2",
      pageId: "p-safari-origin",
      graphId: "core-api",
      parentUid: "b-saf-1",
      order: 0,
      text: "Always derive `expectedOrigin` from `APP_ORIGIN` env and require `localhost` in dev. Also affects [[Edge Cookie Policy]].",
    },

    // Page: Passkey Enrollment Modal (web-client)
    {
      uid: "b-modal-1",
      pageId: "p-enroll-modal",
      graphId: "web-client",
      parentUid: null,
      order: 0,
      text: "Triggered post-login for beta users; calls [[/register-options API]] on mount",
    },
    {
      uid: "b-modal-2",
      pageId: "p-enroll-modal",
      graphId: "web-client",
      parentUid: "b-modal-1",
      order: 0,
      text: "Handle `NotAllowedError` gracefully with a single-click retry + recovery code confirmation #ux",
    },
    {
      uid: "b-modal-3",
      pageId: "p-enroll-modal",
      graphId: "web-client",
      parentUid: "b-modal-1",
      order: 1,
      isTask: true,
      done: false,
      text: "Wire [[WebAuthn Conditional UI]] autofill detection before showing modal banner #agent-task",
    },

    // Page: WebAuthn Conditional UI (web-client)
    {
      uid: "b-cond-1",
      pageId: "p-conditional-ui",
      graphId: "web-client",
      parentUid: null,
      order: 0,
      text: "Check `PublicKeyCredential.isConditionalMediationAvailable()` before rendering inline passkey prompt #browser-compat",
    },
    {
      uid: "b-cond-2",
      pageId: "p-conditional-ui",
      graphId: "web-client",
      parentUid: "b-cond-1",
      order: 0,
      text: "Falls back to [[Passkey Enrollment Modal]] on older Safari/Firefox builds",
    },

    // Page: Redis Rate Limiter (infra-runbooks)
    {
      uid: "b-rl-1",
      pageId: "p-redis-rl",
      graphId: "infra-runbooks",
      parentUid: null,
      order: 0,
      text: "Sliding-window Lua script (`EVALSHA`) shared across all edge & auth services #infra",
    },
    {
      uid: "b-rl-2",
      pageId: "p-redis-rl",
      graphId: "infra-runbooks",
      parentUid: "b-rl-1",
      order: 0,
      text: "Auth routes must pass `{ strict: true, keyPrefix: 'auth', limit: 10 }` to throttle credential stuffing",
    },

    // Page: Edge Cookie Policy (infra-runbooks)
    {
      uid: "b-edge-1",
      pageId: "p-edge-cookies",
      graphId: "infra-runbooks",
      parentUid: null,
      order: 0,
      text: "Safari 18 drops `SameSite=Lax` cookies on cross-site POST SSO callbacks #safari #runbook",
    },
    {
      uid: "b-edge-2",
      pageId: "p-edge-cookies",
      graphId: "infra-runbooks",
      parentUid: "b-edge-1",
      order: 0,
      isTask: true,
      done: false,
      text: "Return `303 See Other` to same-site `/auth/session-handoff` GET route and verify with [[Safari RP Origin Quirk]] #agent-task",
    },
  ];

  const pages: Record<string, RoamPage> = {};
  for (const p of pagesList) pages[p.id] = p;

  const blocks: Record<string, RoamBlock> = {};
  for (const b of blocksList) blocks[b.uid] = b;

  return { pages, blocks };
}
