export type Handoff =
  | { readonly kind: "line"; readonly url: string; readonly text: string }
  | { readonly kind: "copy"; readonly text: string; readonly reason: "not_configured" | "desktop" };
export interface HandoffDevice { readonly userAgent: string; readonly maxTouchPoints: number }
