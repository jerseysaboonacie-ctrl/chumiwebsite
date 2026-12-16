import ts from "typescript";

// B-07. Finds a tile URL or tile host written into the source. Two passes:
// 1. the raw text, comments included: every {z}, {x} or {y}, except a string literal that is exactly one of them (the validator's own tokens);
// 2. the syntax tree: strings put together from literals, so that those bare tokens cannot be assembled into a URL.
const HOST = /tile\.openstreetmap|tiles?\.[a-z0-9-]+\.(com|org|net|io)|cartocdn|mapbox|maptiler|stadiamaps|thunderforest|arcgisonline/i;
const HOLE = /\{[zxy]\}/i;
const BARE = /^\{[zxy]\}$/i;
/** What cannot be known from the file: a value, a parameter, a call. */
const UNKNOWN = "\u0000";
/** Three unknown parts of a path and an image ending: `${base}/${z}/${x}/${y}.png`. */
const COMPUTED = /\/\u0000\/\u0000\/\u0000(@\dx)?(\u0000)?\.(png|jpe?g|webp|avif|pbf|mvt)/i;
const rawBad = (text: string): boolean => { const rest = text.replace(/(["'`])\{[zxy]\}\1/gi, "$1$1"); return HOLE.test(rest) || HOST.test(rest); };
const valueBad = (v: string): boolean => (HOLE.test(v) && !BARE.test(v)) || HOST.test(v) || COMPUTED.test(v);

/** The reasons, with line numbers; empty when there is no tile address. `name` decides how the text is parsed. */
export function tileAddresses(text: string, name: string): string[] {
  const out: string[] = [];
  text.split("\n").forEach((l, i) => { if (rawBad(l)) out.push(`${name}:${i + 1} text: ${l.trim().slice(0, 120)}`); });
  if (!/\.(tsx?|jsx?|json)$/.test(name)) return out;
  const sf = name.endsWith(".json") ? ts.parseJsonText(name, text) : ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, /x$/.test(name) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const consts = new Map<string, ts.Expression>();
  const collect = (n: ts.Node): void => { if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) consts.set(n.name.text, n.initializer); n.forEachChild(collect); };
  collect(sf);
  /** Through `as const`, parentheses and a const of the same file. */
  const strip = (e: ts.Expression, deep = 0): ts.Expression => {
    if (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression(e) || ts.isNonNullExpression(e)) return strip(e.expression, deep);
    if (ts.isIdentifier(e) && deep < 8 && consts.has(e.text)) return strip(consts.get(e.text)!, deep + 1);
    return e;
  };
  const items = (e: ts.Expression): string[] | null => { const a = strip(e); return ts.isArrayLiteralExpression(a) ? a.elements.map((x) => fold(x)) : null; };
  let depth = 0;
  function fold(x: ts.Expression): string {
    if (depth > 60) return UNKNOWN;
    depth++;
    try {
      const e = strip(x);
      if (ts.isStringLiteralLike(e) || ts.isNumericLiteral(e)) return e.text;
      if (ts.isTemplateExpression(e)) return e.head.text + e.templateSpans.map((s) => fold(s.expression) + s.literal.text).join("");
      if (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.PlusToken) return fold(e.left) + fold(e.right);
      if (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression)) {
        const to = e.expression.expression, f = e.expression.name.text, args = e.arguments.map((a) => fold(a));
        const list = items(to);
        if (f === "join" && list) return list.join(args[0] ?? ",");
        if (f === "concat") return fold(to) + args.join("");
        // A placeholder put into some other string, whatever that string is.
        if (f === "replace" || f === "replaceAll") return fold(to) + args.slice(1).map((a) => (HOLE.test(a) ? `${UNKNOWN}${a}` : "")).join("");
      }
      return UNKNOWN;
    } finally { depth--; }
  }
  const visit = (n: ts.Node): void => {
    if (ts.isStringLiteralLike(n) || ts.isTemplateExpression(n) || ts.isBinaryExpression(n) || ts.isCallExpression(n)) {
      const v = fold(n);
      if (valueBad(v)) out.push(`${name}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1} value: ${v.replaceAll(UNKNOWN, "?").slice(0, 120)}`);
    }
    if (ts.isJsxText(n) && valueBad(n.text)) out.push(`${name} jsx: ${n.text.trim().slice(0, 120)}`);
    n.forEachChild(visit);
  };
  visit(sf);
  return out;
}
