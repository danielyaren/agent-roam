import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { RepoInspectResult } from "./types.ts";

const execFileAsync = promisify(execFile);

export function expandLocalPath(rawPath: string): string {
  const trimmed = rawPath.trim();
  if (!trimmed) return "";
  if (trimmed === "~") return os.homedir();
  if (trimmed.startsWith("~/")) {
    return path.join(os.homedir(), trimmed.slice(2));
  }
  return path.resolve(trimmed);
}

export function deriveRepoName(
  remoteUrl: string | undefined,
  rootPath: string,
): string {
  if (remoteUrl) {
    const cleaned = remoteUrl.trim().replace(/\.git$/i, "");
    // git@github.com:org/repo or https://github.com/org/repo
    const sshMatch = cleaned.match(/:([^/]+\/[^/]+)$/);
    if (sshMatch?.[1]) return sshMatch[1];
    const urlMatch = cleaned.match(/\/([^/]+\/[^/]+)$/);
    if (urlMatch?.[1]) return urlMatch[1];
  }
  return path.basename(rootPath) || "local-repo";
}

async function runGit(cwd: string, args: string[]): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync("git", ["-C", cwd, ...args], {
      timeout: 5000,
    });
    const out = stdout.trim();
    return out.length > 0 ? out : null;
  } catch {
    return null;
  }
}

async function findGitRootFromFs(
  startDir: string,
): Promise<{ rootPath: string; gitDir: string } | null> {
  let current = startDir;
  while (true) {
    const dotGit = path.join(current, ".git");
    try {
      const stat = await fs.stat(dotGit);
      if (stat.isDirectory()) {
        return { rootPath: current, gitDir: dotGit };
      }
      if (stat.isFile()) {
        const content = await fs.readFile(dotGit, "utf8");
        const match = content.match(/^gitdir:\s*(.+)$/m);
        if (match?.[1]) {
          const gitDir = path.resolve(current, match[1].trim());
          return { rootPath: current, gitDir };
        }
      }
    } catch {
      // keep walking up
    }
    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

async function readGitMetaFromFs(
  gitDir: string,
): Promise<{ branch: string; remoteUrl?: string }> {
  let branch = "main";
  try {
    const head = (await fs.readFile(path.join(gitDir, "HEAD"), "utf8")).trim();
    const refMatch = head.match(/^ref:\s*refs\/heads\/(.+)$/);
    if (refMatch?.[1]) {
      branch = refMatch[1].trim();
    }
  } catch {
    // ignore
  }

  let remoteUrl: string | undefined;
  try {
    const config = await fs.readFile(path.join(gitDir, "config"), "utf8");
    const originSection = config.match(
      /\[remote\s+"origin"\]([\s\S]*?)(?:\n\[|$)/,
    );
    const urlMatch = originSection?.[1]?.match(/^\s*url\s*=\s*(.+)$/m);
    if (urlMatch?.[1]) {
      remoteUrl = urlMatch[1].trim();
    }
  } catch {
    // ignore
  }

  return { branch, remoteUrl };
}

export async function inspectLocalRepo(
  rawPath: string,
): Promise<RepoInspectResult> {
  const resolved = expandLocalPath(rawPath);
  if (!resolved) {
    return {
      ok: false,
      isGitRepo: false,
      rootPath: "",
      name: "",
      defaultBranch: "main",
      error: "Please enter a local directory path.",
    };
  }

  try {
    const stat = await fs.stat(resolved);
    if (!stat.isDirectory()) {
      return {
        ok: false,
        isGitRepo: false,
        rootPath: resolved,
        name: "",
        defaultBranch: "main",
        error: "Path exists but is not a directory.",
      };
    }
  } catch {
    return {
      ok: false,
      isGitRepo: false,
      rootPath: resolved,
      name: "",
      defaultBranch: "main",
      error: `Directory not found: ${resolved}`,
    };
  }

  // Try git CLI first, falling back to direct .git metadata inspection
  const gitTopLevel = await runGit(resolved, ["rev-parse", "--show-toplevel"]);
  if (gitTopLevel) {
    const branch =
      (await runGit(gitTopLevel, ["rev-parse", "--abbrev-ref", "HEAD"])) ??
      "main";
    const remoteUrl =
      (await runGit(gitTopLevel, ["remote", "get-url", "origin"])) ?? undefined;
    const name = deriveRepoName(remoteUrl, gitTopLevel);

    return {
      ok: true,
      isGitRepo: true,
      rootPath: gitTopLevel,
      name,
      defaultBranch: branch === "HEAD" ? "main" : branch,
      remoteUrl,
    };
  }

  const fsGit = await findGitRootFromFs(resolved);
  if (!fsGit) {
    return {
      ok: false,
      isGitRepo: false,
      rootPath: resolved,
      name: path.basename(resolved),
      defaultBranch: "main",
      error: "Directory is not inside a Git repository.",
    };
  }

  const meta = await readGitMetaFromFs(fsGit.gitDir);
  const name = deriveRepoName(meta.remoteUrl, fsGit.rootPath);

  return {
    ok: true,
    isGitRepo: true,
    rootPath: fsGit.rootPath,
    name,
    defaultBranch: meta.branch,
    remoteUrl: meta.remoteUrl,
  };
}
