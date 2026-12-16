import menuJson from "@content-data/menu.json";
import shopJson from "@content-data/shop.json";
import type { BuildKind, Content, Lang, Result, Strings, Translate, ValidationIssue } from "../contracts/index.ts";
import { validateMenu, validateShop, validateStrings } from "../core/index.ts";
import en from "./strings.en.json";
import th from "./strings.th.json";

// Injected by the build (vite.config.ts, CONTRACTS 4.1).
declare const __BUILD__: BuildKind;
declare const __CONTENT_REVISION__: string;

let cached: Result<Content, ValidationIssue[]> | null = null;

/** The bundled content, validated once. Any issue in any of the files means no content at all. */
export function loadContent(): Result<Content, ValidationIssue[]> {
  cached ??= read();
  return cached;
}

function read(): Result<Content, ValidationIssue[]> {
  const profile = __BUILD__ === "test" ? "test" : "production";
  const menu = validateMenu(menuJson, profile), shop = validateShop(shopJson, profile), strings = validateStrings(th, en);
  if (menu.ok && shop.ok && strings.ok) return { ok: true, value: { menu: menu.value, shop: shop.value, revision: __CONTENT_REVISION__, build: __BUILD__ } };
  return { ok: false, error: [menu, shop, strings].flatMap((r) => (r.ok ? [] : r.error)) };
}

/** Parameters are inserted as they are. An unknown key, or a missing or extra parameter, throws: there is no fallback (CONTRACTS 11.3). */
export function makeTranslate(s: Strings): Translate {
  return (key, params = {}) => {
    const text = Object.hasOwn(s, key) ? s[key] : undefined;
    if (text === undefined) throw new Error("content: unknown text key");
    const used = new Set<string>();
    const out = text.replace(/\{([^{}]*)\}/g, (_hole, name: string) => {
      const value = Object.hasOwn(params, name) ? params[name] : undefined;
      if (value === undefined) throw new Error("content: missing text parameter");
      used.add(name);
      return value;
    });
    if (Object.keys(params).some((name) => !used.has(name))) throw new Error("content: extra text parameter");
    return out;
  };
}

export function getStrings(lang: Lang): Strings {
  return lang === "th" ? th : en;
}
