import type { JSX } from "react";
import { useApp } from "../context.ts";
import { usePaused } from "../motion.ts";

/** While the shop's location is not known: no map of any kind, no tile, no pretend street (CONTRACTS 0.15 d). */
export function LocationSoon(): JSX.Element {
  const { t } = useApp();
  const paused = usePaused();
  return (
    <div className="soon-panel" data-state="location-soon" data-reveal="" data-loops={paused ? "off" : undefined}>
      <div className="soon-art" aria-hidden="true">
        <span className="soon-blob" />
        <span className="soon-pin-shadow" />
        <svg className="soon-pin" viewBox="0 0 64 84" width="64" height="84" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 9">
          <path d="M32 80S58 54 58 30a26 26 0 0 0-52 0c0 24 26 50 26 50z" /><circle cx="32" cy="30" r="9" />
        </svg>
      </div>
      <div className="soon-text">
        <p className="soon-title">{t("findUs.locationSoon")}</p>
        <p>{t("findUs.locationSoonDetail")}</p>
      </div>
    </div>
  );
}
