import type { EpochMs, LineDraft, Menu, Order } from "../../contracts/index.ts";
import type { Device } from "../device.ts";

/** Preview and test only: a final build has no club until a real backend replaces `store.ts` (CONTRACTS 0.16 a). */
export const CLUB_ON: boolean = __BUILD__ !== "final";

export type Status = "received" | "making" | "ready" | "pickedUp";
export interface Member { readonly phone: string; readonly name: string; readonly code: string; readonly stamps: readonly { readonly orderId: string; readonly n: number }[]; readonly claimed: number; readonly usedCode: string | null }
export interface ClubOrder { readonly orderId: string; readonly phone: string | null; readonly drinks: number; readonly status: Status | null; readonly readyAt: EpochMs | null; readonly at: EpochMs }
export interface ClubData {
  readonly v: 1; readonly me: string | null; readonly members: Readonly<Record<string, Member>>; readonly orders: Readonly<Record<string, ClubOrder>>;
  readonly usual: readonly LineDraft[] | null; readonly ref: string | null;
}
export interface Club {
  data(): ClubData;
  subscribe(f: () => void): () => void;
  refresh(): void;
  signIn(name: string, phone: string): "ok" | "badName" | "badPhone";
  signOut(): void;
  noteOrder(order: Order): void;
  /** False: the step back would take stamps that are already spent. */
  setStatus(id: string, status: Status): boolean;
  setReadyIn(id: string, minutes: number | null): void;
  claimFree(phone: string): boolean;
  inviteLink(): string | null;
  reorderUsual(menu: Menu, device: Device): { added: number; skipped: number };
}
