import type { AgentRun, NodeKind, TraceEvent, ZettelNode } from "./types.ts";

export interface StartRunParams {
  node: ZettelNode;
  compiledContextUuids: string[];
  onEvent: (event: TraceEvent) => void;
  onStatus: (status: AgentRun["status"]) => void;
}

export interface AgentRunHandle {
  runId: string;
  steer: (instruction: string) => void;
  pause: () => void;
  resume: () => void;
  cancel: () => void;
}

export interface DraftProposal {
  title: string;
  body: string;
  kind: NodeKind;
}

export interface AgentRuntimeAdapter {
  startRun(params: StartRunParams): AgentRunHandle;
  draftSubtasks(node: ZettelNode): Promise<DraftProposal[]>;
}

function nowTimeLabel(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

let eventSeq = 1;
function nextEventId(prefix: string): string {
  return `${prefix}-${Date.now()}-${eventSeq++}`;
}

interface ScriptStep {
  type: TraceEvent["type"];
  label: string;
  detail: string;
  promotable?: boolean;
}

function buildStepsForNode(node: ZettelNode): ScriptStep[] {
  const id = node.luhmannId ?? "draft";
  const anchor = node.codeAnchors[0]?.filePath ?? "src/index.ts";

  if (id === "4a2") {
    return [
      {
        type: "thought",
        label: "Inspecting compiled context & WebAuthn schema",
        detail: `Loaded ancestry spine + [[2c1]] rate limiter and [[4a1a]] Safari origin rules. Preparing handler skeleton in ${anchor}.`,
      },
      {
        type: "tool_call",
        label: `read_file: ${anchor}`,
        detail: `Located Express router mount in ${anchor}. Checking existing session middleware and Redis client injection.`,
      },
      {
        type: "diff",
        label: `${anchor} (+48 / -4)`,
        detail: `+ router.post('/passkeys/register-options', redisRateLimiter({ strict: true, keyPrefix: 'auth' }), async (req, res) => {\n+   const options = await generateRegistrationOptions({ rpID: resolveRpId(), userName: req.user.email });\n+   await challengeStore.put(req.user.id, options.challenge, { ttlSec: 300 });\n+   return res.json(options);\n+ });`,
      },
      {
        type: "test_result",
        label: "pnpm test auth/passkeys.spec.ts (6/6 passed)",
        detail:
          "Discovered that Redis challenge consumption must use GETDEL (atomic) instead of GET + DEL; otherwise concurrent double-click verification requests can race on replay check.",
        promotable: true,
      },
    ];
  }

  if (id === "9b2") {
    return [
      {
        type: "thought",
        label: "Reproducing Safari 18 SameSite=Lax POST redirect drop",
        detail: `Analyzing Set-Cookie header serialization in ${anchor} across cross-site SAML/OIDC POST callbacks.`,
      },
      {
        type: "tool_call",
        label: "run_test: playwright --project=webkit cookies.spec.ts",
        detail:
          "Confirmed WebKit drops session cookie on 302 after cross-site POST when SameSite=Lax without intermediate GET bounce.",
      },
      {
        type: "diff",
        label: `${anchor} (+19 / -3)`,
        detail: `+ if (isCrossSitePostCallback(req)) {\n+   return res.redirect(303, '/auth/session-handoff?nonce=' + nonce);\n+ }`,
      },
      {
        type: "test_result",
        label: "WebKit cookie regression suite (4/4 passed)",
        detail:
          "Safari 18 preserves SameSite=Lax cookies reliably when SSO POST callbacks return 303 to a same-site GET handoff route before reading session state.",
        promotable: true,
      },
    ];
  }

  return [
    {
      type: "thought",
      label: `Planning execution for ${id}: ${node.title}`,
      detail: `Reviewing ${node.codeAnchors.length} code anchor(s) and compiled ancestry context.`,
    },
    {
      type: "tool_call",
      label: `inspect_workspace: ${anchor}`,
      detail: `Scanned ${anchor} and related test suites for impacted call sites.`,
    },
    {
      type: "diff",
      label: `${anchor} (+24 / -6)`,
      detail: `+ // Applied implementation for ${id}\n+ export function execute${id.replace(/[^A-Za-z0-9]/g, "")}() {\n+   return { ok: true };\n+ }`,
    },
    {
      type: "test_result",
      label: "Verification suite passed",
      detail: `Edge case discovered while verifying ${node.title}: ensure idempotency key is validated before mutating state.`,
      promotable: true,
    },
  ];
}

export class MockAgentRuntimeAdapter implements AgentRuntimeAdapter {
  private readonly stepDelayMs: number;

  constructor(stepDelayMs = 1100) {
    this.stepDelayMs = stepDelayMs;
  }

  startRun(params: StartRunParams): AgentRunHandle {
    const runId = `run-${params.node.uuid}-${Date.now()}-${eventSeq++}`;
    const steps = buildStepsForNode(params.node);
    let stepIndex = 0;
    let cancelled = false;
    let paused = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const pendingSteers: string[] = [];

    const scheduleNext = (delay = this.stepDelayMs) => {
      if (cancelled || paused) return;
      timer = setTimeout(() => {
        timer = null;
        if (cancelled || paused) return;

        // If human steered, acknowledge and incorporate before continuing
        if (pendingSteers.length > 0) {
          const instruction = pendingSteers.shift()!;
          params.onEvent({
            id: nextEventId("ev"),
            timestamp: nowTimeLabel(),
            type: "thought",
            label: "Incorporating human steering instruction",
            detail: `Adjusted execution plan per steering note: "${instruction}". Updated references are now active in the compiled context.`,
          });
          scheduleNext(this.stepDelayMs);
          return;
        }

        if (stepIndex < steps.length) {
          const step = steps[stepIndex++]!;
          params.onEvent({
            id: nextEventId("ev"),
            timestamp: nowTimeLabel(),
            type: step.type,
            label: step.label,
            detail: step.detail,
            promotable: step.promotable,
          });
          if (stepIndex < steps.length) {
            scheduleNext(this.stepDelayMs);
          } else {
            params.onStatus("completed");
          }
        } else {
          params.onStatus("completed");
        }
      }, delay);
    };

    params.onStatus("running");
    // Emit first step quickly so UI feels responsive
    scheduleNext(Math.min(350, this.stepDelayMs));

    return {
      runId,
      steer(instruction: string) {
        if (cancelled) return;
        const trimmed = instruction.trim();
        if (!trimmed) return;
        pendingSteers.push(trimmed);
        params.onEvent({
          id: nextEventId("steer"),
          timestamp: nowTimeLabel(),
          type: "human_steer",
          label: "Human steer",
          detail: trimmed,
        });
        if (!paused && !timer && stepIndex < steps.length) {
          scheduleNext(250);
        }
      },
      pause() {
        if (cancelled) return;
        paused = true;
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        params.onStatus("paused");
      },
      resume() {
        if (cancelled || !paused) return;
        paused = false;
        params.onStatus("running");
        scheduleNext(300);
      },
      cancel() {
        cancelled = true;
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        params.onStatus("failed");
      },
    };
  }

  async draftSubtasks(node: ZettelNode): Promise<DraftProposal[]> {
    const id = node.luhmannId ?? "task";
    return [
      {
        kind: "task",
        title: `Write contract & edge-case tests for ${id}`,
        body: `Add unit and integration tests covering happy path, error states, and retry safety for ${node.title}.`,
      },
      {
        kind: "spike",
        title: `Audit telemetry & rollback path for ${id}`,
        body: `Verify feature flag guard, structured logging, and zero-downtime rollback behavior before rollout.`,
      },
      {
        kind: "note",
        title: `Document operational runbook notes for ${id}`,
        body: `Capture failure modes, metrics to watch, and manual recovery steps discovered during implementation.`,
      },
    ];
  }
}
