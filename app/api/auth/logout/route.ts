import { NextRequest, NextResponse } from "next/server"
import { extractTokenFromRequest, revokeSession, clearSessionCookie } from "@/lib/auth"

export async function POST(req: NextRequest) {
  try {
    const token = extractTokenFromRequest(req)
    if (token) {
      await revokeSession(token)
    }
    const res = NextResponse.json({ success: true })
    clearSessionCookie(res)
    return res
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 })
  }
}
