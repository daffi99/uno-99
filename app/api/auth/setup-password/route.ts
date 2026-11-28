import { NextRequest, NextResponse } from "next/server"
import { setupInitialPassword, createSession, setSessionCookie } from "@/lib/auth"

export async function POST(req: NextRequest) {
  try {
    const { password, remember30Days } = await req.json()

    if (!password || typeof password !== "string") {
      return NextResponse.json({ error: "Password wajib diisi." }, { status: 400 })
    }

    const { user, error } = await setupInitialPassword(password)
    if (error || !user) {
      return NextResponse.json({ error: error || "Gagal membuat password awal." }, { status: 403 })
    }

    const { session, error: sessionErr } = await createSession(user.id, remember30Days ?? true)
    if (sessionErr || !session) {
      return NextResponse.json({ error: sessionErr || "Gagal membuat sesi login." }, { status: 500 })
    }
    const res = NextResponse.json({
      user,
      token: session.token,
      expiresAt: session.expiresAt,
    })
    setSessionCookie(res, session.token, session.expiresAt)
    return res
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 })
  }
}
