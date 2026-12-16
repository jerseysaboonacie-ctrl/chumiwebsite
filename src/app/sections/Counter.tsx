import { useEffect, useState } from "react";
import type { JSX } from "react";
import { stampsOf } from "../club/store.ts";
import { club, useClub } from "../club/useClub.ts";
import type { Status } from "../club/types.ts";
import { useApp } from "../context.ts";
import { bangkokDateTime } from "../format.ts";
import { SECONDARY } from "../ui.tsx";

const STATUSES: readonly Status[] = ["received", "making", "ready", "pickedUp"];
const MINUTES = [5, 10, 15, 20, 30] as const;

/** The staff page: the orders made in this browser, their status and pickup estimate. Reached by typing /counter; no page links to it. */
export function Counter(): JSX.Element {
  const { data, t, money, say } = useApp();
  const d = useClub();
  const [refused, setRefused] = useState<string | null>(null);
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots"; meta.content = "noindex";
    document.head.append(meta);
    return () => { meta.remove(); };
  }, []);
  const rows = [...data.orders].sort((a, b) => b.createdAt - a.createdAt);
  return (
    <section className="wrap counter">
      <h1 tabIndex={-1} className="h2">{t("counter.heading")}</h1>
      <p className="muted">{t("counter.note")}</p>
      <div role="status">{refused !== null && <p className="club-error-dark">{t("counter.stampsUsed")}</p>}</div>
      {rows.length === 0 && <p>{t("counter.empty")}</p>}
      <ul className="counter-list">
        {rows.map((o) => {
          const c = d.orders[o.id], m = c?.phone != null ? d.members[c.phone] : undefined;
          return (
            <li key={o.id} className="panel counter-row">
              <p className="h3">{o.id} <span className="t-small muted">{bangkokDateTime(o.createdAt)}</span></p>
              <ul>{o.lines.map((l, i) => <li key={i}>{l.qty} × {say(l.itemName)}</li>)}</ul>
              <p>{o.customer.name}{m && ` · ${m.name} · ${m.code}`}{m?.usedCode && ` · ${t("counter.invitedBy", { code: m.usedCode })}`} · {money(o.totals.totalSatang)}</p>
              <div className="counter-btns">
                {STATUSES.map((s) => (
                  <button key={s} type="button" className="btn btn-secondary" aria-pressed={c?.status === s} onClick={() => { setRefused(club.setStatus(o.id, s) ? null : o.id); }}>{t(`club.status.${s}`)}</button>
                ))}
              </div>
              <div className="counter-btns">
                {MINUTES.map((n) => <button key={n} type="button" className="btn btn-secondary" onClick={() => { club.setReadyIn(o.id, n); }}>{t("counter.minutes", { count: String(n) })}</button>)}
                <button type="button" className={SECONDARY} onClick={() => { club.setReadyIn(o.id, null); }}>{t("counter.clear")}</button>
                {m && stampsOf(m) >= 9 && rows.find((r) => d.orders[r.id]?.phone === m.phone) === o && <button type="button" className="btn btn-primary" onClick={() => { club.claimFree(m.phone); }}>{t("counter.claim")}</button>}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
