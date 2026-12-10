"use client";

import { useActionState, useEffect, useState } from "react";

import { sendContentRelease } from "@/actions/admin";
import type { SendContentReleaseState } from "@/actions/admin/states";
import { buttonClassName } from "@/components/Button";
import { useLanguage } from "@/components/LanguageProvider";
import { StatusNotice } from "@/components/StatusNotice";
import { AdminErrorDisclosure } from "@/features/admin/components/AdminErrorDisclosure";
import {
  getAllowedContentReleaseTransitions,
  type ContentReleaseRow,
} from "@/features/communications/lib/releases";

const sendContentReleaseFormCopy = {
  en: {
    alreadySent: "This release is already marked as sent.",
    approveFirst: "Approve the draft before queueing it for subscribers.",
    beingDelivered:
      "This release is currently being delivered in the background.",
    partiallyFailed:
      "One or more locale broadcasts failed. Retrying will only process pending or failed targets—already accepted broadcasts will not be re-sent.",
    queued:
      "This release is queued for background delivery. You can resume the worker if it stalls.",
    queue: "Queue release send",
    queueing: "Queueing release...",
    recover: "Recover stalled delivery",
    recovering: "Recovering delivery...",
    resume: "Resume queued delivery",
    resuming: "Resuming release...",
    retry: "Retry failed targets",
    retrying: "Queueing retry...",
    staleSending:
      "Background delivery started more than 15 minutes ago without completing. You can safely recover stalled targets without re-sending accepted broadcasts.",
  },
  nl: {
    alreadySent: "Deze release is al gemarkeerd als verzonden.",
    approveFirst:
      "Keur het concept goed voordat u het voor abonnees in de wachtrij zet.",
    beingDelivered: "Deze release wordt momenteel op de achtergrond bezorgd.",
    partiallyFailed:
      "Een of meer taalbroadcasts zijn mislukt. Opnieuw proberen verwerkt alleen wachtende of mislukte doelen—reeds geaccepteerde broadcasts worden niet opnieuw verzonden.",
    queued:
      "Deze release staat in de wachtrij voor achtergrondbezorging. U kunt de worker hervatten als die vastloopt.",
    queue: "Releaseverzending in wachtrij zetten",
    queueing: "Release wordt in de wachtrij gezet...",
    recover: "Vastgelopen bezorging herstellen",
    recovering: "Bezorging wordt hersteld...",
    resume: "Wachtrijbezorging hervatten",
    resuming: "Release wordt hervat...",
    retry: "Mislukte doelen opnieuw proberen",
    retrying: "Nieuwe poging wordt in wachtrij gezet...",
    staleSending:
      "De achtergrondbezorging is meer dan 15 minuten geleden gestart zonder af te ronden. U kunt vastgelopen doelen veilig herstellen zonder geaccepteerde broadcasts opnieuw te verzenden.",
  },
} as const;

export function SendContentReleaseForm({
  deliveryStartedAt = null,
  releaseId,
  status,
}: {
  deliveryStartedAt?: ContentReleaseRow["delivery_started_at"];
  releaseId: string;
  status: ContentReleaseRow["status"];
}) {
  const { language } = useLanguage();
  const copy = sendContentReleaseFormCopy[language];
  const [state, formAction, isPending] = useActionState<
    SendContentReleaseState | null,
    FormData
  >(sendContentRelease, null);
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    if (status !== "sending") {
      return;
    }

    const timer = setTimeout(() => {
      setNowMs(Date.now());
    }, 0);

    return () => {
      clearTimeout(timer);
    };
  }, [deliveryStartedAt, status]);

  const transitions = getAllowedContentReleaseTransitions(
    {
      delivery_started_at: deliveryStartedAt,
      status,
    },
    nowMs,
  );

  if (transitions.deliveryAction === "sent") {
    return (
      <StatusNotice tone="success" align="left">
        {copy.alreadySent}
      </StatusNotice>
    );
  }

  if (transitions.deliveryAction === "in_flight") {
    return (
      <StatusNotice tone="info" align="left">
        {copy.beingDelivered}
      </StatusNotice>
    );
  }

  if (transitions.deliveryAction === "approve_first") {
    return (
      <StatusNotice tone="info" align="left">
        {copy.approveFirst}
      </StatusNotice>
    );
  }

  let noticeCopy: string | null = null;
  let noticeTone: "error" | "info" = "info";
  let idleButtonLabel: string = copy.queue;
  let pendingButtonLabel: string = copy.queueing;

  if (transitions.deliveryAction === "resume_queued") {
    noticeCopy = copy.queued;
    idleButtonLabel = copy.resume;
    pendingButtonLabel = copy.resuming;
  } else if (transitions.deliveryAction === "retry_failed_targets") {
    noticeCopy = copy.partiallyFailed;
    noticeTone = "error";
    idleButtonLabel = copy.retry;
    pendingButtonLabel = copy.retrying;
  } else if (transitions.deliveryAction === "recover_stale_sending") {
    noticeCopy = copy.staleSending;
    idleButtonLabel = copy.recover;
    pendingButtonLabel = copy.recovering;
  }

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="release_id" value={releaseId} />

      {noticeCopy ? (
        <StatusNotice tone={noticeTone} align="left">
          {noticeCopy}
        </StatusNotice>
      ) : null}

      <button
        type="submit"
        className={buttonClassName({ className: "px-6" })}
        disabled={isPending}
      >
        {isPending ? pendingButtonLabel : idleButtonLabel}
      </button>

      {state?.message && state.success ? (
        <StatusNotice tone="success" align="left">
          {state.message}
        </StatusNotice>
      ) : null}

      {state?.message && !state.success ? (
        <AdminErrorDisclosure language={language} message={state.message} />
      ) : null}
    </form>
  );
}
