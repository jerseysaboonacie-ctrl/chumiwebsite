import type { JSX } from "react";
import type { OrderLine } from "../contracts/index.ts";
import { useApp } from "./context.ts";

/** The kind and the choices of one line, without its name and price. */
export function Lines({ line }: { readonly line: OrderLine }): JSX.Element | null {
  const { say, t, money } = useApp();
  if (line.variantLabel === null && line.selections.length === 0) return null;
  return (
    <ul className="t-small muted">
      {line.variantLabel && <li>{say(line.variantLabel)}</li>}
      {line.selections.map((s) => (
        <li key={s.groupId}>
          {say(s.groupLabel)}{": "}
          {s.options.map((o) => say(o.label) + (o.deltaSatang > 0 ? ` (${t("item.delta", { amount: money(o.deltaSatang) })})` : "")).join(", ")}
        </li>
      ))}
    </ul>
  );
}
