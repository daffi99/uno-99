import fs from "fs"
import path from "path"
import crypto from "crypto"
import type { NextRequest, NextResponse } from "next/server"
import { supabase } from "@/lib/supabase"

export const OWNER_USER_ID = "u_daffi_admin"
export const SESSION_COOKIE_NAME = "uno_session"

export interface User {
  id: string
  email: string
  name: string
  role: "admin"
  avatar?: string
  passwordHash: string | null
  passwordInitialized: boolean
  createdAt: string
  updatedAt: string
}

export type SafeUser = Omit<User, "passwordHash">

export interface Session {
  token: string
  userId: string
  expiresAt: number
}

const DATA_DIR = path.join(process.cwd(), "data")
const USERS_FILE = path.join(DATA_DIR, "users.json")
const SESSIONS_FILE = path.join(DATA_DIR, "sessions.json")

// In-memory emergency fallback (only used if Supabase tables don't exist AND filesystem is read-only)
let memoryOwnerUser: User | null = null
let memorySessions: Session[] = []

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex")
  const derived = crypto.scryptSync(password, salt, 64).toString("hex")
  return `scrypt:${salt}:${derived}`
}

function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash) return false
  if (storedHash.startsWith("scrypt:")) {
    const [, salt, keyHex] = storedHash.split(":")
    if (!salt || !keyHex) return false
    const derived = crypto.scryptSync(password, salt, 64)
    const expected = Buffer.from(keyHex, "hex")
    if (derived.length !== expected.length) return false
    return crypto.timingSafeEqual(derived, expected)
  }
  // Legacy sha256 fallback
  const legacyHash = crypto.createHash("sha256").update(password + "uno99_salt").digest("hex")
  return legacyHash === storedHash
}

function isMissingTableError(error: any): boolean {
  const msg = String(error?.message || error?.details || "").toLowerCase()
  return (
    msg.includes("does not exist") ||
    msg.includes("could not find the table") ||
    msg.includes("schema cache") ||
    error?.code === "42P01" ||
    error?.code === "PGRST205"
  )
}

function defaultOwnerUser(existingAvatar?: string): User {
  const now = new Date().toISOString()
  return {
    id: OWNER_USER_ID,
    email: "daffiyashir@gmail.com",
    name: "Daffi",
    role: "admin",
    avatar: existingAvatar || undefined,
    passwordHash: null,
    passwordInitialized: false,
    createdAt: now,
    updatedAt: now,
  }
}

function toSafeUser(user: User): SafeUser {
  const { passwordHash, ...safe } = user
  return safe
}

function mapRowToUser(row: any): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: "admin",
    avatar: row.avatar || undefined,
    passwordHash: row.password_hash ?? null,
    passwordInitialized: Boolean(row.password_initialized && row.password_hash),
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || new Date().toISOString(),
  }
}

// --- Local JSON fallback helpers ---
function readLocalOwner(): User {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true })
    }
    if (fs.existsSync(USERS_FILE)) {
      const raw = fs.readFileSync(USERS_FILE, "utf-8")
      const parsed = JSON.parse(raw)
      const list: any[] = Array.isArray(parsed) ? parsed : []
      const existingOwner = list.find((u) => u.id === OWNER_USER_ID)
      if (existingOwner && typeof existingOwner.passwordInitialized === "boolean") {
        return {
          id: OWNER_USER_ID,
          email: existingOwner.email || "daffiyashir@gmail.com",
          name: existingOwner.name || "Daffi",
          role: "admin",
          avatar: existingOwner.avatar || undefined,
          passwordHash: existingOwner.passwordHash ?? null,
          passwordInitialized: Boolean(existingOwner.passwordInitialized && existingOwner.passwordHash),
          createdAt: existingOwner.createdAt || new Date().toISOString(),
          updatedAt: existingOwner.updatedAt || new Date().toISOString(),
        }
      }
      // Migrate legacy user (preserve uploaded base64 avatar if any, require initial password setup)
      const legacy = list[0]
      const preservedAvatar =
        legacy?.avatar && typeof legacy.avatar === "string" && legacy.avatar.startsWith("data:image/")
          ? legacy.avatar
          : undefined
      const migrated = defaultOwnerUser(preservedAvatar)
      writeLocalOwner(migrated)
      return migrated
    }
    const created = defaultOwnerUser()
    writeLocalOwner(created)
    return created
  } catch {
    if (!memoryOwnerUser) memoryOwnerUser = defaultOwnerUser()
    return memoryOwnerUser
  }
}

function writeLocalOwner(user: User) {
  memoryOwnerUser = user
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true })
    }
    fs.writeFileSync(USERS_FILE, JSON.stringify([user], null, 2))
  } catch {
    // Ignore read-only filesystem errors (e.g. serverless fallback)
  }
}

function readLocalSessions(): Session[] {
  try {
    if (!fs.existsSync(SESSIONS_FILE)) return memorySessions
    const raw = fs.readFileSync(SESSIONS_FILE, "utf-8")
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as Session[]) : []
  } catch {
    return memorySessions
  }
}

function writeLocalSessions(sessions: Session[]) {
  memorySessions = sessions
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true })
    }
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(sessions, null, 2))
  } catch {
    // Ignore read-only filesystem errors
  }
}

// --- Core Owner User Operations (Supabase primary -> local fallback) ---
export async function getOwnerUser(): Promise<{ user: User; storage: "supabase" | "local" }> {
  try {
    const { data, error } = await supabase
      .from("app_users")
      .select("*")
      .eq("id", OWNER_USER_ID)
      .maybeSingle()

    if (error) {
      if (isMissingTableError(error)) {
        return { user: readLocalOwner(), storage: "local" }
      }
      throw error
    }

    if (data) {
      return { user: mapRowToUser(data), storage: "supabase" }
    }

    // Table exists but owner row not seeded yet -> seed single admin Daffi
    const seeded = defaultOwnerUser()
    const { data: inserted, error: insertErr } = await supabase
      .from("app_users")
      .insert({
        id: seeded.id,
        name: seeded.name,
        email: seeded.email,
        role: seeded.role,
        avatar: seeded.avatar || null,
        password_hash: null,
        password_initialized: false,
      })
      .select("*")
      .single()

    if (insertErr || !inserted) {
      return { user: readLocalOwner(), storage: "local" }
    }
    return { user: mapRowToUser(inserted), storage: "supabase" }
  } catch {
    return { user: readLocalOwner(), storage: "local" }
  }
}

async function saveOwnerUser(user: User, storage: "supabase" | "local"): Promise<User> {
  const updated: User = { ...user, updatedAt: new Date().toISOString() }
  if (storage === "supabase") {
    const { data, error } = await supabase
      .from("app_users")
      .update({
        name: updated.name,
        email: updated.email,
        role: "admin",
        avatar: updated.avatar || null,
        password_hash: updated.passwordHash,
        password_initialized: updated.passwordInitialized,
        updated_at: updated.updatedAt,
      })
      .eq("id", OWNER_USER_ID)
      .select("*")
      .single()

    if (!error && data) {
      return mapRowToUser(data)
    }
  }
  writeLocalOwner(updated)
  return updated
}

// 1. Public auth status (does Daffi need initial password setup?)
export async function getAuthStatus(): Promise<{
  needsInitialSetup: boolean
  owner: { name: string; role: "admin"; avatar?: string }
  storage: "supabase" | "local"
}> {
  const { user, storage } = await getOwnerUser()
  return {
    needsInitialSetup: !user.passwordInitialized || !user.passwordHash,
    owner: {
      name: user.name,
      role: user.role,
      avatar: user.avatar,
    },
    storage,
  }
}

// 2. First-time Initial Password Setup (ONLY allowed once, strictly for Daffi)
export async function setupInitialPassword(password: string): Promise<{ user?: SafeUser; error?: string }> {
  if (!password || password.length < 6) {
    return { error: "Password minimal 6 karakter." }
  }

  const { user, storage } = await getOwnerUser()
  if (user.passwordInitialized && user.passwordHash) {
    return { error: "Password awal sudah pernah dibuat. Silakan login menggunakan password Anda." }
  }

  const saved = await saveOwnerUser(
    {
      ...user,
      passwordHash: hashPassword(password),
      passwordInitialized: true,
    },
    storage
  )
  return { user: toSafeUser(saved) }
}

// 3. Login (Strictly tied to Daffi's single admin account)
export async function authenticateOwner(
  password: string,
  identifier?: string
): Promise<{ user?: SafeUser; needsInitialSetup?: boolean; error?: string }> {
  const { user } = await getOwnerUser()

  if (!user.passwordInitialized || !user.passwordHash) {
    return {
      needsInitialSetup: true,
      error: "Password awal belum dibuat. Silakan buat password pertama kali terlebih dahulu.",
    }
  }

  // If an identifier was supplied, ensure it matches Daffi (never allow other accounts)
  if (identifier && identifier.trim()) {
    const clean = identifier.trim().toLowerCase()
    const matchesOwner =
      clean === user.name.toLowerCase() ||
      clean === user.email.toLowerCase() ||
      clean === "daffi" ||
      clean === "daffi yashir" ||
      clean === "daffiyashir"
    if (!matchesOwner) {
      return { error: "Akses ditolak. Aplikasi ini hanya untuk akun Daffi." }
    }
  }

  if (!verifyPassword(password, user.passwordHash)) {
    return { error: "Password salah. Coba lagi." }
  }

  return { user: toSafeUser(user) }
}

// 4. Create Session (30-day option, Supabase primary -> local fallback)
export async function createSession(userId: string, remember30Days: boolean = true): Promise<Session> {
  const token = `sess_${crypto.randomBytes(28).toString("hex")}`
  const durationMs = remember30Days ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000
  const expiresAt = Date.now() + durationMs

  const newSession: Session = { token, userId, expiresAt }

  try {
    // Cleanup expired sessions & insert new one in Supabase
    await supabase.from("app_sessions").delete().lt("expires_at", Date.now())
    const { error } = await supabase.from("app_sessions").insert({
      token,
      user_id: userId,
      expires_at: expiresAt,
    })
    if (!error) {
      return newSession
    }
    if (!isMissingTableError(error)) {
      console.error("Supabase createSession error:", error)
    }
  } catch {
    // Fall back to local sessions
  }

  const activeSessions = readLocalSessions().filter((s) => s.expiresAt > Date.now())
  activeSessions.push(newSession)
  writeLocalSessions(activeSessions)
  return newSession
}

// 5. Read User by Session Token
export async function getUserByToken(token: string): Promise<SafeUser | null> {
  if (!token) return null

  try {
    const { data: sess, error } = await supabase
      .from("app_sessions")
      .select("*")
      .eq("token", token)
      .gt("expires_at", Date.now())
      .maybeSingle()

    if (!error) {
      if (!sess || sess.user_id !== OWNER_USER_ID) return null
      const { user } = await getOwnerUser()
      if (!user.passwordInitialized) return null
      return toSafeUser(user)
    }
    if (!isMissingTableError(error)) {
      console.error("Supabase getUserByToken error:", error)
    }
  } catch {
    // Fall back to local sessions
  }

  const sessions = readLocalSessions()
  const session = sessions.find((s) => s.token === token && s.expiresAt > Date.now())
  if (!session || session.userId !== OWNER_USER_ID) return null

  const { user } = await getOwnerUser()
  if (!user.passwordInitialized) return null
  return toSafeUser(user)
}

// 6. Update Profile / Avatar / Password (for Daffi)
export async function updateOwnerProfile(data: {
  name?: string
  email?: string
  currentPassword?: string
  newPassword?: string
  avatar?: string
}): Promise<{ user?: SafeUser; error?: string }> {
  const { user, storage } = await getOwnerUser()

  if (data.newPassword) {
    if (data.newPassword.length < 6) {
      return { error: "Password baru minimal 6 karakter." }
    }
    if (!data.currentPassword) {
      return { error: "Masukkan password saat ini untuk mengganti password." }
    }
    if (!verifyPassword(data.currentPassword, user.passwordHash)) {
      return { error: "Password saat ini salah." }
    }
    user.passwordHash = hashPassword(data.newPassword)
    user.passwordInitialized = true
  }

  if (data.name !== undefined && data.name.trim()) {
    user.name = data.name.trim()
  }

  if (data.email !== undefined && data.email.trim()) {
    user.email = data.email.trim().toLowerCase()
  }

  if (data.avatar !== undefined) {
    user.avatar = data.avatar.trim() || undefined
  }

  const saved = await saveOwnerUser(user, storage)
  return { user: toSafeUser(saved) }
}

// 7. Revoke Session (Logout)
export async function revokeSession(token: string): Promise<void> {
  if (!token) return
  try {
    const { error } = await supabase.from("app_sessions").delete().eq("token", token)
    if (!error) return
  } catch {
    // Fall back to local sessions
  }
  const sessions = readLocalSessions()
  writeLocalSessions(sessions.filter((s) => s.token !== token))
}

// --- Request & Cookie helpers ---
export function extractTokenFromRequest(req: NextRequest): string | null {
  const authHeader = req.headers.get("authorization")
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice(7).trim()
    if (bearer) return bearer
  }
  const cookieToken = req.cookies.get(SESSION_COOKIE_NAME)?.value
  if (cookieToken) return cookieToken
  return null
}

export async function requireAuthenticatedUser(req: NextRequest): Promise<SafeUser | null> {
  const token = extractTokenFromRequest(req)
  if (!token) return null
  return getUserByToken(token)
}

export function setSessionCookie(res: NextResponse, token: string, expiresAt: number) {
  const maxAgeSeconds = Math.max(60, Math.floor((expiresAt - Date.now()) / 1000))
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  })
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  })
}
