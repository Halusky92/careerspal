import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    showBanner: true,
    aiMatch: true,
  });
}
