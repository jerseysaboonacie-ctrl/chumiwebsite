import { useState } from "react";
import type { JSX, Ref } from "react";

// The cutouts' own pixel sizes, so that the page keeps their room before they load and nothing shifts.
const SIZE: Readonly<Record<string, readonly [number, number]>> = {
  "assam-milk-tea.png": [206, 327], "craft-creamer-milk-tea.png": [191, 297], "craft-fresh-milk-tea.png": [190, 296], "craft-pure-tea.png": [184, 298],
  "dutch-chocolate-milk.png": [212, 340], "fruit-tea.png": [232, 388], "genmai-tea.png": [156, 244], "hojicha-latte.png": [173, 269], "lychee-tea.png": [340, 560],
  "matcha-latte.png": [178, 267], "pearl-lava-milk.png": [205, 337], "pink-milk.png": [203, 332], "topping-pudding.png": [374, 624],
};
export const pictureUrl = (file: string): string => `/img/${file}`;

/** A cropped menu picture (D-4). One that is missing or cannot be loaded shows nothing. The name is beside it, so alt is empty. */
export function Picture({ file, className, testId, eager = false, ref }: { readonly file: string | undefined; readonly className?: string; readonly testId?: string;
  /** In sight when the page opens: not loaded lazily. */ readonly eager?: boolean; readonly ref?: Ref<HTMLImageElement> }): JSX.Element | null {
  const [failed, setFailed] = useState<string | null>(null);
  if (file === undefined || failed === file) return null;
  const size = SIZE[file];
  return <img ref={ref} src={pictureUrl(file)} alt="" width={size?.[0]} height={size?.[1]} loading={eager ? "eager" : "lazy"} decoding="async" draggable={false}
    data-testid={testId} className={className} onError={() => { setFailed(file); }} />;
}
