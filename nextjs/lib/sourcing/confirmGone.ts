import { applyPageHasListingContent, applyPageLooksGenericOrSoftGone, applyProbeFromPage, wrapperApplyConfirmsGone } from "../jobs/applyGone";
import { applyProbeFromFetchError, applyProbeFromStatus, probeApplyUrl } from "../jobs/applyLinkHealth";
import { fetchAshbyJobBoard } from "./connectors/ashby";
import { fetchGreenhouseJobDetail } from "./connectors/greenhouse";
import { fetchLeverPosting } from "./connectors/lever";
import { fetchSmartRecruitersPosting } from "./connectors/smartrecruiters";
import { fetchWorkableJobDetail } from "./connectors/workable";
import {
  atsIdsMatch,
  atsTokensMatch,
  canonicalAtsJobUrl,
  parseApplyAtsIdentity,
  type AtsIdentity,
} from "./atsIdentity";

export type GoneCheck = {
  close: boolean;
  reason: string;
};

function temporaryReason(message: string) {
  return /\b(429|500|502|503|504|timeout|aborted|etimedout|econnreset|fetch failed|rate limit)\b/i.test(message);
}

function goneStatus(message: string) {
  return /\((404|410)\)/.test(message);
}

async function readApplyPage(url: string, timeoutMs = 10000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { "user-agent": "CareersPalBoard/1.0" },
      redirect: "follow",
      signal: controller.signal,
    });
    const text = (await response.text()).slice(0, 250000);
    return { status: response.status, finalUrl: response.url || url, text };
  } finally {
    clearTimeout(timeout);
  }
}

async function atsDetailState(identity: AtsIdentity): Promise<"live" | "gone" | "temporary"> {
  const token = (identity.token || "").trim();
  const jobId = (identity.jobId || "").trim();
  if (!token || !jobId) return "temporary";
  try {
    if (identity.provider === "greenhouse") {
      const numeric = Number(jobId);
      if (!Number.isFinite(numeric)) return "temporary";
      await fetchGreenhouseJobDetail(token, numeric);
      return "live";
    }
    if (identity.provider === "lever") {
      await fetchLeverPosting(token, jobId);
      return "live";
    }
    if (identity.provider === "smartrecruiters") {
      const posting = await fetchSmartRecruitersPosting(token, jobId);
      if (posting.active === false) return "gone";
      return "live";
    }
    if (identity.provider === "workable") {
      const detail = await fetchWorkableJobDetail(token, jobId);
      return detail ? "live" : "gone";
    }
    if (identity.provider === "ashby") {
      const jobs = await fetchAshbyJobBoard(token);
      return jobs.some((job) => atsIdsMatch(job.id, jobId)) ? "live" : "gone";
    }
    return "temporary";
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error || "");
    if (goneStatus(message)) return "gone";
    if (temporaryReason(message) || /failed \(4(01|03|08)\)/.test(message)) return "temporary";
    return "temporary";
  }
}

async function applyState(identity: AtsIdentity, atsGone: boolean): Promise<"live" | "gone" | "temporary"> {
  const stored = identity.applyUrl;
  try {
    const page = await readApplyPage(stored);
    const probe = applyProbeFromPage({ status: page.status, finalUrl: page.finalUrl, text: page.text });
    if (probe && /temporary|status 5/.test(probe.reason)) return "temporary";
    if (probe?.dead) return "gone";
    if (wrapperApplyConfirmsGone({ storedUrl: stored, finalUrl: page.finalUrl, jobId: identity.jobId, atsGone })) {
      return "gone";
    }
    if (atsGone && applyPageLooksGenericOrSoftGone({ finalUrl: page.finalUrl, text: page.text, jobId: identity.jobId })) {
      return "gone";
    }
    if (applyPageHasListingContent({ text: page.text, jobId: identity.jobId })) {
      return "live";
    }
    if (identity.wrapper && atsGone) {
      const canonical = canonicalAtsJobUrl(identity);
      if (canonical && canonical !== stored) {
        const canonicalProbe = await probeApplyUrl(canonical);
        if (/temporary|status 5/.test(canonicalProbe.reason)) return "temporary";
        if (canonicalProbe.dead) return "gone";
        const canonicalPage = await readApplyPage(canonical);
        if (wrapperApplyConfirmsGone({
          storedUrl: canonical,
          finalUrl: canonicalPage.finalUrl,
          jobId: identity.jobId,
          atsGone,
        })) {
          return "gone";
        }
        if (atsGone && applyPageLooksGenericOrSoftGone({
          finalUrl: canonicalPage.finalUrl,
          text: canonicalPage.text,
          jobId: identity.jobId,
        })) {
          return "gone";
        }
        if (applyPageHasListingContent({ text: canonicalPage.text, jobId: identity.jobId })) {
          return "live";
        }
        const canonicalStatus = applyProbeFromStatus(canonicalPage.status);
        if (canonicalStatus && /temporary|status 5/.test(canonicalStatus.reason)) return "temporary";
        if (canonicalStatus?.dead) return "gone";
      }
    }
    return "live";
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error || "");
    const probe = applyProbeFromFetchError(message);
    if (probe.dead) return "gone";
    return "temporary";
  }
}

/** Close only when ATS id, stored apply URL, and the original posting all confirm the role is gone. */
export async function confirmListingGone(args: {
  applyUrl?: string | null;
  storedAtsId?: string | null;
  sourceType?: string | null;
  boardToken?: string | null;
  liveIds?: ReadonlySet<string>;
}): Promise<GoneCheck> {
  const applyUrl = (args.applyUrl || "").trim();
  if (!applyUrl || applyUrl === "#") return { close: false, reason: "missing_apply_url" };

  const identity = parseApplyAtsIdentity(applyUrl, {
    provider: args.sourceType,
    token: args.boardToken,
    jobId: args.storedAtsId,
  });
  if (!identity) return { close: false, reason: "unparsed_apply_url" };
  if (!identity.token && args.boardToken) identity.token = String(args.boardToken).trim();
  if (args.storedAtsId && identity.jobId && !atsIdsMatch(args.storedAtsId, identity.jobId)) {
    return { close: false, reason: "ats_id_mismatch" };
  }
  if (args.boardToken && identity.token && !atsTokensMatch(identity.token, args.boardToken)) {
    if (!identity.wrapper) return { close: false, reason: "ats_token_mismatch" };
    identity.token = String(args.boardToken).trim();
  }

  const liveIds = args.liveIds;
  const listed = Boolean(
    liveIds && [...liveIds].some((id) => atsIdsMatch(id, identity.jobId)),
  );
  if (listed) return { close: false, reason: "still_on_board" };

  const ats = liveIds && identity.provider === "ashby" ? "gone" : await atsDetailState(identity);
  if (ats === "temporary") return { close: false, reason: "ats_temporary" };
  if (ats === "live") return { close: false, reason: "original_live" };

  const apply = await applyState(identity, true);
  if (apply === "temporary") return { close: false, reason: "apply_temporary" };
  if (apply === "live") return { close: false, reason: "apply_live" };

  return { close: true, reason: "confirmed_gone" };
}
