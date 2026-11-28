import { NextRequest, NextResponse } from "next/server"
import { authenticateOwner, createSession, setSessionCookie } from "@/lib/auth"

export async function POST(req: NextRequest) {
  try {
    const { email, password, remember30Days } = await req.json()

    if (!password) {
      return NextResponse.json({ error: "Password wajib diisi." }, { status: 400 })
    }

    const { user, needsInitialSetup, error } = await authenticateOwner(password, email)
    if (error || !user) {
      return NextResponse.json(
        { error: error || "Authentication failed", needsInitialSetup: Boolean(needsInitialSetup) },
        { status: needsInitialSetup ? 403 : 401 }
      )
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
