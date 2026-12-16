import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, test } from "vitest";

// I-03, CONTRACTS 11.5. One case per module; it turns green with that module.
const SRC = resolve(import.meta.dirname, "../../../src");
const ATTRS = ["aria-label", "title", "placeholder", "alt", "aria-description", "aria-roledescription", "aria-valuetext", "label"];
const LETTER = /\p{L}/u;
const STUB = /^export \{ NotImplementedError \} from "\.\/notImplemented\.ts";$/m;
const files = (m: string) => readdirSync(join(SRC, m), { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f) && f !== "notImplemented.ts").map((f) => join(SRC, m, f));

/** Literals inside an expression that becomes text: "x", `x`, a ? "x" : y, a && "x". */
function literals(e: ts.Node): string[] {
  if (ts.isStringLiteralLike(e)) return [e.text];
  if (ts.isTemplateExpression(e)) return [e.head.text, ...e.templateSpans.map((s) => s.literal.text)];
  if (ts.isConditionalExpression(e)) return [...literals(e.whenTrue), ...literals(e.whenFalse)];
  if (ts.isBinaryExpression(e)) return [...literals(e.left), ...literals(e.right)].filter(() => [ts.SyntaxKind.PlusToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.AmpersandAmpersandToken].includes(e.operatorToken.kind));
  if (ts.isParenthesizedExpression(e)) return literals(e.expression);
  if (ts.isJsxExpression(e)) return e.expression ? literals(e.expression) : [];
  return [];
}
function scan(text: string, name: string): string[] {
  const sf = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, name.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const bad: string[] = [];
  const walk = (n: ts.Node): void => {
    const add = (s: string) => { if (LETTER.test(s)) bad.push(`${name}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1} ${s.trim()}`); };
    if (ts.isJsxText(n)) add(n.text);
    if (ts.isJsxExpression(n) && !ts.isJsxAttribute(n.parent)) literals(n).forEach(add);
    if (ts.isJsxAttribute(n) && ATTRS.includes(n.name.getText(sf)) && n.initializer) literals(n.initializer).forEach(add);
    n.forEachChild(walk);
  };
  walk(sf);
  return bad;
}

describe("I-03 no literal text in the source", () => {
  for (const m of ["core", "content", "order", "handoff", "loyalty", "map", "app"]) test(`[I-03] ${m}`, () => {
    const stubs = files(m).filter((f) => readFileSync(f, "utf8").replace(STUB, "").includes("NotImplementedError")).map((f) => relative(SRC, f));
    expect(stubs, `${m} still contains NotImplementedError`).toEqual([]);
    // the scan itself finds each kind
    expect(scan('const a = <p title="x" alt={`y${1}`}>z{"w"}{b ? "v" : c}<i aria-label={t("k")} data-x="ok">฿ 1</i></p>;', "self.tsx").length).toBe(5);
    expect(files(m).flatMap((f) => scan(readFileSync(f, "utf8"), relative(SRC, f)))).toEqual([]);
  });
});
