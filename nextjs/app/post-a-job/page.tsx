"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import PostJob from "../../components/PostJob";
import { Job, PlanType } from "../../types";
import { useSupabaseAuth } from "../../components/Providers";
import { authFetch } from "../../lib/authFetch";
import { PLAN_PRICES } from "../../lib/plans";
import { employerStandardPrice } from "../../lib/employerOffer";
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
  const [foundingLoaded, setFoundingLoaded] = useState(false);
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

  // Ensure the admin-only $1 plan never leaks to non-admins via sessionStorage.
  // Price 0 is Start pack, not the $1 test plan.
  useEffect(() => {
    const isInternalPrice = selectedPlan.type === "Standard" && selectedPlan.price === 1;
    if (!isInternalPrice) return;
    if (!showTestPlan) {
      setSelectedPlan(
        foundingEligible
          ? { type: "Standard", price: 0 }
          : { type: "Standard", price: PLAN_PRICES.standard },
      );
      removePostingItem("cp_admin_internal_plan", owner);
    }
  }, [selectedPlan.price, selectedPlan.type, showTestPlan, foundingEligible, owner]);

  const hydratedOwner = useRef<string | null>(null);

  // Read the plan chosen on pricing before the default Standard is written back over it.
  useEffect(() => {
    if (authLoading) return;
    if (owner !== "guest") claimGuestPosting(owner);
    if (hydratedOwner.current !== owner) {
      const stored = getStoredPlan(owner);
      hydratedOwner.current = owner;
      if (stored?.type === "Elite Managed") {
        setSelectedPlan({ type: "Standard", price: PLAN_PRICES.standard });
      } else if (stored?.type) {
        setSelectedPlan(stored);
      }
      return;
    }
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
        setFoundingLoaded(true);
        return;
      }
      setFoundingLoaded(false);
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
      } finally {
        setFoundingLoaded(true);
      }
    };
    load();
  }, [accessToken, editJobId, profile?.email, router]);

  useEffect(() => {
    if (!foundingLoaded) return;
    if (selectedPlan.type === "Elite Managed") {
      setSelectedPlan({
        type: "Standard",
        price: employerStandardPrice({
          signedIn: Boolean(user),
          eligibilityKnown: true,
          eligible: foundingEligible,
          price: PLAN_PRICES.standard,
        }),
      });
      return;
    }
    if (selectedPlan.type !== "Standard") return;
    const next = employerStandardPrice({
      signedIn: Boolean(user),
      eligibilityKnown: true,
      eligible: foundingEligible,
      price: selectedPlan.price,
    });
    if (next !== selectedPlan.price) setSelectedPlan({ type: "Standard", price: next });
  }, [foundingLoaded, foundingEligible, selectedPlan.type, selectedPlan.price, user]);

  const handleJobSubmission = async (data: Job, meta?: { screenToken?: string | null }) => {
    if (submitting) return;
    setSubmitting(true);
    const useStartPack = Boolean(foundingEligible && selectedPlan.type === "Standard" && selectedPlan.price !== 1);
    const storagePlanPrice = useStartPack
      ? 0
      : Number.isFinite(selectedPlan.price)
        ? Math.max(0, Math.round(selectedPlan.price))
        : 79;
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
        await refreshProfile();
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
            await refreshProfile();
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
          setSubmitError("Start pack could not be applied. Choose a paid plan or try again.");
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
    <div className="cp-post-role pt-3 pb-8">
      <PostJob
        key={initialJob?.id || "new"}
        onComplete={handleJobSubmission}
        selectedPlan={selectedPlan}
        onUpgradePlan={(type, price) => {
          if (type === "Elite Managed") return;
          setSelectedPlan({ type, price });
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
  <Suspense fallback={<div className="py-24 text-center text-[#C4BED4] font-bold">Loading…</div>}>
    <PostJobPageInner />
  </Suspense>
);

export default PostJobPage;
