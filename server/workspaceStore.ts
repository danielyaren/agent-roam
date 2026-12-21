import fs from "node:fs/promises";
import path from "node:path";

export const DEFAULT_WORKSPACE_FILE = path.resolve(
  process.cwd(),
  ".agent-roam",
  "workspace.json",
);

export interface PersistedWorkspace {
  version: 1;
  savedAt: string;
  graphs: Record<string, unknown>;
  pages: Record<string, unknown>;
  blocks: Record<string, unknown>;
  enabledGraphs: string[];
  activePageId?: string;
}

export async function loadWorkspace(
  filePath = DEFAULT_WORKSPACE_FILE,
): Promise<PersistedWorkspace | null> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as PersistedWorkspace;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !parsed.graphs ||
      !parsed.pages ||
      !parsed.blocks
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function saveWorkspace(
  snapshot: Omit<PersistedWorkspace, "version" | "savedAt">,
  filePath = DEFAULT_WORKSPACE_FILE,
): Promise<PersistedWorkspace> {
  const payload: PersistedWorkspace = {
    version: 1,
    savedAt: new Date().toISOString(),
    ...snapshot,
  };

  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(payload, null, 2), "utf8");
  await fs.rename(tmpPath, filePath);
  return payload;
}
