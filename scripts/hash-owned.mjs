// usage: node scripts/hash-owned.mjs save <file> | diff <file>   Lists files changed since a snapshot, by owner.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
const root = resolve(import.meta.dirname, "..");
const [cmd, file] = process.argv.slice(2);
if (!["save", "diff"].includes(cmd ?? "") || !file) { console.error("usage: hash-owned.mjs save|diff <file>"); process.exit(2); }
const OWNER = [["src/core/", "Core"], ["src/content/", "A"], ["src/order/", "B1"], ["src/handoff/", "B2"], ["src/payments/", "C"], ["src/loyalty/", "D"], ["src/map/", "E"], ["src/app/", "F"], ["index.html", "F"], ["src/contracts/", "test author"], ["tests/", "test author"]];
const owner = (f) => OWNER.find(([p]) => f.startsWith(p))?.[1] ?? "lead";
const walk = (p) => !existsSync(p) ? [] : readdirSync(p, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && e.name !== ".DS_Store").map((e) => join(e.parentPath, e.name));
const tops = readdirSync(root, { withFileTypes: true }).filter((e) => e.isFile() && /\.(json|ts|js|html|md)$|^\.nvmrc$/.test(e.name)).map((e) => join(root, e.name));
const now = {};
for (const f of [...tops, ...["src", "tests", "scripts", "public", "source"].flatMap((d) => walk(join(root, d)))].sort()) now[relative(root, f)] = createHash("sha256").update(readFileSync(f)).digest("hex");
if (cmd === "save") { writeFileSync(file, JSON.stringify(now)); console.log(`${Object.keys(now).length} files recorded`); process.exit(0); }
const old = JSON.parse(readFileSync(file, "utf8"));
const rows = [...new Set([...Object.keys(old), ...Object.keys(now)])].sort().filter((f) => old[f] !== now[f]).map((f) => `${owner(f).padEnd(12)} ${!(f in old) ? "added  " : !(f in now) ? "deleted" : "changed"} ${f}`);
console.log(rows.join("\n") || "no changes");
