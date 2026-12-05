import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { zipSync } from "fflate";

import { collectProjectFiles } from "./project-files.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const files = await collectProjectFiles(root);
const zipped = zipSync(files, { level: 6 });
const destination = path.join(root, "public/downloads");
await mkdir(destination, { recursive: true });
await writeFile(path.join(destination, "aulacerta.zip"), zipped);
console.log(`AulaCerta: ${Object.keys(files).length} arquivos exportados (${Math.round(zipped.length / 1024)} KB).`);
console.log("Arquivo: public/downloads/aulacerta.zip");
console.log("Não inclui .env, credenciais, banco de dados ou registros da escola.");
