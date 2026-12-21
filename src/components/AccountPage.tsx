import { useNavigate } from "@solidjs/router";
import { createMemo } from "solid-js";
import { useSlipbox } from "../state/slipbox.tsx";

function StatCard(props: { value: number; label: string }) {
  return (
    <div class="account-stat">
      <div class="account-stat-value">
        {props.value.toLocaleString("en-US")}
      </div>
      <div class="account-stat-label">{props.label}</div>
    </div>
  );
}

function SettingRow(props: {
  label: string;
  detail: string;
  action: string;
  onAction?: () => void;
}) {
  return (
    <div class="account-setting">
      <div class="account-setting-text">
        <div class="account-setting-label">{props.label}</div>
        <div class="account-setting-detail">{props.detail}</div>
      </div>
      <button
        type="button"
        class="btn btn-ghost"
        onClick={() => props.onAction?.()}
      >
        {props.action}
      </button>
    </div>
  );
}

export function AccountPage() {
  const slipbox = useSlipbox();
  const navigate = useNavigate();
  const stats = createMemo(() => slipbox.accountStats());

  return (
    <main class="account-page">
      <button
        type="button"
        class="btn btn-ghost account-back"
        onClick={() => navigate("/")}
      >
        ← Back to outline
      </button>

      <div class="account-identity">
        <div class="account-avatar">YD</div>
        <div class="account-who">
          <div class="account-name">Daniel Yaren</div>
          <div class="account-email">yarendaniel@gmail.com</div>
        </div>
      </div>

      <div class="account-label">
        {`Workspace · ${slipbox.workspaceId() === "engineering" ? "Engineering Control Plane" : "Classic Zettelkasten"}`}
      </div>
      <div class="account-stats">
        <StatCard value={stats().totalNotes} label="nodes on file" />
        <StatCard value={stats().topLevel} label="top-level branches" />
        <StatCard value={stats().deepest} label="levels deep" />
        <StatCard value={stats().totalLinks} label="context links" />
      </div>

      <div class="account-label">Control Plane</div>
      <div class="account-settings">
        <SettingRow
          label="Active Agent Runs"
          detail={`${stats().activeRuns} running · ${stats().draftCount} provisional drafts pending review`}
          action="Open Outline"
          onAction={() => navigate("/")}
        />
        <SettingRow
          label="Reset Workspace Seed"
          detail="Restore the default seed nodes, edges, and execution traces in localStorage"
          action="Reset seed"
          onAction={() => {
            void slipbox.resetWorkspace();
            navigate("/");
          }}
        />
        <SettingRow
          label="Storage Adapter"
          detail="LocalStorageAdapter (swappable async StorageAdapter for local-first SQLite)"
          action="OK"
        />
      </div>

      <div class="account-foot">
        Local-first state persisted via StorageAdapter; simulated agents run via AgentRuntimeAdapter.
      </div>
    </main>
  );
}
