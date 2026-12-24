import fs from "fs";
import path from "path";

import { assertServerOnly } from "./assertServerOnly.ts";

assertServerOnly("src/lib/server/projectFiles.ts");

/**
 * Normalizes a project-relative file path so downstream path joins cannot be
 * accidentally treated as absolute paths.
 */
function normalizeProjectPath(relativePath: string) {
  return relativePath.replace(/^\/+/, "");
}

/**
 * Resolves a project-relative file path against the current workspace root.
 */
function getProjectFilePath(relativePath: string) {
  return path.join(process.cwd(), normalizeProjectPath(relativePath));
}

type CachedProjectJsonEntry = {
  mtimeMs: number;
  value: unknown;
};

const projectJsonCache = new Map<string, CachedProjectJsonEntry>();

/**
 * Reads and parses a JSON file from the project tree, memoizing the parsed
 * snapshot by `(normalizedPath, mtimeMs)` so shared large assets such as
 * `public/data/dictionary.json` are parsed at most once per server process
 * while refreshing automatically when a file changes on disk.
 */
export function readProjectJsonFile<T>(relativePath: string): T | null {
  const normalizedPath = normalizeProjectPath(relativePath);
  const filePath = path.join(process.cwd(), normalizedPath);

  if (!fs.existsSync(filePath)) {
    projectJsonCache.delete(normalizedPath);
    return null;
  }

  const { mtimeMs } = fs.statSync(filePath);
  const cached = projectJsonCache.get(normalizedPath);
  if (cached && cached.mtimeMs === mtimeMs) {
    return cached.value as T;
  }

  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
  projectJsonCache.set(normalizedPath, {
    mtimeMs,
    value: parsed,
  });

  return parsed;
}

/**
 * Returns the most recent modification time across a set of project-relative
 * source files, ignoring any paths that do not currently exist.
 */
export function getLatestProjectFileMtime(relativePaths: readonly string[]) {
  const modifiedTimestamps = relativePaths
    .map(getProjectFilePath)
    .filter((absolutePath) => fs.existsSync(absolutePath))
    .map((absolutePath) => fs.statSync(absolutePath).mtime.getTime());

  if (modifiedTimestamps.length === 0) {
    return undefined;
  }

  return new Date(Math.max(...modifiedTimestamps));
}
