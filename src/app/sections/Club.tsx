import { m } from "motion/react";
import { useState } from "react";
import type { JSX } from "react";
import { priceLine } from "../../order/index.ts";
import { club, useClub } from "../club/useClub.ts";
import { stampsOf } from "../club/store.ts";
import { useApp } from "../context.ts";
import { Words } from "../Reveal.tsx";
import { CupIcon } from "../icons.tsx";
import { OWN_CLOCK, SPRING, useStill } from "../motion.ts";
import { SECONDARY } from "../ui.tsx";

/** Nine pearls that fill one by one as stamps are earned, then the free cup. */
function Card({ filled, free }: { readonly filled: number; readonly free: boolean }): JSX.Element {
  const still = useStill();
  return (
    <ol className="club-card" aria-hidden="true" data-reveal="group">
      {Array.from({ length: 9 }, (_, i) => (
        <li key={i}>
          {i < filled
            ? <m.span className="club-pearl" initial={still ? false : { scale: 0 }} whileInView={{ scale: 1 }} viewport={{ once: true }} transition={{ ...SPRING.pop, delay: i * 0.06 }} {...OWN_CLOCK} />
            : <span className="club-slot" />}
        </li>
      ))}
      <li><span className="club-cup" data-on={free ? "" : undefined}><CupIcon size={26} /></span></li>
    </ol>
  );
}

function SignIn(): JSX.Element {
  const { t } = useApp();
  const [name, setName] = useState(""), [phone, setPhone] = useState("");
  const [bad, setBad] = useState<"badName" | "badPhone" | null>(null);
  const submit = (e: { preventDefault(): void }): void => {
    e.preventDefault();
    const r = club.signIn(name, phone);
    setBad(r === "ok" ? null : r);
  };
  return (
    <form className="club-form" onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor="club-name">{t("club.name")}</label>
        <input id="club-name" className="input" value={name} autoComplete="name" aria-invalid={bad === "badName"} onChange={(e) => { setName(e.target.value); }} />
        {bad === "badName" && <p role="alert" className="club-error">{t("club.badName")}</p>}
      </div>
      <div className="field">
        <label htmlFor="club-phone">{t("club.phone")}</label>
        <input id="club-phone" className="input" type="tel" value={phone} autoComplete="tel" aria-invalid={bad === "badPhone"} onChange={(e) => { setPhone(e.target.value); }} />
        {bad === "badPhone" && <p role="alert" className="club-error">{t("club.badPhone")}</p>}
        <p className="t-small">{t("club.optional")}</p>
      </div>
      <button type="submit" className="btn btn-plain">{t("club.signIn")}</button>
    </form>
  );
}

function Invite({ link }: { readonly link: string }): JSX.Element {
  const { t } = useApp();
  const [copied, setCopied] = useState(false);
  const share = (): void => {
    if (typeof navigator.share === "function") { void navigator.share({ url: link }).catch(() => undefined); return; }
    void navigator.clipboard.writeText(link).then(() => { setCopied(true); }).catch(() => undefined);
  };
  return <><button type="button" className="btn btn-plain" onClick={share}>{t("club.invite")}</button><span role="status" className="t-small">{copied ? t("club.copied") : ""}</span></>;
}

/** The stamp card (CONTRACTS 0.16 c, d): optional, on this device only, and it says so. */
export function Club(): JSX.Element {
  const { t } = useApp();
  const d = useClub();
  const me = d.me === null ? undefined : d.members[d.me];
  const stamps = me ? stampsOf(me) : 0, link = club.inviteLink();
  return (
    <section className="club" data-section="club">
      <div className="wrap club-in">
        <div data-reveal="head">
          <h2 tabIndex={-1} className="club-heading"><Words text={t("club.heading")} /></h2>
          <p className="club-how">{t("club.how")}</p>
          <p className="club-device">{t("club.deviceOnly")}</p>
        </div>
        <div>
          <Card filled={Math.min(stamps, 9)} free={stamps >= 9} />
          {me ? (
            <div className="club-me">
              <p className="club-hello">{t("club.hello", { name: me.name })}</p>
              <p>{t("club.stamps", { count: String(Math.min(stamps, 9)) })}</p>
              {stamps >= 9 && <p>{t("club.free", { count: String(Math.floor(stamps / 9)) })}</p>}
              <p>{t("club.code", { code: me.code })}</p>
              <div className="club-actions">
                {link !== null && <Invite link={link} />}
                <button type="button" className="btn btn-outline" onClick={() => { club.signOut(); }}>{t("club.signOut")}</button>
              </div>
            </div>
          ) : <SignIn />}
        </div>
      </div>
    </section>
  );
}

/** Puts the last order's drinks back in the cart, at today's prices. Never replaces the cart. */
export function ReorderUsual(): JSX.Element | null {
  const { content, device, t } = useApp();
  const d = useClub();
  const [said, setSaid] = useState<string | null>(null);
  const can = d.usual?.some((l) => priceLine(content.menu, l).line !== null) ?? false;
  if (!can && said === null) return null;
  return (
    <div className="usual">
      {can && <button type="button" className={SECONDARY} onClick={() => { const r = club.reorderUsual(content.menu, device); setSaid(t("menu.usualDone", { added: String(r.added), skipped: String(r.skipped) })); }}>{t("menu.usual")}</button>}
      <p role="status" className="t-small">{said}</p>
    </div>
  );
}
