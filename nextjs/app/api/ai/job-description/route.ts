import { NextResponse } from "next/server";

export const runtime = "nodejs";

// No product screen calls this. Leaving the model attached would be an open Gemini route.
export async function POST() {
  return NextResponse.json({ error: "Not found." }, { status: 404 });
}
