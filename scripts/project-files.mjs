import { lstat, readdir, readFile } from "node:fs/promises";
import path from "node:path";

/** Allowlist: nunca inclui .env, banco, tokens do portal, uploads ou histórico Git. */
const ROOT_FILES = [
  "package.json", "package-lock.json", "tsconfig.json", "next.config.ts",
  "postcss.config.mjs", "eslint.config.mjs", "drizzle.config.ts",
  ".gitignore", ".env.example", "README.md", "CREDITS.md",
];
const DIRECTORIES = ["src", "scripts", "docs", ".github/workflows", "public/brand"];
const ALLOWED_EXTENSIONS = new Set([".ts", ".tsx", ".mts", ".mjs", ".js", ".json", ".css", ".md", ".yml", ".yaml", ".svg", ".png", ".jpg", ".jpeg", ".webp"]);
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_TOTAL_SIZE = 20 * 1024 * 1024;

export async function collectProjectFiles(root) {
  const files = {};
  let total = 0;

  async function add(relativePath) {
    if (relativePath.split("/").some((segment) => ["node_modules", ".git", ".next", "downloads", "uploads"].includes(segment))) return;
    const absolutePath = path.join(root, relativePath);
    const stat = await lstat(absolutePath);
    if (stat.isSymbolicLink() || !stat.isFile()) return;
    if (stat.size > MAX_FILE_SIZE) throw new Error(`Arquivo grande demais para exportar: ${relativePath}`);
    total += stat.size;
    if (total > MAX_TOTAL_SIZE) throw new Error("O projeto ultrapassa o limite de 20 MB para exportação.");
    files[`aulacerta/${relativePath}`] = new Uint8Array(await readFile(absolutePath));
  }

  async function walk(directory) {
    let entries;
    try {
      entries = await readdir(path.join(root, directory), { withFileTypes: true });
    } catch (error) {
      if (error.code === "ENOENT") return;
      throw error;
    }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const relativePath = `${directory}/${entry.name}`;
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (!["node_modules", ".git", ".next", "downloads", "uploads"].includes(entry.name)) await walk(relativePath);
      } else if (ALLOWED_EXTENSIONS.has(path.extname(entry.name)) && !entry.name.startsWith(".env")) {
        await add(relativePath);
      }
    }
  }

  for (const name of ROOT_FILES) {
    try {
      await add(name);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  for (const directory of DIRECTORIES) await walk(directory);
  return files;
}
