import { NextResponse } from "next/server"

// Registration is permanently disabled — this personal workspace is locked to Daffi's single admin account
export async function POST() {
  return NextResponse.json(
    { error: "Registrasi dinonaktifkan. Aplikasi ini hanya untuk akun Daffi." },
    { status: 403 }
  )
}
