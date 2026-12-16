import type { JSX } from "react";
import { SLOGAN } from "./brand.ts";
import { useApp } from "./context.ts";
import { Logo } from "./Logo.tsx";
import { PearlPit } from "./PearlPit.tsx";
import { LINE_URL, FACEBOOK_URL } from "./brand.ts";
import { localPhone, TodayLine } from "./sections/FindUs.tsx";
import { Go } from "./ui.tsx";

/** Shows a contact only when shop.json has it (D-8). */
export function Footer({ inert }: { readonly inert: boolean }): JSX.Element {
  const { t, content } = useApp();
  const { phone, hours, lineAccountId } = content.shop;
  return (
    <footer className="ftr" inert={inert}>
      <PearlPit rows={2.2} className="ftr-pit" />
      <div className="wrap ftr-in">
        <div data-reveal="">
          <p className="ftr-mark"><Logo kind="full" /></p>
          <p className="ftr-slogan" lang="en">{SLOGAN}</p>
          {hours !== null && <div className="ftr-today"><TodayLine hours={hours} /></div>}
        </div>
        <nav aria-label={t("nav.label")} data-reveal="">
          <ul className="ftr-links">
            <li><Go to="/" section="menu" className="">{t("nav.menu")}</Go></li>
            <li><Go to="/find-us" className="">{t("nav.findUs")}</Go></li>
            <li><Go to="/privacy" className="">{t("nav.privacy")}</Go></li>
            {phone !== null && <li><a href={`tel:${phone}`}>{t("findUs.call", { phone: localPhone(phone) })}</a></li>}
            {__BUILD__ !== "test" && lineAccountId !== null && <li><a href={LINE_URL} target="_blank" rel="noreferrer">{t("store.line")}</a></li>}
            {__BUILD__ !== "test" && lineAccountId !== null && <li><a href={FACEBOOK_URL} target="_blank" rel="noreferrer">{t("store.facebook")}</a></li>}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
