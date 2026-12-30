import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../../lib/supabaseAdmin";
import { getSupabaseProfile } from "../../../../../lib/supabaseServerAuth";
import { canReadCandidateResume } from "../../../../../lib/peopleAccess";
import { loadCandidateDirectoryActor } from "../../../../../lib/peopleAccessDb";
import { isProfileVisibility } from "../../../../../lib/profileVisibility";

function attachmentName(name: string) {
  const cleaned = name.replace(/[\r\n"]/g, "").replace(/[/\\]/g, "").trim() || "resume";
  return cleaned.slice(0, 120);
}

/** An authorized employer downloads the résumé with no extra charge. The profile still has to be visible to them. */
export async function GET(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  if (!token || !supabaseAdmin) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("id, profile_visibility")
    .eq("profile_share_token", token)
    .maybeSingle();
  if (error || !data) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const visibility = isProfileVisibility(data.profile_visibility) ? data.profile_visibility : "private";
  if (visibility === "private") {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const auth = await getSupabaseProfile(request);
  const isOwner = auth?.profile?.id === data.id;
  const actor = await loadCandidateDirectoryActor({
    profileId: auth?.profile?.id,
    role: auth?.profile?.role,
  });
  const allowed = canReadCandidateResume({ isOwner, actor });
  if (visibility === "employers" && !allowed) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  if (!allowed) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const file = await supabaseAdmin
    .from("files")
    .select("name, mime_type, url")
    .eq("user_id", data.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const row = file.data;
  const url = row?.url || "";
  const comma = url.indexOf(",");
  if (!row || comma < 0) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const bytes = Uint8Array.from(Buffer.from(url.slice(comma + 1), "base64"));
  const filename = attachmentName(row.name || "resume");
  return new NextResponse(bytes, {
    headers: {
      "Content-Type": row.mime_type || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
