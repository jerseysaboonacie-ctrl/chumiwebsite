import { useState } from "react";
import type { JSX, ReactNode } from "react";
import { TEST_IDS } from "../../contracts/index.ts";
import { club } from "../club/useClub.ts";
import { CLUB_ON } from "../club/types.ts";
import { useApp } from "../context.ts";
import { Words } from "../Reveal.tsx";
import { ERROR, NOTICE, PRIMARY, SECONDARY } from "../ui.tsx";

const Part = ({ heading, children }: { readonly heading: string; readonly children: ReactNode }): JSX.Element => (
  <section className="privacy-part" data-reveal=""><h3 className="h3">{heading}</h3><div>{children}</div></section>
);

function ClearData(): JSX.Element {
  const { device, t } = useApp();
  const [step, setStep] = useState<"idle" | "asking" | "done" | "failed">("idle");
  const clear = (): void => {
    setStep(device.clear() ? "done" : "failed");
    if (CLUB_ON) club.refresh();
  };
  return (
    <section className="privacy-part" data-reveal="" aria-labelledby="clear-heading">
      <h3 id="clear-heading" className="h3">{t("privacy.clearHeading")}</h3>
      <div className="clear">
        <p>{t("privacy.clearExplain")}</p>
        {step === "asking" ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" data-testid={TEST_IDS.clearConfirm} className={PRIMARY} onClick={clear}>{t("privacy.clearConfirm")}</button>
            <button type="button" autoFocus className={SECONDARY} onClick={() => { setStep("idle"); }}>{t("privacy.clearCancel")}</button>
          </div>
        ) : <button type="button" data-testid={TEST_IDS.clearData} className={SECONDARY} onClick={() => { setStep("asking"); }}>{t("privacy.clear")}</button>}
        <div role="status">
          {step === "done" && <p className={NOTICE}>{t("privacy.clearDone")}</p>}
          {step === "failed" && <p className={`${NOTICE} ${ERROR}`}>{t("privacy.clearFailed")}</p>}
        </div>
      </div>
    </section>
  );
}

/** Every part is open: nothing of the notice is behind a tap (PLAN-UI 2). */
export function Privacy(): JSX.Element {
  const { content, t } = useApp();
  const { contact, noticeApprovedOn } = content.shop.privacy;
  return (
    <section className="section" data-section="privacy" data-band="">
      <div className="wrap">
        <div className="section-head" data-reveal="head">
          <h2 tabIndex={-1} className="h2"><Words text={t("privacy.heading")} /></h2>
          <p className="muted">{noticeApprovedOn === null ? t("privacy.draft") : t("privacy.approvedOn", { date: noticeApprovedOn })}</p>
        </div>
        <div className="privacy">
          <Part heading={t("privacy.deviceHeading")}><p>{t("privacy.device")}</p></Part>
          <Part heading={t("privacy.keepHeading")}><p>{t("privacy.keep")}</p></Part>
          <Part heading={t("privacy.sendHeading")}><p>{t("privacy.send")}</p></Part>
          <Part heading={t("privacy.otherHeading")}><p>{t("privacy.other")}</p><p>{t("privacy.noTracking")}</p></Part>
          <Part heading={t("privacy.locationHeading")}><p>{t("privacy.location")}</p></Part>
          <Part heading={t("privacy.contactHeading")}>{contact === null ? <p><span className="soon">{t("privacy.contactSoon")}</span></p> : <p data-owner-copy="">{t("privacy.contact", { contact })}</p>}</Part>
          {CLUB_ON && <Part heading={t("nav.club")}><p>{t("privacy.club")}</p></Part>}
          <ClearData />
        </div>
      </div>
    </section>
  );
}
