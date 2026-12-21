import type { WorkspaceId, WorkspaceSnapshot } from "./types.ts";

export interface StorageAdapter {
  load(workspaceId: WorkspaceId): Promise<WorkspaceSnapshot | null>;
  save(snapshot: WorkspaceSnapshot): Promise<void>;
  clear(workspaceId: WorkspaceId): Promise<void>;
}

const STORAGE_PREFIX = "slipbox:v2:workspace:";

export class LocalStorageAdapter implements StorageAdapter {
  private readonly prefix: string;

  constructor(prefix = STORAGE_PREFIX) {
    this.prefix = prefix;
  }

  async load(workspaceId: WorkspaceId): Promise<WorkspaceSnapshot | null> {
    try {
      if (typeof window === "undefined" || !window.localStorage) return null;
      const raw = window.localStorage.getItem(`${this.prefix}${workspaceId}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as WorkspaceSnapshot;
      if (!parsed || typeof parsed !== "object" || !parsed.nodes) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  async save(snapshot: WorkspaceSnapshot): Promise<void> {
    try {
      if (typeof window === "undefined" || !window.localStorage) return;
      window.localStorage.setItem(
        `${this.prefix}${snapshot.workspaceId}`,
        JSON.stringify(snapshot),
      );
    } catch {
      // Ignore quota or private-mode errors gracefully
    }
  }

  async clear(workspaceId: WorkspaceId): Promise<void> {
    try {
      if (typeof window === "undefined" || !window.localStorage) return;
      window.localStorage.removeItem(`${this.prefix}${workspaceId}`);
    } catch {
      // Ignore
    }
  }
}

export class MemoryStorageAdapter implements StorageAdapter {
  private readonly store = new Map<WorkspaceId, WorkspaceSnapshot>();

  async load(workspaceId: WorkspaceId): Promise<WorkspaceSnapshot | null> {
    const hit = this.store.get(workspaceId);
    return hit ? structuredClone(hit) : null;
  }

  async save(snapshot: WorkspaceSnapshot): Promise<void> {
    this.store.set(snapshot.workspaceId, structuredClone(snapshot));
  }

  async clear(workspaceId: WorkspaceId): Promise<void> {
    this.store.delete(workspaceId);
  }
}
