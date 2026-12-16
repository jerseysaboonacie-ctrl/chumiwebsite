import type { OrderingOff } from "./capabilities.ts";
import type { BuildError, LineError, OrderState } from "./order.ts";

export type Strings = Readonly<Record<string, string>>;
export type Translate = (key: string, params?: Readonly<Record<string, string>>) => string;
/** The fixed key families of CONTRACTS 11.1. All other keys come from src/content/strings.en.json (type StringKey in src/content). */
export type FixedStringKey =
  | `status.state.${OrderState}` | `checkout.error.${BuildError}` | `checkout.off.${OrderingOff}` | `item.error.${LineError["code"]}`;
