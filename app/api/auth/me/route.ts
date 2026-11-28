import { NextRequest, NextResponse } from "next/server"
import { requireAuthenticatedUser, updateOwnerProfile } from "@/lib/auth"

export const dynamic = "force-dynamic"

// Read current user (from Bearer token or HttpOnly session cookie)
export async function GET(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser(req)
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    return NextResponse.json({ user })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 })
  }
}

// Update Daffi profile / avatar / password
export async function PUT(req: NextRequest) {
  try {
    const currentUser = await requireAuthenticatedUser(req)
    if (!currentUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await req.json()
    const { user, error } = await updateOwnerProfile(body)

    if (error || !user) {
      return NextResponse.json({ error: error || "Failed to update profile" }, { status: 400 })
    }

    return NextResponse.json({ user })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 })
  }
}

// Owner account deletion is disabled in single-account personal mode
export async function DELETE() {
  return NextResponse.json(
    { error: "Akun utama Daffi tidak dapat dihapus." },
    { status: 403 }
  )
}
