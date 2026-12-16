import { m, useSpring, useTransform } from "motion/react";
import type { MotionValue } from "motion/react";
import type { JSX, PointerEvent } from "react";
import { images } from "../../content/index.ts";
import { TEST_IDS } from "../../contracts/index.ts";
import type { Menu as MenuData, MenuItem, OptionGroup } from "../../contracts/index.ts";
import { fromPrice, isOrderable } from "../../order/index.ts";
import { useApp } from "../context.ts";
import { Words } from "../Reveal.tsx";
import { boxOf } from "../fx.ts";
import { Sparkle } from "../icons.tsx";
import { isFinePointer, isStill } from "../motion.ts";
import { Picture } from "../Picture.tsx";
import { MenuComingSoon, OrderingOffNotice, useLink } from "../ui.tsx";
import { canRun, loadBoba } from "../boba/load.ts";
import { CLUB_ON } from "../club/types.ts";
import { CategoryBar } from "./CategoryBar.tsx";
import { ReorderUsual } from "./Club.tsx";

/** A press on a card starts the 3D engine's download, so that it is there when the builder opens. */
const warm = (): void => { if (canRun()) void loadBoba(); };
const TINTS = ["a", "b", "c"] as const;
type Kind = "tall" | "band" | "trio";

/** The required one-of choices that only this drink has (its teas, its fruits): shown on a wide card, as the printed menu does. */
function ownChoices(menu: MenuData, item: MenuItem): readonly OptionGroup[] {
  return item.optionGroups.flatMap((b) => {
    const g = menu.optionGroups.find((x) => x.id === b.groupId);
    const shared = menu.items.some((i) => i.id !== item.id && i.optionGroups.some((o) => o.groupId === b.groupId));
    return g && !shared && g.selection === "single" && g.min >= 1 ? [g] : [];
  });
}

// Hover, with a mouse only (PLAN-UI 4 row 9): the cup lifts and leans toward the pointer, and its shadow on the plinth draws in.
const LIFT_PX = 8, LEAN_DEG = 6;
const HOVER = { stiffness: 260, damping: 22 } as const;
interface Lift { readonly up: MotionValue<number>; readonly lean: MotionValue<number> }

function Cup({ file, lift, testId }: { readonly file: string | undefined; readonly lift: Lift; readonly testId?: string }): JSX.Element {
  const y = useTransform(lift.up, (v) => -v * LIFT_PX), rotate = useTransform(lift.lean, (v) => v * LEAN_DEG);
  const scaleX = useTransform(lift.up, (v) => 1 - v * 0.22), opacity = useTransform(lift.up, (v) => 1 - v * 0.45);
  if (file === undefined) return <span className="card-none"><Sparkle size={40} /><Sparkle size={14} /></span>;
  return (
    <span className="card-cup">
      <m.span className="card-cup-shadow" style={{ scaleX, opacity }} />
      <m.span className="card-cup-lift" style={{ y, rotate }}><Picture file={file} testId={testId} /></m.span>
    </span>
  );
}

function ItemCard({ item, kind }: { readonly item: MenuItem; readonly kind: Kind }): JSX.Element {
  const { content, fx, t, say, money } = useApp();
  const { menu } = content;
  const from = fromPrice(menu, item);
  const own = kind === "tall" ? [] : ownChoices(menu, item);
  const up = useSpring(0, HOVER), lean = useSpring(0, HOVER), lift = { up, lean };
  const link = useLink(`/item/${item.id}`, {
    // A tap or a click, not the keyboard: the cup itself goes over to the builder (PLAN-UI 4 row 10).
    onGo: (e) => {
      const file = images[item.id], cup = e.currentTarget.querySelector("img");
      if (e.detail > 0 && file !== undefined && cup && !isStill()) fx.toStage(file, boxOf(cup));
    },
  });
  const hover = (e: PointerEvent<HTMLAnchorElement>): void => {
    if (e.pointerType !== "mouse" || isStill() || !isFinePointer()) return;
    const r = e.currentTarget.getBoundingClientRect();
    up.set(1);
    lean.set(Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1)));
  };
  const leave = (): void => { up.set(0); lean.set(0); };
  return (
    <a {...link} data-testid={`${TEST_IDS.menuItemPrefix}${item.id}`} className="card" data-kind={kind} onPointerDown={warm} onPointerMove={hover} onPointerLeave={leave}>
      <span className="card-stage">
        {kind === "trio" ? (
          <span className="card-trio">
            {item.variants.map((v) => (
              <span key={v.id}>
                <Cup file={images[`${item.id}/${v.id}`]} lift={lift} testId={TEST_IDS.itemPicture} />
                {v.label && <span className="card-trio-name">{say(v.label)}</span>}
                {v.priceSatang !== null && <span className="card-trio-price">{money(v.priceSatang)}</span>}
              </span>
            ))}
          </span>
        ) : <Cup file={images[item.id]} lift={lift} testId={TEST_IDS.itemPicture} />}
      </span>
      <span className="card-body">
        <span className="card-name">{say(item.name)}</span>
        {item.description && <span className="card-desc">{say(item.description)}</span>}
        {own.map((g) => <span key={g.id} className="card-kinds">{g.options.filter((o) => o.available).map((o) => <span key={o.id}>{say(o.label)}</span>)}</span>)}
        {from !== null && <span className="card-price">{item.variants.length > 1 ? t("menu.from", { price: money(from) }) : money(from)}</span>}
        {item.variants.every((v) => v.priceSatang === null) && <span className="card-ask">{t("menu.askShop")}</span>}
        {!isOrderable(menu, item) && <span data-testid={TEST_IDS.itemUnavailable} className="card-off">{t("menu.unavailable")}</span>}
      </span>
    </a>
  );
}

const STRIP = [
  { id: "assam-milk-tea", tag: "menu.tagBest" }, { id: "dutch-chocolate-milk", tag: "menu.tagBest" }, { id: "pearl-lava-milk", tag: "menu.tagBest" }, { id: "pink-milk", tag: "menu.tagBest" },
  { id: "pudding", tag: "menu.tagNew" }, { id: "lychee-tea", tag: "menu.tagSeason" },
] as const;

function StripCard({ id, tag, tint }: { readonly id: (typeof STRIP)[number]["id"]; readonly tag: (typeof STRIP)[number]["tag"]; readonly tint: (typeof TINTS)[number] }): JSX.Element | null {
  const { content, fx, t, say, money } = useApp();
  const { menu } = content;
  const up = useSpring(0, HOVER), lean = useSpring(0, HOVER), lift = { up, lean };
  // Pudding is a topping: it opens the Assam builder, where toppings are chosen.
  const pudding = id === "pudding", to = pudding ? "assam-milk-tea" : id;
  const item = menu.items.find((i) => i.id === to);
  const name = pudding ? menu.optionGroups.find((g) => g.id === "toppings")?.options.find((o) => o.id === "pudding")?.label : item?.name;
  const file = pudding ? images["toppings/pudding"] : images[id];
  const link = useLink(`/item/${to}`, {
    onGo: (e) => {
      const cup = e.currentTarget.querySelector("img");
      if (e.detail > 0 && !pudding && file !== undefined && cup && !isStill()) fx.toStage(file, boxOf(cup));
    },
  });
  if (!item || !name) return null;
  const from = pudding ? null : fromPrice(menu, item);
  const hover = (e: PointerEvent<HTMLAnchorElement>): void => {
    if (e.pointerType !== "mouse" || isStill() || !isFinePointer()) return;
    const r = e.currentTarget.getBoundingClientRect();
    up.set(1); lean.set(Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1)));
  };
  return (
    <li>
      <a {...link} className="strip-card" data-tint={tint} onPointerDown={warm} onPointerMove={hover} onPointerLeave={() => { up.set(0); lean.set(0); }}>
        <span className="strip-tag" data-kind={tag === "menu.tagBest" ? undefined : "soft"}>{t(tag)}</span>
        <span className="strip-cup"><Cup file={file} lift={lift} /></span>
        <span className="strip-name">{say(name)}</span>
        {from !== null && <span className="strip-price">{money(from)}</span>}
      </a>
    </li>
  );
}

/** The four Classics, the new topping and the seasonal drink, in one row above the menu (CONTRACTS 0.16 e). */
function Strip(): JSX.Element {
  const { t } = useApp();
  return (
    <div className="strip-wrap" data-reveal="group">
      <h3 className="h3"><Words text={t("menu.strip")} /></h3>
      <ul className="strip">{STRIP.map((s, n) => <StripCard key={s.id} id={s.id} tag={s.tag} tint={TINTS[n % 3] ?? "a"} />)}</ul>
    </div>
  );
}

/** One drink alone in its category takes a wide card, so that the row looks meant (PLAN-UI 2). */
function kindOf(item: MenuItem, alone: boolean): Kind {
  if (item.variants.length > 1 && item.variants.every((v) => images[`${item.id}/${v.id}`] !== undefined)) return "trio";
  return alone ? "band" : "tall";
}

export function Menu(): JSX.Element {
  const { content, menuShown, t, say } = useApp();
  const { menu } = content;
  if (!menuShown) return <section className="section" data-section="menu"><div className="wrap"><div className="section-head"><h2 tabIndex={-1} className="h2">{t("menu.heading")}</h2></div><MenuComingSoon /></div></section>;
  const groups = menu.categories.map((c) => ({ c, items: menu.items.filter((i) => i.categoryId === c.id) })).filter((g) => g.items.length > 0);
  return (
    <section className="section" data-section="menu">
      <div className="wrap">
        <div className="section-head" data-reveal="head">
          <h2 tabIndex={-1} className="h2"><Words text={t("menu.heading")} /></h2>
          <div className="menu-notes">
            <p>{t("menu.pictureNote")}</p>
            {menu.ownerApprovedOn === null && <p>{t("menu.draftNote")}</p>}
          </div>
          <OrderingOffNotice />
        </div>
        {CLUB_ON && <ReorderUsual />}
        <Strip />
        <CategoryBar tabs={groups.map(({ c }) => ({ id: c.id, name: say(c.name) }))} />
        {groups.map(({ c, items }) => (
          <section key={c.id} id={`category-${c.id}`} aria-labelledby={`category-${c.id}-name`} className="cat" data-cat={c.id}>
            <div className="cat-head" data-reveal="head"><h3 id={`category-${c.id}-name`} className="cat-title"><Words text={say(c.name)} /></h3></div>
            <ul className="cat-cards" data-n={items.length}>
              {items.map((i, at) => {
                const kind = kindOf(i, items.length === 1);
                // On a phone's two columns, the last of an odd number would stand alone.
                const odd = kind === "tall" && items.length % 2 === 1 && at === items.length - 1;
                return <li key={i.id} data-reveal="pop" data-wide={kind === "tall" ? undefined : ""} data-odd={odd ? "" : undefined}><ItemCard item={i} kind={kind} /></li>;
              })}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}
