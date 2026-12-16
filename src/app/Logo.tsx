import { useState } from "react";
import type { JSX } from "react";
import fullUrl from "./assets/logo-full.png";
import headUrl from "./assets/logo-head.png";
import { useApp } from "./context.ts";

/** The owner's drawn logo. If the picture cannot be loaded, the shop's name stands in as text. */
export function Logo({ kind }: { readonly kind: "head" | "full" }): JSX.Element {
  const { shopName } = useApp();
  const [failed, setFailed] = useState(false);
  const url = kind === "head" ? headUrl : fullUrl;
  // The probe image only reports a failed load; the footer shows the picture as a white mask.
  const probe = <img src={url} alt="" hidden={kind === "full"} className="logo-img" onError={() => { setFailed(true); }} />;
  if (failed) return <span className="logo-text">{shopName}</span>;
  return (
    <>
      <span className="sr">{shopName}</span>
      {kind === "head" ? probe : <><span className="logo-white" style={{ maskImage: `url(${url})`, WebkitMaskImage: `url(${url})` }} />{probe}</>}
    </>
  );
}
