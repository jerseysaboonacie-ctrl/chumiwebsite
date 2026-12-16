import { useEffect, useRef, useState } from "react";
import type { JSX, RefObject } from "react";
import { TEST_IDS } from "../../contracts/index.ts";
import type { EpochMs, Hours, Interval, Lang, MapText, Weekday } from "../../contracts/index.ts";
import { ShopMap } from "../../map/index.ts";
import { useApp } from "../context.ts";
import { Words } from "../Reveal.tsx";
import { bangkokDate } from "../format.ts";
import counter1200 from "../assets/counter.jpg";
import counter640 from "../assets/counter-640.jpg";
import logoHead from "../assets/logo-head.png";
import mapStill from "../assets/map-still.jpg";
import lineQr from "../assets/line-qr.png";
import seats1200 from "../assets/seats.jpg";
import seats640 from "../assets/seats-640.jpg";
import { FACEBOOK_URL, LINE_URL } from "../brand.ts";
import { ChatIcon, ClockIcon, OutIcon, PhoneIcon, PinIcon } from "../icons.tsx";
import { TEXT_LINK } from "../ui.tsx";
import { LocationSoon } from "./LocationSoon.tsx";

/** +66820908555 as people in Thailand write it: 082 090 8555. */
export const localPhone = (p: string): string => p.replace(/^\+66(\d{2})(\d{3})(\d{4})$/, "0$1 $2 $3");
const shortTime = (t: EpochMs, lang: Lang): string => new Intl.DateTimeFormat(lang === "th" ? "th-TH" : "en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }).format(t);

const WEEK: readonly Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const BANGKOK_OFFSET_MS = 7 * 3_600_000;
/** The map is not built, and no tile is asked for, until the section is this near (PLAN-UI 5). */
const NEAR = "600px 0px";
/** The saved picture of the area (tools/capture-map-still.mjs): shop at the centre, z16, 1600 x 1000. */
export const MAP_STILL = { zoom: 16, width: 1600, height: 1000 } as const;
const STILL = { url: mapStill, ...MAP_STILL };

/** Says only what the hours and this device's clock give, and "not known" without hours. */
function OpenStateLine({ plain = false }: { readonly plain?: boolean }): JSX.Element {
  const { caps, t, lang } = useApp();
  const s = caps.openState;
  return (
    <div data-testid={plain ? undefined : TEST_IDS.openState} role={plain ? undefined : "status"} className="open-state" data-kind={s.kind}>
      <p className="open-state-now">{t(`hours.${s.kind}`)}</p>
      {s.kind !== "unknown" && (
        <>
          {s.changesAt !== null && <p>{t(s.kind === "open" ? "hours.closesAt" : "hours.opensAt", { time: shortTime(s.changesAt, lang) })}</p>}
          <p className="t-small muted">{t("hours.deviceClock")}</p>
        </>
      )}
    </div>
  );
}

function useTimes(): (all: readonly Interval[]) => string {
  const { t } = useApp();
  return (all) => (all.length === 0 ? t("hours.closedDay") : all.map((i) => t("hours.interval", { open: i.open, close: i.close })).join(", "));
}
/** The hours of the day it now is in Bangkok: a special date when there is one, else the weekday's. */
export function TodayLine({ hours }: { readonly hours: Hours }): JSX.Element {
  const { now, t } = useApp();
  const times = useTimes();
  const today = bangkokDate(now), special = hours.special.find((s) => s.date === today);
  const weekday = WEEK[(new Date(now + BANGKOK_OFFSET_MS).getUTCDay() + 6) % 7] ?? "mon";
  return <p><span className="muted">{t("findUs.today")}{": "}</span><span className="nums">{times(special ? special.intervals : hours.weekly[weekday])}</span></p>;
}
function HoursList({ hours }: { readonly hours: Hours }): JSX.Element {
  const { now, t, say } = useApp();
  const times = useTimes();
  const today = bangkokDate(now);
  const special = hours.special.filter((s) => s.date >= today);
  return (
    <>
      <dl className="hours">
        {WEEK.map((d) => <div key={d}><dt>{t(`hours.${d}`)}</dt><dd>{times(hours.weekly[d])}</dd></div>)}
      </dl>
      {special.length > 0 && (
        <>
          <h4 className="display mt-3">{t("hours.special")}</h4>
          <dl className="hours">
            {special.map((s) => <div key={s.date}><dt>{s.date}</dt><dd>{times(s.intervals)}{s.note && ` (${say(s.note)})`}</dd></div>)}
          </dl>
        </>
      )}
    </>
  );
}

function useNear(): [RefObject<HTMLDivElement | null>, boolean] {
  const [near, setNear] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const e = ref.current;
    if (!e || near) return;
    const watch = new IntersectionObserver((seen) => { if (seen.some((s) => s.isIntersecting)) setNear(true); }, { rootMargin: NEAR });
    watch.observe(e);
    return () => { watch.disconnect(); };
  }, [near]);
  return [ref, near];
}

/** With a location: the map from edge to edge and the info card over it. Without: the panel that says so, and no map at all (CONTRACTS 0.15 d). */
function Place(): JSX.Element {
  const { content, t, say, caps, shopName } = useApp();
  const { address, location, map, hours } = content.shop;
  const [ref, near] = useNear();
  if (location === null) return <LocationSoon />;
  const text: MapText = {
    label: t("map.label"), directions: t("map.directions"), zoomIn: t("map.zoomIn"), zoomOut: t("map.zoomOut"),
    gestureHint: t("map.gestureHint"), tilesFailed: t("map.stillNote"), retry: t("map.retryLive"), shopMarker: t("map.shopMarker"),
  };
  const aside = <><OpenStateLine />{hours !== null && <TodayLine hours={hours} />}{map === null && <p className="t-small muted">{t("findUs.mapUnavailable")}</p>}</>;
  const card = <><OpenStateLine plain />{hours !== null && <TodayLine hours={hours} />}</>;
  // Two fingers on the page map, so that one finger and a plain wheel always scroll the page (CONTRACTS 0.15 e).
  return (
    <div ref={ref} className="findus-map" data-reveal="fade">
      {map !== null && !near ? <div className="findus-wait" /> : (
        <ShopMap location={location} tiles={map} gesture="twoFinger" address={address !== null ? say(address) : ""} text={text} aside={aside} intro wheelHint={t("map.wheelHint")}
          still={STILL} face={logoHead} chip={caps.openState.kind === "unknown" ? undefined : t(caps.openState.kind === "open" ? "map.chipOpen" : "map.chipClosed")}
          recentre={t("map.recentre")} pinOpen={t("map.pinOpen")} cardClose={t("map.cardClose")} photo={counter640} title={shopName} card={card} />
      )}
    </div>
  );
}

export function FindUs(): JSX.Element {
  const { content, t, say } = useApp();
  const { phone, lineAccountId, address, location, hours } = content.shop;
  return (
    <section className="section" data-section="find-us" data-band="">
      <div className="wrap">
        <div className="section-head" data-reveal="head"><h2 tabIndex={-1} className="h2"><Words text={t("findUs.heading")} /></h2></div>
        <Place />
        <figure className="store-photos" data-reveal="wipe">
          <span className="rv-photo"><img src={counter1200} srcSet={`${counter640} 640w, ${counter1200} 1200w`} sizes="(min-width: 640px) 50vw, 100vw" width={1200} height={800} alt="" loading="lazy" decoding="async" /></span>
          <span className="rv-photo"><img src={seats1200} srcSet={`${seats640} 640w, ${seats1200} 1200w`} sizes="(min-width: 640px) 50vw, 100vw" width={1200} height={800} alt="" loading="lazy" decoding="async" /></span>
          <figcaption>{t("store.caption")}</figcaption>
        </figure>
        <ul className="facts">
          {(location === null || address === null) && (
            <li className="fact" data-reveal="">
              <PinIcon />
              <div>
                <h3 className="fact-title">{t("findUs.address")}</h3>
                {address === null ? <p><span className="soon">{t("findUs.addressSoon")}</span></p> : <p>{say(address)}</p>}
              </div>
            </li>
          )}
          <li className="fact" data-reveal="">
            <ClockIcon />
            <div>
              <h3 className="fact-title">{t("hours.heading")}</h3>
              {location === null && <OpenStateLine />}
              {hours !== null && <HoursList hours={hours} />}
            </div>
          </li>
          {phone !== null && (
            <li className="fact" data-reveal="">
              <PhoneIcon />
              <div>
                <h3 className="fact-title">{t("findUs.phone")}</h3>
                <p><a className={TEXT_LINK} href={`tel:${phone}`}>{t("findUs.call", { phone: localPhone(phone) })}</a></p>
              </div>
            </li>
          )}
          <li className="fact" data-reveal="">
            <ChatIcon />
            <div>
              <h3 className="fact-title">{t("findUs.line")}</h3>
              {lineAccountId === null ? <p><span className="soon">{t("findUs.lineSoon")}</span></p> : <p data-owner-copy="">{lineAccountId}</p>}
              {lineAccountId !== null && __BUILD__ !== "test" && (
                <>
                  <p><a className="btn btn-primary" href={LINE_URL} target="_blank" rel="noreferrer">{t("store.line")}<OutIcon size={18} /></a></p>
                  <figure className="store-qr"><img src={lineQr} alt="" width={148} height={148} onError={(e) => { e.currentTarget.hidden = true; }} /><figcaption>{t("store.qr")}</figcaption></figure>
                </>
              )}
            </div>
          </li>
          {__BUILD__ !== "test" && lineAccountId !== null && (
            <li className="fact" data-reveal="">
              <OutIcon />
              <div>
                <h3 className="fact-title">{t("store.facebook")}</h3>
                <p><a className="btn btn-secondary" href={FACEBOOK_URL} target="_blank" rel="noreferrer">{t("store.facebook")}<OutIcon size={18} /></a></p>
              </div>
            </li>
          )}
        </ul>
      </div>
    </section>
  );
}
