import { NextRequest, NextResponse } from "next/server"
import { getAuthStatus, requireAuthenticatedUser } from "@/lib/auth"

export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  try {
    const [status, user] = await Promise.all([
      getAuthStatus(),
      requireAuthenticatedUser(req),
    ])
    return NextResponse.json({
      ...status,
      user: user || null,
    })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 })
  }
}
