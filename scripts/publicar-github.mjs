import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);

if (process.argv.includes("--help")) {
  console.log("AulaCerta — Publicação no GitHub");
  console.log("Créditos: Professor Antonio Carlos — Araucária-PR");
  console.log("Uso: node scripts/publicar-github.mjs [nome-do-repositorio]");
  console.log("Requer Git, GitHub CLI e autenticação prévia com gh auth login.");
  console.log("Cria um repositório PRIVADO na sua conta e envia o código.");
  process.exit(0);
}

function run(command, args, capture = false) {
  const result = spawnSync(command, args, { cwd: root, encoding: "utf8", stdio: capture ? "pipe" : "inherit", shell: false });
  if (result.error || result.status !== 0) {
    if (capture && result.stderr) console.error(result.stderr.trim());
    throw new Error(`Não foi possível executar: ${command} ${args.join(" ")}`);
  }
  return result.stdout?.trim() ?? "";
}

try {
  const name = process.argv[2] ?? "aulacerta";
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(name)) throw new Error("Nome do repositório inválido.");
  run("git", ["--version"], true);
  run("gh", ["--version"], true);
  try {
    run("gh", ["auth", "status"], true);
  } catch {
    throw new Error("Entre no GitHub primeiro com: gh auth login. Não salve tokens no código.");
  }

  if (!existsSync(path.join(root, ".git"))) run("git", ["init", "-b", "main"]);
  const remotes = run("git", ["remote"], true);
  if (remotes) throw new Error("Esta pasta já possui remoto Git. Confira git remote -v e use git push para atualizá-lo. Nenhum remoto foi alterado.");

  const ignore = spawnSync("git", ["check-ignore", "--no-index", ".env"], { cwd: root, encoding: "utf8" });
  if (ignore.status !== 0) throw new Error("O .env não está protegido pelo .gitignore. Publicação cancelada.");
  const tracked = run("git", ["ls-files"], true).split("\n");
  if (tracked.some((name) => /(^|\/)\.env($|\.)/.test(name) && name !== ".env.example")) {
    throw new Error("Há um .env rastreado pelo Git. Remova-o do histórico antes de publicar.");
  }

  run("git", ["add", "."]);
  const staged = run("git", ["diff", "--cached", "--name-only"], true).split("\n");
  if (staged.some((name) => /\.(pem|key|dump|backup|pdf|zip)$/.test(name) || (/^\.env/.test(name) && name !== ".env.example"))) {
    throw new Error("Um arquivo sensível foi encontrado na área de stage. Revise os arquivos antes de publicar.");
  }
  if (staged.some(Boolean)) run("git", ["commit", "-m", "AulaCerta — versão inicial"]);
  run("gh", ["repo", "create", name, "--private", "--source=.", "--remote=origin", "--push", "--description", "AulaCerta — Horários escolares. Créditos: Professor Antonio Carlos — Araucária-PR."]);
  console.log("AulaCerta publicado em repositório privado. Use gh repo view --web para conferir.");
} catch (error) {
  console.error(`\n${error instanceof Error ? error.message : "Falha na publicação."}`);
  console.error("Consulte docs/GITHUB.md para usar o GitHub Desktop ou publicar manualmente.");
  process.exitCode = 1;
}
