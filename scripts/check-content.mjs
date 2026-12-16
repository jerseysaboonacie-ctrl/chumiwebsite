// Final build only: content must be valid, and a PromptPay ID must be the one the owner scanned. Other gaps are listed.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runnerImport } from "vite";

const root = resolve(import.meta.dirname, "..");
const load = async (p) => (await runnerImport(resolve(root, p), { configFile: false, logLevel: "silent", root })).module;
const { validateMenu, validateShop, validateStrings } = await load("src/core/index.ts");
const { launchReadiness } = await load("src/order/index.ts");
const issues = [];
const read = (name, file) => {
  try { return JSON.parse(readFileSync(resolve(root, "src/content", name), "utf8")); }
  catch { issues.push({ file, path: name, code: "not_json" }); return undefined; }
};
const raw = { menu: read("menu.json", "menu"), shop: read("shop.json", "shop"), th: read("strings.th.json", "strings"), en: read("strings.en.json", "strings") };
const check = (r) => { if (r.ok) return r.value; issues.push(...r.error); return null; };
const menu = raw.menu === undefined ? null : check(validateMenu(raw.menu, "production"));
const shop = raw.shop === undefined ? null : check(validateShop(raw.shop, "production"));
if (raw.th !== undefined && raw.en !== undefined) check(validateStrings(raw.th, raw.en));
let failed = issues.length > 0;
for (const i of issues) console.error(`chumi-build: invalid-content ${i.file} ${i.path} ${i.code}`);
if (menu && shop) {
  const p = shop.promptPay;
  if (p && !(p.verified && p.accountName !== null && p.verified.target === p.target && p.verified.accountName === p.accountName)) {
    console.error("chumi-build: promptpay-unverified scan the QR with a banking app, then record the date, target and payee name in shop.json");
    failed = true;
  }
  if (!failed) for (const g of launchReadiness({ menu, shop, revision: "000000000000", build: "final" })) console.log(`chumi-build: gap ${g.field} (${g.effect})`);
}
process.exit(failed ? 1 : 0);
