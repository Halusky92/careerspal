import { NextResponse } from "next/server";
import { decideSelfServeRole } from "../../../lib/accountRole";
import { supabaseAdmin } from "../../../lib/supabaseAdmin";
import { getSupabaseProfile } from "../../../lib/supabaseServerAuth";
import { hasPostedEmployerJob } from "../../../lib/postedJob";

export async function GET(request: Request) {
  const auth = await getSupabaseProfile(request);
  if (!auth?.profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }

  const profile = auth.profile;
  let extraRes = await supabaseAdmin
    .from("profiles")
    .select("headline, bio, hobbies, profile_visibility, profile_share_token, newsletter_opt_in, stripe_subscription_status, stripe_customer_id, board_premium_until")
    .eq("id", profile.id)
    .maybeSingle();
  if (extraRes.error) {
    extraRes = await supabaseAdmin
      .from("profiles")
      .select("headline, bio, hobbies, profile_visibility, profile_share_token")
      .eq("id", profile.id)
      .maybeSingle();
  }
  const extras = extraRes.error ? null : extraRes.data;

  let compassAnswers = "";
  const compassRes = await supabaseAdmin.from("profiles").select("compass_answers").eq("id", profile.id).maybeSingle();
  if (!compassRes.error) {
    compassAnswers = (compassRes.data as { compass_answers?: string | null } | null)?.compass_answers || "";
  }

  const user = {
    name: profile.full_name,
    email: profile.email,
    image: profile.avatar_url,
    role: profile.role,
    isOnboarded: profile.is_onboarded,
    compassAnswers,
    headline: (extras as { headline?: string | null } | null)?.headline || "",
    bio: (extras as { bio?: string | null } | null)?.bio || "",
    hobbies: (extras as { hobbies?: string | null } | null)?.hobbies || "",
    visibility: (extras as { profile_visibility?: string | null } | null)?.profile_visibility || "private",
    shareToken: (extras as { profile_share_token?: string | null } | null)?.profile_share_token || "",
    newsletterOptIn: Boolean((extras as { newsletter_opt_in?: boolean | null } | null)?.newsletter_opt_in),
    subscriptionStatus: (extras as { stripe_subscription_status?: string | null } | null)?.stripe_subscription_status || "",
    hasStripeCustomer: Boolean((extras as { stripe_customer_id?: string | null } | null)?.stripe_customer_id),
    premiumUntil: (extras as { board_premium_until?: string | null } | null)?.board_premium_until || "",
    hasPostedJob: await hasPostedEmployerJob(profile.id),
    createdAt: null,
  };

  return NextResponse.json({ user });
}

export async function PATCH(request: Request) {
  const auth = await getSupabaseProfile(request);
  if (!auth?.profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }

  const body = (await request.json()) as {
    name?: string;
    image?: string;
    role?: string;
    headline?: string;
    bio?: string;
    hobbies?: string;
    visibility?: string;
    newsletterOptIn?: boolean;
    compassAnswers?: string;
  };

  let nextRole: string | undefined;
  if (body.role) {
    const decision = decideSelfServeRole({
      currentRole: auth.profile.role,
      requestedRole: body.role,
    });
    if (!decision.ok && decision.status === 400) {
      return NextResponse.json({ error: decision.error }, { status: 400 });
    }
    if (decision.ok && !decision.unchanged) nextRole = decision.role;
  }

  const updates: Record<string, string | boolean | null | undefined> = {
    full_name: body.name?.trim() || undefined,
    avatar_url: body.image?.trim() || undefined,
    role: nextRole,
    is_onboarded: body.name ? true : undefined,
  };
  if (typeof body.headline === "string") updates.headline = body.headline.trim().slice(0, 120);
  if (typeof body.bio === "string") updates.bio = body.bio.trim().slice(0, 800);
  if (typeof body.hobbies === "string") updates.hobbies = body.hobbies.trim().slice(0, 200);
  if (typeof body.newsletterOptIn === "boolean") updates.newsletter_opt_in = body.newsletterOptIn;
  if (body.visibility === "private" || body.visibility === "employers" || body.visibility === "link") {
    updates.profile_visibility = body.visibility;
    if (body.visibility !== "private") {
      const { data: current } = await supabaseAdmin
        .from("profiles")
        .select("profile_share_token")
        .eq("id", auth.profile.id)
        .maybeSingle();
      if (!(current as { profile_share_token?: string | null } | null)?.profile_share_token) {
        updates.profile_share_token = crypto.randomUUID();
      }
    }
  }

  if (typeof body.compassAnswers === "string") {
    const compassUpdate = await supabaseAdmin
      .from("profiles")
      .update({ compass_answers: body.compassAnswers.slice(0, 8000) })
      .eq("id", auth.profile.id);
    if (compassUpdate.error) {
      return NextResponse.json({ error: "Could not save Compass answers." }, { status: 500 });
    }
    const compassOnly =
      body.name == null &&
      body.image == null &&
      body.role == null &&
      body.headline == null &&
      body.bio == null &&
      body.hobbies == null &&
      body.visibility == null &&
      typeof body.newsletterOptIn !== "boolean";
    if (compassOnly) return NextResponse.json({ ok: true });
  }

  const extraSelect =
    "full_name, email, avatar_url, role, is_onboarded, headline, bio, hobbies, profile_visibility, profile_share_token";
  let { data: updatedProfile, error } = await supabaseAdmin
    .from("profiles")
    .update(updates)
    .eq("id", auth.profile.id)
    .select(extraSelect)
    .single();
  if (error) {
    const {
      headline: _h,
      bio: _b,
      hobbies: _ho,
      profile_visibility: _v,
      profile_share_token: _t,
      ...withoutExtras
    } = updates;
    const retry = await supabaseAdmin
      .from("profiles")
      .update(withoutExtras)
      .eq("id", auth.profile.id)
      .select("full_name, email, avatar_url, role, is_onboarded")
      .single();
    updatedProfile = retry.data as typeof updatedProfile;
  }

  const updated = updatedProfile
    ? {
        name: updatedProfile.full_name,
        email: updatedProfile.email,
        image: updatedProfile.avatar_url,
        role: updatedProfile.role,
        isOnboarded: updatedProfile.is_onboarded,
        headline: (updatedProfile as { headline?: string | null }).headline || "",
        bio: (updatedProfile as { bio?: string | null }).bio || "",
        hobbies: (updatedProfile as { hobbies?: string | null }).hobbies || "",
        visibility: (updatedProfile as { profile_visibility?: string | null }).profile_visibility || "private",
        shareToken: (updatedProfile as { profile_share_token?: string | null }).profile_share_token || "",
      }
    : null;

  return NextResponse.json({ user: updated });
}
