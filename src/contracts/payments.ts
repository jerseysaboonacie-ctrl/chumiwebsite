export type PromptPayError =
  | "bad_characters" | "bad_length" | "ambiguous" | "bad_amount" | "parse_failed" | "bad_crc" | "mismatch" | "render_failed";
export interface PromptPayTarget { readonly tag: "01" | "02" | "03"; readonly value: string }
export interface QrImage { readonly payload: string; readonly modules: readonly (readonly boolean[])[] }
export interface QrText {
  readonly checkNameAndAmount: string; readonly waitForShop: string; readonly cannotKnow: string; readonly sendSlip: string;
  readonly shopTotalWins: string; readonly save: string; readonly saveFailed: string; readonly orderedAt: string;
}
export interface PromptPayQrProps { readonly qr: QrImage; readonly accountName: string; readonly amount: string; readonly text: QrText }
