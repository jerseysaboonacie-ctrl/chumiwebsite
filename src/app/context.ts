import { createContext, use } from "react";
import type { Bilingual, Capabilities, Content, EpochMs, Lang, Satang } from "../contracts/index.ts";
import type { StringKey } from "../content/index.ts";
import type { Device, DeviceData } from "./device.ts";
import type { Fx } from "./fx.ts";
import type { GoOptions } from "./router.ts";

export type T = (key: StringKey, params?: Readonly<Record<string, string>>) => string;

export interface AppState {
  readonly content: Content; readonly caps: Capabilities; readonly now: EpochMs;
  readonly lang: Lang; readonly t: T; readonly say: (b: Bilingual) => string; readonly money: (s: Satang) => string;
  /** The shop's name, or the neutral placeholder. */
  readonly shopName: string;
  /** False: "menu coming soon", and no price anywhere (CONTRACTS 2.8). */
  readonly menuShown: boolean;
  readonly device: Device; readonly data: DeviceData;
  readonly navigate: (path: string, o?: GoOptions) => void;
  /** Leaves the open layer for the page under it (CONTRACTS 0.15 a). */
  readonly closeLayer: () => void;
  /** Passing things: the toast and the flying cups. */
  readonly fx: Fx;
}
export const AppContext = createContext<AppState | null>(null);
export function useApp(): AppState {
  const a = use(AppContext);
  if (!a) throw new Error("app: no context");
  return a;
}
