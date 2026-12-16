/** A box on the screen, in viewport pixels. */
export interface Box { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
export const boxOf = (e: Element): Box => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };

export interface Flight {
  readonly id: number;
  /** To the builder's stage (PLAN-UI 4 row 10) or to the cart button (row 17). */
  readonly to: "stage" | "cart";
  readonly file: string; readonly from: Box;
}
export interface FxState {
  /** Counts the drinks added in this visit; each change shows the toast again. */
  readonly added: number;
  /** Counts the cups that have landed in the cart; each change bounces the badge. */
  readonly landed: number;
  readonly flight: Flight | null;
}

/** Things that pass: the toast after "add to cart" and the two cup flights. Nothing here is needed for the site to work. */
export class Fx {
  #state: FxState = { added: 0, landed: 0, flight: null };
  #n = 0;
  readonly #listeners = new Set<() => void>();
  readonly subscribe = (f: () => void): (() => void) => { this.#listeners.add(f); return () => { this.#listeners.delete(f); }; };
  readonly state = (): FxState => this.#state;
  #set(next: Partial<FxState>): void { this.#state = { ...this.#state, ...next }; for (const f of this.#listeners) f(); }

  /** A drink was added: the toast, and the cup's flight when there is a cup and motion is allowed. */
  added(cup: { readonly file: string; readonly from: Box } | null): void {
    this.#set({ added: this.#state.added + 1, flight: cup ? { id: ++this.#n, to: "cart", ...cup } : this.#state.flight, landed: cup ? this.#state.landed : this.#state.landed + 1 });
  }
  /** A card was tapped: its cup grows into the builder. */
  toStage(file: string, from: Box): void { this.#set({ flight: { id: ++this.#n, to: "stage", file, from } }); }
  landed(id: number): void {
    const f = this.#state.flight;
    if (!f || f.id !== id) return;
    this.#set({ flight: null, landed: f.to === "cart" ? this.#state.landed + 1 : this.#state.landed });
  }
  /** The builder has closed: a cup on its way to it has nowhere to land. One on its way to the cart flies on. */
  cancelToStage(): void { if (this.#state.flight?.to === "stage") this.#set({ flight: null }); }
}
