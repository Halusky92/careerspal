import { NextResponse } from "next/server";
import { decideSelfServeRole } from "../../../../lib/accountRole";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { getSupabaseProfile } from "../../../../lib/supabaseServerAuth";

export async function PATCH(request: Request) {
  const auth = await getSupabaseProfile(request);
  if (!auth?.profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }

  const body = (await request.json()) as { role?: string };
  const decision = decideSelfServeRole({
    currentRole: auth.profile.role,
    requestedRole: body.role,
  });
  if (!decision.ok) {
    return NextResponse.json({ error: decision.error, role: decision.role }, { status: decision.status });
  }
  if (decision.unchanged) {
    return NextResponse.json({ role: decision.role });
  }

  const { data: updated } = await supabaseAdmin
    .from("profiles")
    .update({ role: decision.role })
    .eq("id", auth.profile.id)
    .select("role")
    .single();

  if (!updated) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  return NextResponse.json({ role: updated.role });
}
