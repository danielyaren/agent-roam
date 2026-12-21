declare module "node:os" {
  export function homedir(): string;
  export function tmpdir(): string;
  const os: { homedir: typeof homedir; tmpdir: typeof tmpdir };
  export default os;
}

declare module "node:path" {
  export function join(...paths: string[]): string;
  export function resolve(...paths: string[]): string;
  export function dirname(p: string): string;
  export function basename(p: string, suffix?: string): string;
  const path: {
    join: typeof join;
    resolve: typeof resolve;
    dirname: typeof dirname;
    basename: typeof basename;
  };
  export default path;
}

declare module "node:fs/promises" {
  export interface Stats {
    isDirectory(): boolean;
    isFile(): boolean;
  }
  export function stat(path: string): Promise<Stats>;
  export function readFile(path: string, encoding: "utf8"): Promise<string>;
  export function writeFile(
    path: string,
    data: string,
    encoding: "utf8",
  ): Promise<void>;
  export function mkdir(
    path: string,
    options?: { recursive?: boolean },
  ): Promise<string | undefined>;
  export function rename(oldPath: string, newPath: string): Promise<void>;
  export function rm(
    path: string,
    options?: { recursive?: boolean; force?: boolean },
  ): Promise<void>;
  export function mkdtemp(prefix: string): Promise<string>;
  const fs: {
    stat: typeof stat;
    readFile: typeof readFile;
    writeFile: typeof writeFile;
    mkdir: typeof mkdir;
    rename: typeof rename;
    rm: typeof rm;
    mkdtemp: typeof mkdtemp;
  };
  export default fs;
}

declare module "node:child_process" {
  export interface ReadableStreamLike {
    setEncoding(encoding: "utf8"): void;
    on(event: "data", listener: (chunk: string) => void): this;
  }
  export interface WritableStreamLike {
    write(chunk: string): boolean;
    end(): void;
  }
  export interface ChildProcess {
    stdout: ReadableStreamLike;
    stderr: ReadableStreamLike;
    stdin: WritableStreamLike;
    kill(signal?: string): boolean;
    on(event: "error", listener: (err: Error) => void): this;
    on(event: "close", listener: (code: number | null) => void): this;
  }
  export function execFile(
    file: string,
    args: readonly string[],
    options: { timeout?: number },
    callback: (error: Error | null, stdout: string, stderr: string) => void,
  ): ChildProcess;
  export function spawn(
    command: string,
    args: readonly string[],
    options?: {
      cwd?: string;
      env?: Record<string, string | undefined>;
      stdio?: [string, string, string];
    },
  ): ChildProcess;
}

declare module "node:util" {
  export function promisify(
    fn: typeof import("node:child_process").execFile,
  ): (
    file: string,
    args: readonly string[],
    options?: { timeout?: number },
  ) => Promise<{ stdout: string; stderr: string }>;
}

declare module "node:http" {
  export interface IncomingMessage extends AsyncIterable<string | Uint8Array> {
    url?: string;
    method?: string;
    on(event: "close", listener: () => void): this;
  }
  export interface ServerResponse {
    statusCode: number;
    writableEnded: boolean;
    setHeader(name: string, value: string): void;
    write(chunk: string): boolean;
    end(chunk?: string): void;
  }
}

declare const process: {
  cwd(): string;
  pid: number;
  env: Record<string, string | undefined>;
};

declare const Buffer: {
  from(input: string): Uint8Array;
  concat(list: readonly Uint8Array[]): { toString(encoding: "utf8"): string };
};
