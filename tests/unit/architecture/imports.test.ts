import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, test } from "vitest";

// AR-01, CONTRACTS 12.2. Reads the sources as syntax trees; never runs them.
const SRC = resolve(import.meta.dirname, "../../../src");
const MODULES = ["contracts", "core", "content", "order", "handoff", "loyalty", "map", "app"] as const;
type Module = (typeof MODULES)[number];
const MAY: Record<Module, { modules: Module[]; packages: RegExp[] }> = {
  contracts: { modules: [], packages: [] },
  core: { modules: ["contracts"], packages: [] },
  content: { modules: ["contracts", "core"], packages: [/^@content-data\//] },
  order: { modules: ["contracts", "core"], packages: [] },
  handoff: { modules: ["contracts", "core"], packages: [] },
  loyalty: { modules: ["contracts", "core"], packages: [] },
  map: { modules: ["contracts", "core"], packages: [/^leaflet($|\/)/, /^react$/, /^react\/jsx(-dev)?-runtime$/, /^react-dom$/] },
  app: { modules: ["contracts", "core", "content", "order", "handoff", "loyalty", "map"], packages: [/^react$/, /^react\/jsx(-dev)?-runtime$/, /^react-dom$/, /^react-dom\/client$/, /^motion(\/react)?$/, /^three$/, /^three\/examples\/jsm\/.+/] },
};
const ALL_BUT_F = ["localStorage", "sessionStorage", "indexedDB", "crypto", "fetch", "XMLHttpRequest", "WebSocket", "EventSource", "navigator", "sendBeacon", "geolocation", "performance"];
const DOM = ["window", "document", "globalThis", "self", "history", "HTMLElement", "Image", "setTimeout", "setInterval", "requestAnimationFrame"];
const PURE: Module[] = ["contracts", "core", "order", "handoff", "loyalty", "content"];

const filesOf = (m: Module): string[] => {
  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
  return walk(join(SRC, m)).filter((f) => /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/.test(f));
};
const parse = (f: string) => ts.createSourceFile(f, readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
const each = (n: ts.Node, f: (n: ts.Node) => void): void => { f(n); n.forEachChild((c) => each(c, f)); };
const where = (n: ts.Node, sf: ts.SourceFile) => `${relative(SRC, sf.fileName)}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`;

function imports(sf: ts.SourceFile): { spec: string; at: string }[] {
  const out: { spec: string; at: string }[] = [];
  each(sf, (n) => {
    const lit = (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier ? n.moduleSpecifier
      : ts.isImportTypeNode(n) && ts.isLiteralTypeNode(n.argument) ? n.argument.literal
      : ts.isExternalModuleReference(n) ? n.expression
      : ts.isCallExpression(n) && (n.expression.kind === ts.SyntaxKind.ImportKeyword || n.expression.getText(sf) === "require") ? n.arguments[0] : undefined;
    if (lit) out.push({ spec: ts.isStringLiteralLike(lit) ? lit.text : `(computed) ${lit.getText(sf)}`, at: where(n, sf) });
  });
  return out;
}
/** Value identifiers: not property names, declarations of a key, or types. `x.name` counts only when x is a global object. */
function globalsUsed(sf: ts.SourceFile): { name: string; at: string }[] {
  const out: { name: string; at: string }[] = [];
  each(sf, (n) => {
    if (ts.isPropertyAccessExpression(n)) {
      const left = n.expression.getText(sf);
      if (["Date", "Math", "globalThis", "window", "self", "navigator"].includes(left)) out.push({ name: `${left}.${n.name.text}`, at: where(n, sf) }, { name: n.name.text, at: where(n, sf) });
      if (["toFixed", "toLocaleString", "toLocaleDateString", "toLocaleTimeString", "getTimezoneOffset", "innerHTML", "outerHTML", "insertAdjacentHTML"].includes(n.name.text)) out.push({ name: `.${n.name.text}`, at: where(n, sf) });
    }
    if (ts.isNewExpression(n) && n.expression.getText(sf) === "Date" && !n.arguments?.length) out.push({ name: "new Date()", at: where(n, sf) });
    if (ts.isCallExpression(n) && n.expression.getText(sf) === "Date") out.push({ name: "Date()", at: where(n, sf) });
    if (ts.isIdentifier(n)) {
      const p = n.parent;
      const key = (ts.isPropertyAccessExpression(p) && p.name === n) || (ts.isQualifiedName(p)) || ts.isTypeReferenceNode(p) || ts.isTypeQueryNode(p)
        || ((ts.isPropertyAssignment(p) || ts.isPropertySignature(p) || ts.isPropertyDeclaration(p) || ts.isMethodDeclaration(p) || ts.isMethodSignature(p) || ts.isEnumMember(p)) && p.name === n)
        || (ts.isBindingElement(p) && p.propertyName === n) || ts.isJsxAttribute(p);
      if (!key) out.push({ name: n.text, at: where(n, sf) });
    }
  });
  return out;
}

function checkImports(m: Module): string[] {
  const bad: string[] = [];
  for (const f of filesOf(m)) for (const { spec, at } of imports(parse(f))) {
    if (!spec.startsWith(".")) {
      if (!MAY[m].packages.some((r) => r.test(spec))) bad.push(`${at} imports ${spec}`);
      continue;
    }
    const target = relative(SRC, resolve(dirname(f), spec.replace(/[?#].*$/, ""))).replaceAll("\\", "/");
    const parts = target.split("/");
    if (parts[0] === m) continue;
    const other = MODULES.find((x) => x === parts[0]);
    if (!other || !MAY[m].modules.includes(other)) bad.push(`${at} imports ${spec}`);
    else if (!["", "index", "index.ts", "index.tsx"].includes(parts.slice(1).join("/"))) bad.push(`${at} imports ${spec}, not ${other}/index.ts`);
  }
  return bad;
}
function checkGlobals(m: Module): string[] {
  const ban = new Set(["Math.random", "eval", "Function", ".innerHTML", ".outerHTML", ".insertAdjacentHTML", "dangerouslySetInnerHTML"]);
  if (m !== "app") for (const g of [...ALL_BUT_F, "Date.now", "new Date()", "Date()"]) ban.add(g);
  if (PURE.includes(m)) for (const g of [...DOM, "Intl", ".toLocaleString", ".toLocaleDateString", ".toLocaleTimeString", ".getTimezoneOffset"]) ban.add(g);
  if (m === "core" || m === "order") for (const g of [".toFixed", "parseFloat"]) ban.add(g);
  return filesOf(m).flatMap((f) => globalsUsed(parse(f)).filter((g) => ban.has(g.name)).map((g) => `${g.at} uses ${g.name}`));
}
/** Contracts hold types and constants only (0.7). */
function checkContracts(): string[] {
  const bad: string[] = [];
  for (const f of filesOf("contracts")) {
    const sf = parse(f);
    each(sf, (n) => {
      if (ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) || ts.isArrowFunction(n) || ts.isClassLike(n) || ts.isMethodDeclaration(n) || ts.isAccessor(n)
        || ts.isCallExpression(n) || ts.isNewExpression(n) || ts.isTaggedTemplateExpression(n) || ts.isEnumDeclaration(n)) bad.push(`${where(n, sf)} ${ts.SyntaxKind[n.kind]}`);
    });
    for (const s of sf.statements) {
      const ok = ts.isImportDeclaration(s) || ts.isExportDeclaration(s) || ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s)
        || (ts.isVariableStatement(s) && (s.declarationList.flags & ts.NodeFlags.Const) !== 0);
      if (!ok) bad.push(`${where(s, sf)} ${ts.SyntaxKind[s.kind]}`);
    }
  }
  return bad;
}
/** The class file and core's re-export line serve the stubs of later waves, so they do not count as an unbuilt core. */
const STUB_FILE = join(SRC, "core", "notImplemented.ts");
const STUB_EXPORT = /^export \{ NotImplementedError \} from "\.\/notImplemented\.ts";$/m;
const unbuilt = (m: Module) => filesOf(m).filter((f) => f !== STUB_FILE && readFileSync(f, "utf8").replace(STUB_EXPORT, "").includes("NotImplementedError")).map((f) => relative(SRC, f));
const built = (m: Module) => {
  expect(existsSync(join(SRC, m, m === "app" ? "main.tsx" : "index.ts"))).toBe(true);
  expect(unbuilt(m), `${m} still contains NotImplementedError`).toEqual([]);
};

describe("AR-01 imports and forbidden globals", () => {
  test("[AR-01] core (and contracts)", () => {
    built("core");
    expect(checkContracts()).toEqual([]);
    for (const m of ["contracts", "core"] as const) expect([...checkImports(m), ...checkGlobals(m)]).toEqual([]);
  });
  for (const m of ["content", "order", "handoff", "loyalty", "map", "app"] as const) test(`[AR-01] ${m}`, () => {
    built(m);
    expect([...checkImports(m), ...checkGlobals(m)]).toEqual([]);
  });
});
