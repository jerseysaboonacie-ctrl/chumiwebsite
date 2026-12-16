import { AnimatePresence, m } from "motion/react";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { JSX } from "react";
import { useApp } from "./context.ts";
import { CheckIcon } from "./icons.tsx";
import { EASE_OUT, OWN_CLOCK, S } from "./motion.ts";
import { Go } from "./ui.tsx";

const STAY_MS = 4000;

/** After "add to cart": what happened, and the next step. It waits while the pointer or the focus is on it. */
export function Toast({ covered }: { /** A layer is open: its own bar is at the bottom, and the toast must not lie on it. */ readonly covered: boolean }): JSX.Element {
  const { fx, t } = useApp();
  const { added } = useSyncExternalStore(fx.subscribe, fx.state);
  const [seen, setSeen] = useState(0);
  const [held, setHeld] = useState(false);
  const shown = added > seen && !covered;
  if (covered && seen !== added) setSeen(added);
  useEffect(() => {
    if (!shown || held) return;
    const timer = window.setTimeout(() => { setSeen(added); }, STAY_MS);
    return () => { window.clearTimeout(timer); };
  }, [shown, held, added]);
  return (
    <div className="toast-wrap">
      <div role="status" onPointerEnter={() => { setHeld(true); }} onPointerLeave={() => { setHeld(false); }} onFocus={() => { setHeld(true); }} onBlur={() => { setHeld(false); }}>
        <AnimatePresence>
          {shown && (
            <m.div key={added} className="toast" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0, transition: { duration: S.base, ease: EASE_OUT } }} exit={{ opacity: 0, y: 8, transition: { duration: 0.16, ease: EASE_OUT } }} {...OWN_CLOCK}>
              <CheckIcon size={20} />
              <span>{t("item.added")}</span>
              <Go to="/cart" className="btn btn-accent" onGo={() => { setSeen(added); setHeld(false); }}>{t("item.goToCart")}</Go>
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
