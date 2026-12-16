import { useEffect, useRef } from "react";
import type { JSX, PointerEvent } from "react";
import { canRun, loadBoba } from "../boba/load.ts";
import type { BobaModule } from "../boba/load.ts";
import type { Recipe } from "../boba/recipes.ts";

type Stage = Exclude<Awaited<ReturnType<BobaModule["acquire"]>>, "busy">;

/**
 * The real-time cup over the builder's still picture (PLAN-STAGE2 5). The picture stays under it, and takes over on any failure.
 * `live` is told when the first 3D frame is drawn, and when it is gone again.
 */
export function CupStage({ recipe, done, live }: { readonly recipe: Recipe; readonly done: boolean; readonly live: (on: boolean) => void }): JSX.Element {
  const host = useRef<HTMLDivElement | null>(null);
  const stage = useRef<Stage>(null);
  const latest = useRef(recipe), tell = useRef(live), was = useRef(false);

  useEffect(() => { latest.current = recipe; tell.current = live; });

  useEffect(() => {
    const h = host.current;
    const first = latest.current;
    if (!h || !canRun()) return;
    let dead = false, drawn = false;
    void loadBoba().then((m) => m.acquire(h, first, {
      builder: true,
      onLost: () => { tell.current(false); },
      onFrame: () => { if (!drawn) { drawn = true; tell.current(true); } },
    })).then((s) => { const mine = typeof s === "string" ? null : s; if (dead) mine?.release(); else stage.current = mine; }).catch(() => { tell.current(false); });
    return () => { dead = true; stage.current?.release(); stage.current = null; tell.current(false); };
  }, []);

  useEffect(() => { stage.current?.setRecipe(recipe, true); }, [recipe]);
  useEffect(() => { if (done && !was.current) stage.current?.nudge(); was.current = done; }, [done]);

  // Horizontal drag turns the cup, up to 60 degrees either way; letting go springs it back. Vertical drags still scroll the sheet.
  const from = useRef<number | null>(null);
  const down = (e: PointerEvent<HTMLDivElement>): void => { from.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent<HTMLDivElement>): void => { if (from.current !== null) stage.current?.turn((e.clientX - from.current) * 0.35); };
  const up = (): void => { from.current = null; stage.current?.turn(null); };
  return <div ref={host} className="cupstage" aria-hidden="true" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />;
}
