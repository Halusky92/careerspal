"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import PostJob from "../../components/PostJob";
import { Job, PlanType } from "../../types";
import { useSupabaseAuth } from "../../components/Providers";
import { authFetch } from "../../lib/authFetch";
import { PLAN_PRICES } from "../../lib/plans";
import type { StartPackStatus } from "../../lib/founding";
import type { ListingScreenIssue } from "../../components/PostJob";
import {
  claimGuestPosting,
  postingOwnerKey,
  readPostingItem,
  removePostingItem,
  writePostingItem,
} from "../../lib/postingSession";
import { employerCanEditListingContent, LISTING_LOCKED_MESSAGE } from "../../lib/listingLock";

const PLAN_KEY = "cp_selected_plan";

const getStoredPlan = (owner: string) => {
  if (typeof window === "undefined") return null;
  try {
    const raw = readPostingItem(PLAN_KEY, owner);
    return raw ? (JSON.parse(raw) as { type: PlanType; price: number }) : null;
  } catch {
    return null;
  }
};

const PostJobPageInner = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editJobId = searchParams.get("jobId");
  const wantTestPlan = searchParams.get("test") === "1";
  const { user, profile, accessToken, loading: authLoading, refreshProfile } = useSupabaseAuth();
  const owner = postingOwnerKey(user?.id, profile?.email);
  const [foundingEligible, setFoundingEligible] = useState(false);
  const [foundingStatus, setFoundingStatus] = useState<StartPackStatus | null>(null);
  const [initialJob, setInitialJob] = useState<Partial<Job> | undefined>(undefined);
  const [selectedPlan, setSelectedPlan] = useState<{ type: PlanType; price: number }>({
    type: "Standard",
    price: PLAN_PRICES.standard,
  });
  const [showTestPlan, setShowTestPlan] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitIssues, setSubmitIssues] = useState<ListingScreenIssue[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const applyFounding = (data: StartPackStatus) => {
    setFoundingStatus(data);
    setFoundingEligible(Boolean(data.eligible));
  };

  // The $1 plan is the admin Stripe test. It is not a public price.
  useEffect(() => {
    const isInternalPrice = selectedPlan.type === "Standard" && selectedPlan.price === 1;
    if (!isInternalPrice) return;
    if (!showTestPlan) {
      setSelectedPlan({ type: "Standard", price: PLAN_PRICES.standard });
      removePostingItem("cp_admin_internal_plan", owner);
    }
  }, [selectedPlan.price, selectedPlan.type, showTestPlan, owner]);

  const hydratedOwner = useRef<string | null>(null);
  const planFromPricing = useRef(false);

  // Read the plan chosen on pricing before the default Standard is written back over it.
  useEffect(() => {
    if (authLoading) return;
    if (owner !== "guest") claimGuestPosting(owner);
    if (hydratedOwner.current !== owner) {
      const stored = getStoredPlan(owner);
      hydratedOwner.current = owner;
      if (
        stored &&
        stored.price !== 0 &&
        (stored.type === "Standard" || stored.type === "Featured Pro" || stored.type === "Elite Managed")
      ) {
        planFromPricing.current = true;
        const price =
          stored.type === "Elite Managed"
            ? PLAN_PRICES.elite
            : stored.type === "Featured Pro"
              ? PLAN_PRICES.pro
              : stored.price === PLAN_PRICES.test
                ? PLAN_PRICES.test
                : PLAN_PRICES.standard;
        setSelectedPlan({ type: stored.type, price });
      }
      return;
    }
    if (!planFromPricing.current) return;
    writePostingItem(PLAN_KEY, owner, JSON.stringify(selectedPlan));
    removePostingItem("cp_test_plan_price", owner);
    if (showTestPlan && selectedPlan.type === "Standard" && selectedPlan.price === 1) {
      writePostingItem("cp_admin_internal_plan", owner, "1");
    } else {
      removePostingItem("cp_admin_internal_plan", owner);
    }
  }, [selectedPlan, showTestPlan, owner, authLoading]);

  useEffect(() => {
    const checkTestPlanAccess = async () => {
      if (!accessToken) {
        setShowTestPlan(false);
        return;
      }
      try {
        const response = await authFetch("/api/admin/test-plan-access", {}, accessToken);
        if (!response.ok) {
          setShowTestPlan(false);
          return;
        }
        const data = (await response.json()) as { allowed?: boolean };
        const allowed = Boolean(data.allowed);
        setShowTestPlan(allowed);
        if (allowed && wantTestPlan) {
          setSelectedPlan({ type: "Standard", price: 1 });
        }
      } catch {
        setShowTestPlan(false);
      }
    };
    checkTestPlanAccess();
  }, [accessToken, profile?.role, wantTestPlan]);

  useEffect(() => {
    const load = async () => {
      if (!accessToken) {
        setFoundingEligible(false);
        setFoundingStatus(null);
        return;
      }
      try {
        const foundingRes = await authFetch("/api/employer/founding", {}, accessToken);
        if (foundingRes.ok) {
          applyFounding((await foundingRes.json()) as StartPackStatus);
        } else {
          setFoundingEligible(false);
          setFoundingStatus(null);
        }
        if (editJobId) {
          const jobRes = await authFetch(`/api/employer/jobs/${editJobId}`, {}, accessToken);
          if (jobRes.ok) {
            const data = (await jobRes.json()) as { job?: Job };
            if (data.job && employerCanEditListingContent(data.job.status)) {
              setInitialJob(data.job);
            } else if (data.job) {
              setSubmitError(LISTING_LOCKED_MESSAGE);
              router.replace("/post-a-job");
            }
          }
        }
      } catch {
        setFoundingEligible(false);
      }
    };
    load();
  }, [accessToken, editJobId, profile?.email, router]);

  useEffect(() => {
    if (authLoading) return;
    if (editJobId) {
      if (!accessToken) {
        router.replace(`/auth?role=employer&from=${encodeURIComponent(`/post-a-job?jobId=${editJobId}`)}`);
      }
      return;
    }
    if (!planFromPricing.current) {
      removePostingItem(PLAN_KEY, owner);
      router.replace("/pricing");
      return;
    }
    if (!accessToken) {
      router.replace(`/auth?role=employer&from=${encodeURIComponent("/post-a-job")}`);
    }
  }, [authLoading, accessToken, editJobId, owner, router]);

  const handleJobSubmission = async (data: Job, meta?: { screenToken?: string | null }) => {
    if (submitting) return;
    setSubmitting(true);
    const storagePlanPrice =
      selectedPlan.price === PLAN_PRICES.test
        ? PLAN_PRICES.test
        : selectedPlan.type === "Elite Managed"
          ? PLAN_PRICES.elite
          : selectedPlan.type === "Featured Pro"
            ? PLAN_PRICES.pro
            : PLAN_PRICES.standard;
    const finalJobData = { ...data, plan: selectedPlan, planType: selectedPlan.type, status: "draft" };
    writePostingItem("cp_pending_job", owner, JSON.stringify(finalJobData));
    if (meta?.screenToken) writePostingItem("cp_screen_token", owner, meta.screenToken);

    setSubmitError("");
    setSubmitIssues([]);
    if (authLoading || !accessToken) {
      setSubmitting(false);
      router.push(`/auth?role=employer&from=${encodeURIComponent("/post-a-job")}`);
      return;
    }

    const role = profile?.role || null;
    const roleOk = role === "employer" || role === "admin";
    if (!roleOk) {
      try {
        const roleResp = await authFetch(
          "/api/account/role",
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ role: "employer" }),
          },
          accessToken,
        );
        if (!roleResp.ok) {
          setSubmitting(false);
          router.push(`/auth?role=employer&from=${encodeURIComponent("/post-a-job")}`);
          return;
        }
        await refreshProfile();
      } catch {
        setSubmitting(false);
        router.push(`/auth?role=employer&from=${encodeURIComponent("/post-a-job")}`);
        return;
      }
    }

    try {
      if (!accessToken) throw new Error("Missing auth");
      const draftId = editJobId || readPostingItem("cp_pending_job_id", owner);
      const patchBody = {
        title: finalJobData.title,
        description: finalJobData.description,
        location: finalJobData.location,
        remotePolicy: finalJobData.remotePolicy,
        type: finalJobData.type,
        salary: finalJobData.salary,
        applyUrl: finalJobData.applyUrl,
        company: finalJobData.company,
        companyWebsite: finalJobData.companyWebsite,
        keywords: finalJobData.keywords,
        tools: finalJobData.tools,
        tags: finalJobData.tags,
        planType: selectedPlan.type,
      };
      let payload: { job?: Job; claimRequired?: boolean; error?: string } = {};
      if (editJobId) {
        const update = await authFetch(
          `/api/employer/jobs/${editJobId}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(patchBody),
          },
          accessToken,
        );
        if (update.ok) {
          const updated = (await update.json().catch(() => ({}))) as { job?: Job };
          const savedType = updated.job?.plan?.type || updated.job?.planType;
          if (savedType && savedType !== selectedPlan.type) {
            setSubmitError("The listing is still on the previous plan. Choose the plan again and pay.");
            setSubmitting(false);
            return;
          }
          payload = { job: { ...(finalJobData as Job), ...(updated.job || {}), id: editJobId } };
        } else {
          const updatePayload = (await update.json().catch(() => ({}))) as { error?: string; locked?: boolean };
          setSubmitError(updatePayload.error || (updatePayload.locked ? LISTING_LOCKED_MESSAGE : "Could not update the listing."));
          setSubmitting(false);
          return;
        }
      }
      if (draftId && !editJobId) {
        const update = await authFetch(
          `/api/employer/jobs/${draftId}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(patchBody),
          },
          accessToken,
        );
        if (update.ok) {
          const updated = (await update.json().catch(() => ({}))) as { job?: Job };
          const savedType = updated.job?.plan?.type || updated.job?.planType;
          if (savedType && savedType !== selectedPlan.type) {
            setSubmitError("The listing is still on the previous plan. Choose the plan again and pay.");
            setSubmitting(false);
            return;
          }
          payload = { job: { ...(finalJobData as Job), ...(updated.job || {}), id: draftId } };
        }
      }
      if (!payload.job?.id) {
        const response = await authFetch(
          "/api/employer/jobs",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...finalJobData,
              plan: { ...selectedPlan, price: storagePlanPrice },
              planPrice: storagePlanPrice,
              adminInternalPlan: showTestPlan && selectedPlan.type === "Standard" && selectedPlan.price === 1,
            }),
          },
          accessToken,
        );
        payload = (await response.json()) as { job?: Job; claimRequired?: boolean; error?: string };
        if (!response.ok && !payload.job?.id) {
          setSubmitError(payload.error || "Could not create the listing.");
          setSubmitting(false);
          return;
        }
      }
      if (payload.claimRequired) {
        router.push("/dashboard/employer");
        return;
      }
        if (payload.job?.id) {
        writePostingItem("cp_pending_job_id", owner, payload.job.id);
        if (useStartPack) {
          const submit = await authFetch(
            `/api/employer/jobs/${payload.job.id}/submit`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ screenToken: meta?.screenToken || null }),
            },
            accessToken,
          );
          const submitPayload = (await submit.json().catch(() => ({}))) as {
            error?: string;
            checkoutRequired?: boolean;
            issues?: ListingScreenIssue[];
            slug?: string;
            status?: string;
            jobId?: string;
          };
          if (submit.ok) {
            removePostingItem("cp_draft_post", owner);
            router.push("/dashboard/employer");
            return;
          }
          if (!submitPayload.checkoutRequired) {
            setSubmitIssues(submitPayload.issues || []);
            setSubmitError(submitPayload.error || "This listing does not meet the board bar yet.");
            setSubmitting(false);
            return;
          }
        }
        if (storagePlanPrice === 0) {
          setSubmitError("This listing has no price. Choose a plan and try again.");
          setSubmitting(false);
          return;
        }
        router.push(`/checkout?jobId=${payload.job.id}`);
        return;
      }
      setSubmitError(payload.error || "Could not create the listing.");
      setSubmitting(false);
      return;
    } catch {
      setSubmitError("Could not create the listing. Try again.");
      setSubmitting(false);
      return;
    }
  };

  return (
    <div className="pt-3 pb-8">
      <PostJob
        key={initialJob?.id || "new"}
        onComplete={handleJobSubmission}
        selectedPlan={selectedPlan}
        onUpgradePlan={(type, price) => {
          const catalog =
            type === "Elite Managed"
              ? PLAN_PRICES.elite
              : type === "Featured Pro"
                ? PLAN_PRICES.pro
                : price === PLAN_PRICES.test
                  ? PLAN_PRICES.test
                  : PLAN_PRICES.standard;
          setSelectedPlan({ type, price: catalog });
        }}
        showTestPlan={showTestPlan}
        foundingEligible={foundingEligible}
        foundingStatus={foundingStatus}
        onCompanyForFounding={async (company) => {
          if (!accessToken) return;
          const foundingRes = await authFetch(
            `/api/employer/founding?company=${encodeURIComponent(company)}`,
            {},
            accessToken,
          );
          if (foundingRes.ok) applyFounding((await foundingRes.json()) as StartPackStatus);
        }}
        initialJob={initialJob}
        submitting={submitting}
        submitError={submitError}
        submitIssues={submitIssues}
      />
    </div>
  );
};

const PostJobPage = () => (
  <Suspense fallback={<div className="py-24 text-center text-slate-500 font-bold">Loading…</div>}>
    <PostJobPageInner />
  </Suspense>
);

export default PostJobPage;
