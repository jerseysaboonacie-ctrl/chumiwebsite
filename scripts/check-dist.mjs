// usage: node scripts/check-dist.mjs <folder> <final|preview|test>
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const [folder, kind] = process.argv.slice(2);
if (!folder || !["final", "preview", "test"].includes(kind ?? "")) { console.error("usage: check-dist.mjs <folder> <final|preview|test>"); process.exit(2); }
if (kind === "test") process.exit(0);

let failed = false;
const fail = (line) => { failed = true; console.error(line); };

// 1. Published test PromptPay IDs (research-summary section 2) must never be the shop's target.
const PUBLISHED = ["0801234567", "0891234567", "1111111111111", "0123456789012", "012345678901234", "0000000000", "0899999999", "1234567890123", "004999000288505", "004000006579718"];
const canonical = (s) => {
  const d = String(s).replace(/\D/g, "");
  if (d.length === 13 && d.startsWith("0066")) return `0${d.slice(4)}`;
  if (d.length === 11 && d.startsWith("66")) return `0${d.slice(2)}`;
  return d;
};
let shop = null;
try { shop = JSON.parse(readFileSync(join(root, "src/content/shop.json"), "utf8")); }
catch { fail("chumi-build: invalid-content shop shop.json not_json"); }
const target = shop?.promptPay?.target;
if (target !== undefined && PUBLISHED.includes(canonical(target))) fail("chumi-build: test-promptpay-target the PromptPay ID in shop.json is a published example, not the shop's");

// 2. No fixture ID or sentinel in any output file, whatever its name or type.
const ids = new Set(["ZZFIX"]);
const collect = (x) => {
  if (typeof x === "string") { if (/^test-[a-z0-9-]+$/.test(x)) ids.add(x); }
  else if (Array.isArray(x)) x.forEach(collect);
  else if (x && typeof x === "object") Object.values(x).forEach(collect);
};
const fixtures = join(root, "tests/fixtures/content");
const fixtureFiles = existsSync(fixtures) ? readdirSync(fixtures).filter((f) => f.endsWith(".json")) : [];
if (fixtureFiles.length === 0) fail("chumi-build: fixture-list-missing cannot check the output without tests/fixtures/content");
for (const f of fixtureFiles) collect(JSON.parse(readFileSync(join(fixtures, f), "utf8")));
const out = resolve(root, folder);
const files = existsSync(out) ? readdirSync(out, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)) : [];
if (files.length === 0) fail(`chumi-build: empty-output ${folder}`);
for (const f of files) {
  const bytes = readFileSync(f);
  for (const id of ids) if (bytes.includes(id)) { fail(`chumi-build: fixture-in-output ${relative(out, f)}`); break; }
}
process.exit(failed ? 1 : 0);
