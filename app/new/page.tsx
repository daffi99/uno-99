"use client"

import React, { useState, useEffect, useMemo, useRef } from "react"
import Link from "next/link"
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Plus,
  Search,
  Settings,
  ListTodo,
  UserCheck,
  Clock,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Loader2,
  Repeat,
  Info,
  User,
  LogOut,
  Palette,
  Tag,
  Check,
  Eye,
  EyeOff,
  ShieldCheck,
  Lock,
  Mail,
  Camera,
  AlertTriangle,
  CalendarX,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { DatePicker } from "@/components/date-picker"

interface Task {
  id: string
  title: string
  description: string | null
  start_date: string
  end_date: string
  status: string
  priority: "low" | "medium" | "high"
  recurring: "no" | "daily" | "weekly" | "monthly"
  start_time?: string | null
  end_time?: string | null
  created_at?: string
  updated_at?: string
  type?: string
  due_date?: string
}

const CHECKLISTS = [
  {
    key: "reel",
    label: "Checklist for reel",
    platforms: ["Facebook", "Instagram", "TikTok", "YouTube", "LinkedIn", "Threads"],
  },
  {
    key: "image",
    label: "Checklist for image",
    platforms: ["Facebook", "Instagram", "LinkedIn", "Google Business", "Threads"],
  },
]

// Fixed grid column definition to guarantee 100% equal and fixed day column widths
const GRID_TEMPLATE = "56px repeat(7, minmax(140px, 1fr))"

// Deterministic slots for card loading skeleton shimmer
const SKELETON_SLOTS: Record<string, number[]> = {
  "09:00": [0, 2, 4], // Mon, Wed, Fri
  "10:00": [1, 3],    // Tue, Thu
  "11:00": [0, 2],    // Mon, Wed
  "13:00": [0, 3],    // Mon, Thu
  "14:00": [1, 4],    // Tue, Fri
  "15:00": [2, 3],    // Wed, Thu
  "16:00": [0, 4],    // Mon, Fri
  "17:00": [1, 2],    // Tue, Wed
}

// Unified Morning (09:00 - 11:00) & Afternoon (13:00 - 17:00) time slots
const MORNING_TIME_SLOTS = [
  { slot: "09:00", label: "09:00", timeText: "09:00AM - 10:00AM" },
  { slot: "10:00", label: "10:00", timeText: "10:00AM - 11:00AM" },
  { slot: "11:00", label: "11:00", timeText: "11:00AM - 12:00PM" },
]

const AFTERNOON_TIME_SLOTS = [
  { slot: "13:00", label: "13:00", timeText: "01:00PM - 02:00PM" },
  { slot: "14:00", label: "14:00", timeText: "02:00PM - 03:00PM" },
  { slot: "15:00", label: "15:00", timeText: "03:00PM - 04:00PM" },
  { slot: "16:00", label: "16:00", timeText: "04:00PM - 05:00PM" },
  { slot: "17:00", label: "17:00", timeText: "05:00PM - 06:00PM" },
]

const REMAINING_TIME_SLOTS = [...MORNING_TIME_SLOTS, ...AFTERNOON_TIME_SLOTS]

const MORNING_SLOTS = ["09:00", "10:00", "11:00"]
const AFTERNOON_SLOTS = ["13:00", "14:00", "15:00", "16:00", "17:00"]
const ALL_SLOTS = [...MORNING_SLOTS, ...AFTERNOON_SLOTS]

function getTaskOccupiedSlots(startTime: string, endTime?: string | null): string[] {
  const rawStart = startTime === "12:00" ? "13:00" : (startTime || "10:00")
  const normStart = ALL_SLOTS.includes(rawStart) ? rawStart : "10:00"
  const isMorning = MORNING_SLOTS.includes(normStart)
  const allowedSlots = isMorning ? MORNING_SLOTS : AFTERNOON_SLOTS

  const startIdx = allowedSlots.indexOf(normStart)
  if (startIdx === -1) {
    return [normStart]
  }

  const normEnd = !endTime || endTime === "12:00" ? normStart : endTime
  const endIdx = allowedSlots.indexOf(normEnd)
  if (endIdx === -1 || endIdx < startIdx) {
    return [normStart]
  }

  return allowedSlots.slice(startIdx, endIdx + 1)
}

function getDateRangeStrings(startDate: string, endDate: string): string[] {
  const dates: string[] = []
  if (!startDate) return dates
  const effectiveEnd = endDate && endDate >= startDate ? endDate : startDate
  const [sy, sm, sd] = startDate.split("-").map(Number)
  const [ey, em, ed] = effectiveEnd.split("-").map(Number)
  const startUtc = Date.UTC(sy, sm - 1, sd)
  const endUtc = Date.UTC(ey, em - 1, ed)
  const totalDays = Math.min(60, Math.round((endUtc - startUtc) / (1000 * 60 * 60 * 24)))
  for (let i = 0; i <= totalDays; i++) {
    const dt = new Date(startUtc + i * 24 * 60 * 60 * 1000)
    const y = dt.getUTCFullYear()
    const m = String(dt.getUTCMonth() + 1).padStart(2, "0")
    const d = String(dt.getUTCDate()).padStart(2, "0")
    dates.push(`${y}-${m}-${d}`)
  }
  return dates
}

interface PlacedMultiDayItem {
  task: Task
  session: "morning" | "afternoon"
  startCol: number
  endCol: number
  colSpan: number
  startRowIdx: number
  rowSpan: number
  startTime: string
  endTime: string
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  let cleanHex = hex.replace("#", "").trim()
  if (cleanHex.length === 3) {
    cleanHex = cleanHex.split("").map((c) => c + c).join("")
  }
  if (cleanHex.length !== 6) {
    return { h: 210, s: 15, l: 50 }
  }

  const r = parseInt(cleanHex.slice(0, 2), 16) / 255
  const g = parseInt(cleanHex.slice(2, 4), 16) / 255
  const b = parseInt(cleanHex.slice(4, 6), 16) / 255

  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  let h = 0
  let s = 0
  const l = (max + min) / 2

  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0)
        break
      case g:
        h = (b - r) / d + 2
        break
      case b:
        h = (r - g) / d + 4
        break
    }
    h /= 6
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  }
}

function getCardTheme(status: string, statusHex?: string) {
  let hex = statusHex
  if (!hex && status) {
    const s = status.toLowerCase()
    if (s.includes("done") || s.includes("complete")) hex = "#0bc144"
    else if (s.includes("skipped")) hex = "#7ed321"
    else if (s.includes("pending")) hex = "#ec4899"
    else if (s.includes("holiday")) hex = "#3d3d3b"
    else if (s.includes("wait") && s.includes("asset")) hex = "#f1ca1c"
    else if (s.includes("wait") && s.includes("confirm")) hex = "#a78bfa"
    else if (s.includes("wait") && s.includes("approval")) hex = "#ef4444"
    else hex = "#6366f1"
  }

  const { h, s } = hexToHsl(hex || "#6366f1")
  const isYellow = h >= 35 && h <= 68
  const bgL = isYellow ? 93 : 95
  const borderL = isYellow ? 78 : 82
  const textL = isYellow ? 15 : 16
  const subtextL = isYellow ? 28 : 32

  const effectiveS = s < 10 ? s : Math.min(Math.max(s, 60), 85)

  return {
    bg: "",
    border: "",
    text: "",
    subtext: "",
    cardStyle: {
      backgroundColor: `hsl(${h}, ${effectiveS}%, ${bgL}%)`,
      borderColor: `hsl(${h}, ${Math.min(effectiveS, 75)}%, ${borderL}%)`,
    },
    textStyle: {
      color: `hsl(${h}, ${Math.min(effectiveS, 90)}%, ${textL}%)`,
    },
    subtextStyle: {
      color: `hsl(${h}, ${Math.min(effectiveS, 70)}%, ${subtextL}%)`,
    },
    badgeBg: hex || "#6366f1",
  }
}

function getGradientForStatus(status: string) {
  const s = status.toLowerCase()
  if (s.includes("done") || s.includes("complete")) {
    return "from-[#34d399] via-[#6ee7b7] to-[#d1fae5]"
  }
  if (s.includes("progress") || s.includes("follow") || s.includes("revision")) {
    return "from-[#fb923c] via-[#fdba74] to-[#ffedd5]"
  }
  if (s.includes("meet") || s.includes("confirm")) {
    return "from-[#818cf8] via-[#a5b4fc] to-[#e0e7ff]"
  }
  if (s.includes("post") || s.includes("render") || s.includes("finalize")) {
    return "from-[#c084fc] via-[#e879f9] to-[#fae8ff]"
  }
  if (s.includes("wait") || s.includes("approval") || s.includes("next day")) {
    return "from-[#f87171] via-[#fca5a5] to-[#fee2e2]"
  }
  if (s.includes("holiday")) {
    return "from-[#9ca3af] via-[#d1d5db] to-[#f3f4f6]"
  }
  if (s.includes("skipped")) {
    return "from-[#a3e635] via-[#bef264] to-[#ecfccb]"
  }
  return "from-[#6366f1] via-[#818cf8] to-[#c7d2fe]"
}

function isTaskSkipped(task?: { status?: string | null } | null): boolean {
  if (!task || !task.status) return false
  const s = task.status.toLowerCase().trim()
  return s === "skipped" || s.includes("skipped")
}

function compressAndResizeImage(file: File, maxSize: number = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement("canvas")
        const width = img.width
        const height = img.height

        const minDim = Math.min(width, height)
        const startX = (width - minDim) / 2
        const startY = (height - minDim) / 2

        canvas.width = maxSize
        canvas.height = maxSize
        const ctx = canvas.getContext("2d")
        if (!ctx) {
          resolve(e.target?.result as string)
          return
        }

        ctx.drawImage(img, startX, startY, minDim, minDim, 0, 0, maxSize, maxSize)
        const dataUrl = canvas.toDataURL("image/jpeg", 0.85)
        resolve(dataUrl)
      }
      img.onerror = () => reject(new Error("Failed to load image"))
      img.src = e.target?.result as string
    }
    reader.onerror = () => reject(new Error("Failed to read file"))
    reader.readAsDataURL(file)
  })
}

function formatDate(date: Date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

function getWeekStart(date: Date) {
  const start = new Date(date)
  const day = start.getDay()
  const diff = start.getDate() - day + (day === 0 ? -6 : 1) // Monday start
  start.setDate(diff)
  return start
}

function getWeekDays(startDate: Date) {
  const days = []
  const start = getWeekStart(startDate)
  for (let i = 0; i < 7; i++) {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    days.push(d)
  }
  return days
}

function getDaysDifference(startDate: string, endDate: string) {
  const [sy, sm, sd] = startDate.split("-").map(Number)
  const [ey, em, ed] = endDate.split("-").map(Number)
  const startUtc = Date.UTC(sy, sm - 1, sd)
  const endUtc = Date.UTC(ey, em - 1, ed)
  return Math.max(0, Math.round((endUtc - startUtc) / (1000 * 60 * 60 * 24)))
}

function addDays(date: string, days: number) {
  const [y, m, d] = date.split("-").map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  const ny = dt.getUTCFullYear()
  const nm = String(dt.getUTCMonth() + 1).padStart(2, "0")
  const nd = String(dt.getUTCDate()).padStart(2, "0")
  return `${ny}-${nm}-${nd}`
}

export default function NewCalendarPage() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [statusOptions, setStatusOptions] = useState<Record<string, { color: string; hex: string; category: string }>>({})
  const [statusesLoaded, setStatusesLoaded] = useState(false)
  const [loading, setLoading] = useState(true)

  // Real Current Date (Today)
  const [currentWeekDate, setCurrentWeekDate] = useState<Date>(() => new Date())
  const [searchQuery, setSearchQuery] = useState("")

  // Exact Modal States from original app
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isRecurringModalOpen, setIsRecurringModalOpen] = useState(false)
  const [recurringTasksToAdd, setRecurringTasksToAdd] = useState<Task[]>([])
  const [recurringType, setRecurringType] = useState<"daily" | "weekly">("weekly")

  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [duplicateLoading, setDuplicateLoading] = useState(false)
  const [modalLoading, setModalLoading] = useState({
    create: false,
    update: false,
    delete: false,
    recurring: false,
  })

  // Custom Notification Modal State (replaces browser alerts)
  const [notificationModal, setNotificationModal] = useState<{
    isOpen: boolean
    title: string
    message: string
    type: "info" | "warning" | "error" | "success"
  }>({
    isOpen: false,
    title: "Notification",
    message: "",
    type: "info",
  })

  const showNotification = (
    message: string,
    title: string = "Notification",
    type: "info" | "warning" | "error" | "success" = "info"
  ) => {
    setNotificationModal({
      isOpen: true,
      title,
      message,
      type,
    })
  }

  // Custom Confirmation Modal State (replaces browser confirm)
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean
    title: string
    message: string
    confirmText?: string
    cancelText?: string
    isDanger?: boolean
    onConfirm: () => void
  }>({
    isOpen: false,
    title: "",
    message: "",
    confirmText: "Confirm",
    cancelText: "Cancel",
    isDanger: false,
    onConfirm: () => {},
  })

  const showConfirm = ({
    title = "Confirmation",
    message = "Are you sure you want to proceed?",
    confirmText = "Confirm",
    cancelText = "Cancel",
    isDanger = false,
    onConfirm,
  }: {
    title?: string
    message?: string
    confirmText?: string
    cancelText?: string
    isDanger?: boolean
    onConfirm: () => void
  }) => {
    setConfirmModal({
      isOpen: true,
      title,
      message,
      confirmText,
      cancelText,
      isDanger,
      onConfirm,
    })
  }


  // Delete Weekly Tasks State (2-step verification modal)
  const [isDeleteWeeklyModalOpen, setIsDeleteWeeklyModalOpen] = useState(false)
  const [deleteWeeklyStep, setDeleteWeeklyStep] = useState<1 | 2>(1)
  const [verificationWord, setVerificationWord] = useState("")
  const [inputVerificationWord, setInputVerificationWord] = useState("")
  const [deleteWeeklyLoading, setDeleteWeeklyLoading] = useState(false)
  const [weeklyTasksToDelete, setWeeklyTasksToDelete] = useState<Task[]>([])

  // Profile Dropdown state (Image 2)
  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false)

  const [authChecking, setAuthChecking] = useState(true)
  const [authStatus, setAuthStatus] = useState<{
    needsInitialSetup: boolean
    owner: { name: string; role: "admin"; avatar?: string }
    storage: "supabase" | "local"
  } | null>(null)
  const [currentUser, setCurrentUser] = useState<{
    id: string
    email: string
    name: string
    role?: "admin"
    avatar?: string
  } | null>(null)
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false)
  const [authLoading, setAuthLoading] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)

  const [authForm, setAuthForm] = useState({
    email: "daffiyashir@gmail.com",
    password: "",
    name: "Daffi",
    confirmPassword: "",
    currentPassword: "",
    newPassword: "",
    avatar: "",
    remember30Days: true,
  })

  const getAuthHeaders = (includeJson: boolean = false): Record<string, string> => {
    const headers: Record<string, string> = {}
    if (includeJson) headers["Content-Type"] = "application/json"
    if (typeof window !== "undefined") {
      const token =
        localStorage.getItem("uno_auth_token") || sessionStorage.getItem("uno_auth_token")
      if (token) {
        headers.Authorization = `Bearer ${token}`
      }
    }
    return headers
  }

  const avatarFileInputRef = useRef<HTMLInputElement>(null)
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false)
  const [showAvatarUrlInput, setShowAvatarUrlInput] = useState(false)

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith("image/")) {
      setAuthError("Please select a valid image file (PNG, JPG, WEBP, etc.)")
      return
    }

    try {
      setIsUploadingPhoto(true)
      const dataUrl = await compressAndResizeImage(file, 256)
      setAuthForm((prev) => ({ ...prev, avatar: dataUrl }))
      setAuthError(null)
    } catch (err: any) {
      setAuthError(err?.message || "Failed to process image")
    } finally {
      setIsUploadingPhoto(false)
      if (avatarFileInputRef.current) {
        avatarFileInputRef.current.value = ""
      }
    }
  }

  // Check single-account status & restore Daffi's session on mount
  useEffect(() => {
    let cancelled = false
    const initAuth = async () => {
      try {
        const res = await fetch("/api/auth/status", {
          headers: getAuthHeaders(false),
          credentials: "include",
          cache: "no-store",
        })
        if (!res.ok) throw new Error("Failed to load auth status")
        const data = await res.json()
        if (cancelled) return

        setAuthStatus({
          needsInitialSetup: Boolean(data.needsInitialSetup),
          owner: data.owner || { name: "Daffi", role: "admin" },
          storage: data.storage === "supabase" ? "supabase" : "local",
        })

        if (data.user) {
          setCurrentUser(data.user)
        } else {
          localStorage.removeItem("uno_auth_token")
          sessionStorage.removeItem("uno_auth_token")
          setCurrentUser(null)
        }
      } catch {
        if (!cancelled) {
          localStorage.removeItem("uno_auth_token")
          sessionStorage.removeItem("uno_auth_token")
          setCurrentUser(null)
        }
      } finally {
        if (!cancelled) setAuthChecking(false)
      }
    }
    initAuth()
    return () => {
      cancelled = true
    }
  }, [])

  const openProfileModal = () => {
    if (!currentUser) return
    setAuthError(null)
    setShowPassword(false)
    setShowAvatarUrlInput(false)
    setAuthForm((prev) => ({
      ...prev,
      name: currentUser.name,
      email: currentUser.email,
      avatar: currentUser.avatar || "",
      currentPassword: "",
      newPassword: "",
    }))
    setIsAuthModalOpen(true)
  }

  const handleSetupPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setAuthError(null)
    if (authForm.password.length < 6) {
      setAuthError("Password minimal 6 karakter.")
      return
    }
    if (authForm.password !== authForm.confirmPassword) {
      setAuthError("Konfirmasi password tidak cocok.")
      return
    }
    setAuthLoading(true)
    try {
      const res = await fetch("/api/auth/setup-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          password: authForm.password,
          remember30Days: authForm.remember30Days,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || "Gagal menyimpan password awal.")
      }
      if (authForm.remember30Days) {
        localStorage.setItem("uno_auth_token", data.token)
        sessionStorage.removeItem("uno_auth_token")
      } else {
        sessionStorage.setItem("uno_auth_token", data.token)
        localStorage.removeItem("uno_auth_token")
      }
      setAuthStatus((prev) => ({
        needsInitialSetup: false,
        owner: {
          name: data.user.name,
          role: "admin",
          avatar: data.user.avatar,
        },
        storage: prev?.storage || "local",
      }))
      setCurrentUser(data.user)
      setAuthForm((prev) => ({ ...prev, password: "", confirmPassword: "" }))
    } catch (err: any) {
      setAuthError(err?.message || "Gagal menyimpan password awal.")
    } finally {
      setAuthLoading(false)
    }
  }

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setAuthLoading(true)
    setAuthError(null)
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          password: authForm.password,
          remember30Days: authForm.remember30Days,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        if (data.needsInitialSetup) {
          setAuthStatus((prev) => (prev ? { ...prev, needsInitialSetup: true } : prev))
        }
        throw new Error(data.error || "Password salah.")
      }
      if (authForm.remember30Days) {
        localStorage.setItem("uno_auth_token", data.token)
        sessionStorage.removeItem("uno_auth_token")
      } else {
        sessionStorage.setItem("uno_auth_token", data.token)
        localStorage.removeItem("uno_auth_token")
      }
      setCurrentUser(data.user)
      setAuthForm((prev) => ({ ...prev, password: "" }))
    } catch (err: any) {
      setAuthError(err?.message || "Sign in failed")
    } finally {
      setAuthLoading(false)
    }
  }

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setAuthLoading(true)
    setAuthError(null)
    try {
      const res = await fetch("/api/auth/me", {
        method: "PUT",
        headers: getAuthHeaders(true),
        credentials: "include",
        body: JSON.stringify({
          name: authForm.name,
          email: authForm.email,
          avatar: authForm.avatar,
          currentPassword: authForm.currentPassword || undefined,
          newPassword: authForm.newPassword || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || "Failed to update profile")
      }
      setCurrentUser(data.user)
      setAuthStatus((prev) =>
        prev
          ? {
              ...prev,
              owner: {
                name: data.user.name,
                role: "admin",
                avatar: data.user.avatar,
              },
            }
          : prev
      )
      setIsAuthModalOpen(false)
      showNotification("Profile updated successfully!", "Profile Updated", "success")
    } catch (err: any) {
      setAuthError(err?.message || "Failed to update profile")
    } finally {
      setAuthLoading(false)
    }
  }

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: getAuthHeaders(false),
        credentials: "include",
      })
    } catch {
      // Ignore network errors on logout
    }
    localStorage.removeItem("uno_auth_token")
    sessionStorage.removeItem("uno_auth_token")
    setCurrentUser(null)
    setTasks([])
    setIsAuthModalOpen(false)
    setAuthError(null)
    setAuthForm((prev) => ({ ...prev, password: "", confirmPassword: "" }))
  }

  // Drag and drop state
  const [draggedTask, setDraggedTask] = useState<Task | null>(null)
  const draggedTaskRef = useRef<Task | null>(null)
  const dragGrabColOffsetRef = useRef<number>(0)
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const [isSyncingTimes, setIsSyncingTimes] = useState(false)
  const [openPopovers, setOpenPopovers] = useState<{ [key: string]: boolean }>({})

  // Drag-to-resize duration (vertical) & multi-day span (horizontal right-edge) state
  const isResizingRef = useRef(false)
  const lastAutoSyncedSigRef = useRef<string>("")
  const [resizingTask, setResizingTask] = useState<{
    taskId: string
    startY: number
    startSlot: string
    initialEndSlot: string
    currentEndSlot: string
    allowedSlots: string[]
    maxEndIdx: number
  } | null>(null)
  const [horizontalResizingTask, setHorizontalResizingTask] = useState<{
    taskId: string
    startCol: number
    initialEndDate: string
    currentEndDate: string
    startSlot: string
    endSlot: string
    minEndCol: number
    maxEndCol: number
    startsBeforeWeek: boolean
    endsAfterWeek: boolean
  } | null>(null)

  const [newTask, setNewTask] = useState<Omit<Task, "id" | "created_at" | "updated_at">>({
    title: "",
    description: "",
    start_date: "",
    end_date: "",
    status: "Not started",
    priority: "medium",
    recurring: "no",
    type: "descriptive",
    start_time: "10:00",
    end_time: "10:00",
  })

  // Real today date string
  const todayDateStr = useMemo(() => formatDate(new Date()), [])

  // Week days
  const weekDays = useMemo(() => getWeekDays(currentWeekDate), [currentWeekDate])
  const previousWeek = useMemo(() => getWeekDays(new Date(currentWeekDate.getTime() - 7 * 24 * 60 * 60 * 1000)), [currentWeekDate])
  const nextWeek = useMemo(() => getWeekDays(new Date(currentWeekDate.getTime() + 7 * 24 * 60 * 60 * 1000)), [currentWeekDate])

  const weekStartStr = formatDate(weekDays[0])
  const weekEndStr = formatDate(weekDays[6])

  // Pure white background effect for /new
  useEffect(() => {
    document.body.style.backgroundColor = "#ffffff"
    const parentWrapper = document.querySelector("body > div") as HTMLElement | null
    if (parentWrapper) {
      parentWrapper.style.backgroundColor = "#ffffff"
    }
    return () => {
      document.body.style.backgroundColor = "#f7f6ed"
      if (parentWrapper) {
        parentWrapper.style.backgroundColor = "#f7f6ed"
      }
    }
  }, [])

  // Fetch real statuses
  useEffect(() => {
    async function fetchStatuses() {
      try {
        const res = await fetch("/api/statuses")
        const data = await res.json()
        if (data.statuses) {
          const options = data.statuses.reduce((acc: any, status: any) => {
            acc[status.name] = { color: status.color, hex: status.hex, category: status.category }
            return acc
          }, {})
          setStatusOptions(options)
          setStatusesLoaded(true)
        }
      } catch (err) {
        console.error("Failed to fetch statuses:", err)
      }
    }
    fetchStatuses()
  }, [])

  // Grouped statuses for the exact Select dropdown
  const selectGroupedStatuses = useMemo(() => {
    if (!statusesLoaded) return {}
    const categories: Record<string, string[]> = { "To-do": [], "In progress": [], Completed: [] }
    Object.entries(statusOptions).forEach(([statusName, config]) => {
      if (categories[config.category]) {
        categories[config.category].push(statusName)
      }
    })
    Object.values(categories).forEach((list) => list.sort())
    return categories
  }, [statusOptions, statusesLoaded])

  // Two-column grouped statuses for quick status changer popover (matching Image 1)
  const groupedStatuses = useMemo((): {
    "Column 1": { [key: string]: string[] }
    "Column 2": { [key: string]: string[] }
  } => {
    if (!statusesLoaded) return { "Column 1": { "To-do": [], Completed: [] }, "Column 2": { "In progress": [] } }

    const columns: {
      "Column 1": { [key: string]: string[] }
      "Column 2": { [key: string]: string[] }
    } = {
      "Column 1": { "To-do": [], Completed: [] },
      "Column 2": { "In progress": [] },
    }

    const allStatuses = Object.entries(statusOptions)

    for (const [statusName, config] of allStatuses) {
      if (config.category === "In progress") {
        columns["Column 2"]["In progress"].push(statusName)
      } else if (config.category === "To-do") {
        columns["Column 1"]["To-do"].push(statusName)
      } else if (config.category === "Completed") {
        columns["Column 1"]["Completed"].push(statusName)
      }
    }

    // Sort statuses within each category
    Object.values(columns).forEach((column) => {
      Object.values(column).forEach((statusList) => {
        statusList.sort()
      })
    })

    return columns
  }, [statusOptions, statusesLoaded])

  // Fetch real tasks with date range (only when authenticated)
  const fetchTasks = async () => {
    if (!currentUser) {
      setTasks([])
      setLoading(false)
      return
    }
    try {
      setLoading(true)
      const prevMonday = new Date(weekDays[0])
      prevMonday.setDate(prevMonday.getDate() - 7)
      const nextSunday = new Date(weekDays[6])
      nextSunday.setDate(nextSunday.getDate() + 7)

      const startQuery = formatDate(prevMonday)
      const endQuery = formatDate(nextSunday)

      const res = await fetch(`/api/tasks?startDate=${startQuery}&endDate=${endQuery}`, {
        headers: getAuthHeaders(false),
        credentials: "include",
      })
      if (res.status === 401) {
        localStorage.removeItem("uno_auth_token")
        sessionStorage.removeItem("uno_auth_token")
        setCurrentUser(null)
        setTasks([])
        return
      }
      const data = await res.json()

      if (data.tasks) {
        const hydrated = data.tasks.map((task: Task) => {
          const dbStart = task.start_time
            ? task.start_time === "12:00"
              ? "13:00"
              : task.start_time
            : null
          const localStart =
            typeof window !== "undefined" ? localStorage.getItem(`uno_task_starttime_${task.id}`) : null
          const localEnd =
            typeof window !== "undefined" ? localStorage.getItem(`uno_task_endtime_${task.id}`) : null

          // Only trust localStorage end_time when its paired start_time matches DB start_time
          // (prevents stale localStorage end_time from fabricating a phantom multi-slot span!)
          let validLocalEnd: string | undefined = undefined
          if (localEnd && (!dbStart || !localStart || localStart === dbStart)) {
            validLocalEnd = localEnd
          } else if (typeof window !== "undefined" && dbStart && localStart && localStart !== dbStart) {
            localStorage.setItem(`uno_task_starttime_${task.id}`, dbStart)
            localStorage.setItem(`uno_task_endtime_${task.id}`, task.end_time || dbStart)
          }

          return {
            ...task,
            start_time: dbStart || localStart || undefined,
            end_time: task.end_time || validLocalEnd || undefined,
          }
        })
        lastAutoSyncedSigRef.current = ""
        setTasks(hydrated)
      }
    } catch (err) {
      console.error("Error loading tasks:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (authChecking) return
    if (!currentUser) {
      setTasks([])
      setLoading(false)
      return
    }
    fetchTasks()
  }, [currentWeekDate, authChecking, currentUser?.id])

  // Filter tasks for current week
  const weekTasks = useMemo(() => {
    return tasks.filter((t) => {
      const matchWeek =
        (t.start_date >= weekStartStr && t.start_date <= weekEndStr) ||
        (t.end_date >= weekStartStr && t.end_date <= weekEndStr) ||
        (t.start_date <= weekStartStr && t.end_date >= weekEndStr)
      if (!matchWeek) return false
      if (searchQuery.trim()) {
        return (
          t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          t.status.toLowerCase().includes(searchQuery.toLowerCase())
        )
      }
      return true
    })
  }, [tasks, weekStartStr, weekEndStr, searchQuery])

  // Metrics for current week
  const metrics = useMemo(() => {
    const total = weekTasks.length
    const done = weekTasks.filter((t) => t.status.toLowerCase() === "done").length
    const incomplete = weekTasks.filter(
      (t) =>
        t.status.toLowerCase() !== "done" &&
        !isTaskSkipped(t) &&
        t.status.toLowerCase() !== "holiday"
    ).length
    const skipped = weekTasks.filter((t) => isTaskSkipped(t)).length

    return {
      total,
      assigned: total,
      incomplete,
      complete: done,
      overdue: skipped,
    }
  }, [weekTasks])

  // Helper to resolve effective start time (Task prop -> localStorage -> fallback)
  const getEffectiveTaskStartTime = (t: Task): string => {
    const normalizeSlot = (val: string): string => {
      const s = val === "12:00" ? "13:00" : val
      return ALL_SLOTS.includes(s) ? s : "10:00"
    }
    if (t.start_time) return normalizeSlot(t.start_time)
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem(`uno_task_starttime_${t.id}`)
      if (saved) return normalizeSlot(saved)
    }
    if (t.start_date === "2026-09-22" && t.title.toLowerCase().includes("chelsea content")) {
      return "13:00"
    }
    if (t.start_date !== t.end_date) {
      return "09:00"
    }
    return "10:00"
  }

  // Helper to resolve effective end time (active resizing -> Task prop -> localStorage -> fallback)
  const getEffectiveTaskEndTime = (t: Task): string => {
    const start = getEffectiveTaskStartTime(t)
    const isMorning = MORNING_SLOTS.includes(start)
    const allowedSlots = isMorning ? MORNING_SLOTS : AFTERNOON_SLOTS
    const startIdx = allowedSlots.indexOf(start)

    const clampEnd = (val?: string | null): string | null => {
      if (!val) return null
      const norm = val === "12:00" ? "13:00" : val
      const endIdx = allowedSlots.indexOf(norm)
      if (endIdx !== -1 && endIdx >= startIdx) return norm
      return null
    }

    if (resizingTask && resizingTask.taskId === t.id) {
      return clampEnd(resizingTask.currentEndSlot) || start
    }
    const fromProp = clampEnd(t.end_time)
    if (fromProp) return fromProp
    if (typeof window !== "undefined") {
      const localStart = localStorage.getItem(`uno_task_starttime_${t.id}`)
      // Guard against stale localStorage end_time belonging to a different start_time
      if (!localStart || localStart === start) {
        const fromStorage = clampEnd(localStorage.getItem(`uno_task_endtime_${t.id}`))
        if (fromStorage) return fromStorage
      }
    }
    if (t.start_date === "2026-09-22" && t.title.toLowerCase().includes("chelsea content")) {
      return "14:00"
    }
    return start
  }

  // Check if a date+time footprint overlaps ANY existing multi-day task (existing multiday cannot be displaced)
  const hasMultiDayCollision = (
    taskList: Task[],
    startDate: string,
    endDate: string,
    startTime: string,
    endTime: string,
    excludeTaskId?: string
  ): Task | null => {
    const targetSlots = getTaskOccupiedSlots(startTime, endTime)
    for (const other of taskList) {
      if (excludeTaskId && other.id === excludeTaskId) continue
      if (other.start_date === other.end_date) continue
      if (startDate <= other.end_date && endDate >= other.start_date) {
        const otherStart = getEffectiveTaskStartTime(other)
        const otherEnd = getEffectiveTaskEndTime(other)
        const otherSlots = getTaskOccupiedSlots(otherStart, otherEnd)
        if (targetSlots.some((s) => otherSlots.includes(s))) {
          return other
        }
      }
    }
    return null
  }

  // Find the nearest time slot where a multi-day task does not overlap any existing multi-day task
  const findFreeMultiDaySlot = (
    taskList: Task[],
    startDate: string,
    endDate: string,
    preferredStart: string,
    desiredSpan: number,
    excludeTaskId?: string
  ): { start_time: string; end_time: string } | null => {
    const origIdx = Math.max(0, ALL_SLOTS.indexOf(preferredStart))
    const candidateIndices: number[] = []
    for (let i = origIdx; i < ALL_SLOTS.length; i++) candidateIndices.push(i)
    for (let i = origIdx - 1; i >= 0; i--) candidateIndices.push(i)

    const spansToTry = desiredSpan > 1 ? [desiredSpan, 1] : [1]
    for (const spanTry of spansToTry) {
      for (const idx of candidateIndices) {
        const candStart = ALL_SLOTS[idx]
        const sessionSlots = MORNING_SLOTS.includes(candStart) ? MORNING_SLOTS : AFTERNOON_SLOTS
        const sessionIdx = sessionSlots.indexOf(candStart)
        if (sessionIdx === -1 || sessionIdx + spanTry > sessionSlots.length) continue
        const candEnd = sessionSlots[sessionIdx + spanTry - 1]
        if (!hasMultiDayCollision(taskList, startDate, endDate, candStart, candEnd, excludeTaskId)) {
          return { start_time: candStart, end_time: candEnd }
        }
      }
    }
    return null
  }

  // Shared slot finder when a single-day card must shift out of a multi-day card's slot
  const findShiftedSlotForSingleDay = (
    dateStr: string,
    origStart: string,
    desiredSpan: number,
    multiOccupiedSet: Set<string>,
    usedBySingleSet: Set<string>,
    singleSlaveSet: Set<string>
  ): { start_time: string; end_time: string; occupied: string[] } | null => {
    const origIdx = Math.max(0, ALL_SLOTS.indexOf(origStart))
    const belowIndices: number[] = []
    for (let i = origIdx + 1; i < ALL_SLOTS.length; i++) belowIndices.push(i)
    const aboveIndices: number[] = []
    for (let i = origIdx - 1; i >= 0; i--) aboveIndices.push(i)

    const tryEmptyBlock = (indices: number[], span: number) => {
      for (const idx of indices) {
        const candStart = ALL_SLOTS[idx]
        const sessionSlots = MORNING_SLOTS.includes(candStart) ? MORNING_SLOTS : AFTERNOON_SLOTS
        const sessionIdx = sessionSlots.indexOf(candStart)
        if (sessionIdx === -1 || sessionIdx + span > sessionSlots.length) continue
        const block = sessionSlots.slice(sessionIdx, sessionIdx + span)
        const allFree = block.every((s) => {
          const k = `${dateStr}_${s}`
          return !multiOccupiedSet.has(k) && !usedBySingleSet.has(k) && !singleSlaveSet.has(k)
        })
        if (allFree) {
          return { start_time: block[0], end_time: block[block.length - 1], occupied: block }
        }
      }
      return null
    }

    // Priority 1: Empty non-multiday slot(s) below (preserve duration first, then 1-slot)
    if (desiredSpan > 1) {
      const belowMulti = tryEmptyBlock(belowIndices, desiredSpan)
      if (belowMulti) return belowMulti
    }
    const belowSingle = tryEmptyBlock(belowIndices, 1)
    if (belowSingle) return belowSingle

    // Priority 2: Empty non-multiday slot(s) above (nearest upward)
    if (desiredSpan > 1) {
      const aboveMulti = tryEmptyBlock(aboveIndices, desiredSpan)
      if (aboveMulti) return aboveMulti
    }
    const aboveSingle = tryEmptyBlock(aboveIndices, 1)
    if (aboveSingle) return aboveSingle

    // Priority 3: All non-multiday slots on this day already have cards -> stack in nearest non-multiday, non-slave slot
    // (Never place in a slave slot, because slave slots are covered by their master card's rowSpan!)
    const orderedAll = [...belowIndices, ...aboveIndices]
    for (const idx of orderedAll) {
      const s = ALL_SLOTS[idx]
      const k = `${dateStr}_${s}`
      if (!multiOccupiedSet.has(k) && !singleSlaveSet.has(k)) {
        return { start_time: s, end_time: s, occupied: [s] }
      }
    }
    // Check original slot itself if it is non-multiday & non-slave (e.g. only its 2nd spanned slot was hit)
    const origKey = `${dateStr}_${ALL_SLOTS[origIdx]}`
    if (!multiOccupiedSet.has(origKey) && !singleSlaveSet.has(origKey)) {
      return { start_time: ALL_SLOTS[origIdx], end_time: ALL_SLOTS[origIdx], occupied: [ALL_SLOTS[origIdx]] }
    }
    return null
  }

  // Compute all single-day card shifts required across a set of dates given a tasks list
  const computeSingleDayShiftsForDates = (
    taskList: Task[],
    targetDates: string[]
  ): { shifts: Array<{ id: string; start_time: string; end_time: string }>; unplaceableCount: number } => {
    const multiOccupiedSet = new Set<string>()
    taskList.forEach((t) => {
      if (t.start_date === t.end_date) return
      const occupied = getTaskOccupiedSlots(getEffectiveTaskStartTime(t), getEffectiveTaskEndTime(t))
      const dates = getDateRangeStrings(t.start_date, t.end_date)
      dates.forEach((d) => {
        occupied.forEach((s) => multiOccupiedSet.add(`${d}_${s}`))
      })
    })

    const shifts: Array<{ id: string; start_time: string; end_time: string }> = []
    let unplaceableCount = 0
    const uniqueDates = Array.from(new Set(targetDates))

    uniqueDates.forEach((dateStr) => {
      const daySingles = taskList.filter((t) => t.start_date === dateStr && t.end_date === dateStr)
      if (daySingles.length === 0) return

      const usedBySingle = new Set<string>()
      const singleSlaves = new Set<string>()
      const colliding: Array<{ task: Task; origStart: string; desiredSpan: number }> = []

      // Process multi-slot single-day tasks FIRST so slave cells are always known before 1-slot tasks
      const prepared = daySingles
        .map((t) => {
          const effStart = getEffectiveTaskStartTime(t)
          const effEnd = getEffectiveTaskEndTime(t)
          const occupied = getTaskOccupiedSlots(effStart, effEnd)
          return { task: t, effStart, occupied }
        })
        .sort((a, b) => b.occupied.length - a.occupied.length)

      prepared.forEach(({ task: t, effStart, occupied }) => {
        const hitsMulti = occupied.some((s) => multiOccupiedSet.has(`${dateStr}_${s}`))
        const hitsSlave = occupied.some((s) => singleSlaves.has(`${dateStr}_${s}`))
        if (hitsMulti || hitsSlave) {
          colliding.push({ task: t, origStart: effStart, desiredSpan: occupied.length })
        } else {
          occupied.forEach((s, idx) => {
            usedBySingle.add(`${dateStr}_${s}`)
            if (idx > 0) singleSlaves.add(`${dateStr}_${s}`)
          })
        }
      })

      colliding.sort((a, b) => {
        const aSkip = isTaskSkipped(a.task) ? 1 : 0
        const bSkip = isTaskSkipped(b.task) ? 1 : 0
        if (aSkip !== bSkip) return aSkip - bSkip
        return ALL_SLOTS.indexOf(a.origStart) - ALL_SLOTS.indexOf(b.origStart)
      })

      colliding.forEach(({ task: t, origStart, desiredSpan }) => {
        const found = findShiftedSlotForSingleDay(
          dateStr,
          origStart,
          desiredSpan,
          multiOccupiedSet,
          usedBySingle,
          singleSlaves
        )
        if (found) {
          found.occupied.forEach((s, idx) => {
            usedBySingle.add(`${dateStr}_${s}`)
            if (idx > 0) singleSlaves.add(`${dateStr}_${s}`)
          })
          shifts.push({ id: t.id, start_time: found.start_time, end_time: found.end_time })
        } else {
          unplaceableCount++
        }
      })
    })

    return { shifts, unplaceableCount }
  }

  // Persist shifted task times to localStorage & Supabase so DB always matches UI
  const persistTaskTimeShifts = async (
    shifts: Array<{ id: string; start_time: string; end_time: string }>
  ): Promise<boolean> => {
    if (shifts.length === 0) return true
    try {
      const res = await fetch("/api/tasks/sync-times", {
        method: "POST",
        headers: getAuthHeaders(true),
        credentials: "include",
        body: JSON.stringify({ updates: shifts }),
      })
      if (!res.ok) {
        console.error("Failed to sync shifted task times to DB: HTTP", res.status)
        return false
      }
      if (typeof window !== "undefined") {
        shifts.forEach((s) => {
          localStorage.setItem(`uno_task_starttime_${s.id}`, s.start_time)
          localStorage.setItem(`uno_task_endtime_${s.id}`, s.end_time)
        })
      }
      return true
    } catch (err) {
      console.error("Failed to sync shifted task times to DB:", err)
      return false
    }
  }

  // Unified layout engine: multi-day tasks at ANY slot (09:00-17:00) + single-day tasks shifting around them
  const {
    placedMultiDay,
    multiDayOccupiedSet,
    singleDaySlotMap,
    masterSpanMap,
    slaveSlotSet,
    autoSyncUpdates,
  } = useMemo(() => {
    const multiDayList: Task[] = []
    const singleDayList: Task[] = []

    const effectiveWeekTasks = weekTasks.map((t) => {
      if (horizontalResizingTask && horizontalResizingTask.taskId === t.id) {
        return {
          ...t,
          end_date: horizontalResizingTask.currentEndDate,
          start_time: horizontalResizingTask.startSlot,
          end_time: horizontalResizingTask.endSlot,
        }
      }
      if (resizingTask && resizingTask.taskId === t.id) {
        return {
          ...t,
          start_time: resizingTask.startSlot,
          end_time: resizingTask.currentEndSlot,
        }
      }
      return t
    })

    effectiveWeekTasks.forEach((t) => {
      if (t.start_date !== t.end_date) {
        multiDayList.push(t)
      } else {
        singleDayList.push(t)
      }
    })

    // 1. Place Multi-day Tasks at their actual time slot (09:00-11:00 or 13:00-17:00)
    // Older/existing multi-day tasks keep priority so existing multidays are never displaced
    const sortedMulti = [...multiDayList].sort((a, b) => {
      const aTime = a.created_at || ""
      const bTime = b.created_at || ""
      if (aTime !== bTime) return aTime.localeCompare(bTime)
      return a.id.localeCompare(b.id)
    })

    const placedMulti: PlacedMultiDayItem[] = []
    const multiOccupied = new Set<string>()
    const syncUpdates: Array<{ id: string; start_time: string; end_time: string }> = []

    sortedMulti.forEach((task) => {
      let startCol = 0
      let endCol = 6

      for (let i = 0; i < 7; i++) {
        const dStr = formatDate(weekDays[i])
        if (dStr === task.start_date) startCol = i
        if (dStr === task.end_date) endCol = i
      }
      if (task.start_date < weekStartStr) startCol = 0
      if (task.end_date > weekEndStr) endCol = 6

      startCol = Math.max(0, Math.min(6, startCol))
      endCol = Math.max(startCol, Math.min(6, endCol))
      const colSpan = endCol - startCol + 1

      const desiredStart = getEffectiveTaskStartTime(task)
      const desiredEnd = getEffectiveTaskEndTime(task)
      const desiredOccupied = getTaskOccupiedSlots(desiredStart, desiredEnd)

      const checkColsSlotsFree = (slots: string[]) => {
        for (let c = startCol; c <= endCol; c++) {
          const dStr = formatDate(weekDays[c])
          for (const s of slots) {
            if (multiOccupied.has(`${dStr}_${s}`)) return false
          }
        }
        return true
      }

      let finalSlots = desiredOccupied
      let wasShifted = false

      if (!checkColsSlotsFree(desiredOccupied)) {
        // DB already had 2 overlapping multi-days on the same slot -> move the newer one to nearest free slot
        const origIdx = Math.max(0, ALL_SLOTS.indexOf(desiredStart))
        const candidateIndices: number[] = []
        for (let i = origIdx + 1; i < ALL_SLOTS.length; i++) candidateIndices.push(i)
        for (let i = origIdx - 1; i >= 0; i--) candidateIndices.push(i)

        const spansToTry = desiredOccupied.length > 1 ? [desiredOccupied.length, 1] : [1]
        let foundSlots: string[] | null = null
        outer: for (const spanTry of spansToTry) {
          for (const idx of candidateIndices) {
            const candStart = ALL_SLOTS[idx]
            const sessSlots = MORNING_SLOTS.includes(candStart) ? MORNING_SLOTS : AFTERNOON_SLOTS
            const sessIdx = sessSlots.indexOf(candStart)
            if (sessIdx === -1 || sessIdx + spanTry > sessSlots.length) continue
            const block = sessSlots.slice(sessIdx, sessIdx + spanTry)
            if (checkColsSlotsFree(block)) {
              foundSlots = block
              break outer
            }
          }
        }

        if (foundSlots) {
          finalSlots = foundSlots
          wasShifted = true
        }
      }

      const startTime = finalSlots[0]
      const endTime = finalSlots[finalSlots.length - 1]
      const session: "morning" | "afternoon" = MORNING_SLOTS.includes(startTime) ? "morning" : "afternoon"
      const sessionSlots = session === "morning" ? MORNING_SLOTS : AFTERNOON_SLOTS
      const startRowIdx = Math.max(0, sessionSlots.indexOf(startTime))
      const rowSpan = Math.min(finalSlots.length, sessionSlots.length - startRowIdx)

      for (let c = startCol; c <= endCol; c++) {
        const dStr = formatDate(weekDays[c])
        finalSlots.forEach((s) => multiOccupied.add(`${dStr}_${s}`))
      }

      placedMulti.push({
        task,
        session,
        startCol,
        endCol,
        colSpan,
        startRowIdx,
        rowSpan,
        startTime,
        endTime,
      })

      if (wasShifted) {
        syncUpdates.push({ id: task.id, start_time: startTime, end_time: endTime })
      }
    })

    // 2. Process Single-day Tasks across all slots (09:00-11:00 & 13:00-17:00), shifting away from multi-day cards
    const slotMap: Record<string, Task[]> = {}
    const singleByDate: Record<string, Task[]> = {}
    const masterSpans: Record<string, number> = {}
    const slaves = new Set<string>()

    const getTaskStartTime = getEffectiveTaskStartTime
    const getTaskEndTime = getEffectiveTaskEndTime

    singleDayList.forEach((t) => {
      if (!singleByDate[t.start_date]) singleByDate[t.start_date] = []
      singleByDate[t.start_date].push(t)
    })

    Object.entries(singleByDate).forEach(([dateStr, dayTasks]) => {
      const usedBySingle = new Set<string>()
      const daySlaves = new Set<string>()
      const collidingTimed: Array<{ task: Task; origStart: string; desiredSpan: number }> = []
      const untimedActive: Task[] = []
      const untimedSkipped: Task[] = []

      const resolveExplicitSlot = (t: Task): { start: string; end: string; explicit: boolean } => {
        const hasStartTime = Boolean(
          t.start_time ||
          (typeof window !== "undefined" && localStorage.getItem(`uno_task_starttime_${t.id}`))
        )
        if (hasStartTime || (t.start_date === "2026-09-22" && t.title.toLowerCase().includes("chelsea content"))) {
          return { start: getTaskStartTime(t), end: getTaskEndTime(t), explicit: true }
        }
        if (!isTaskSkipped(t)) {
          for (const slotItem of REMAINING_TIME_SLOTS) {
            const regexDot = new RegExp(`^${slotItem.slot.replace(":", "\\.")}`, "i")
            const regexColon = new RegExp(`^${slotItem.slot}`, "i")
            if (regexDot.test(t.title) || regexColon.test(t.title)) {
              const effEnd = getTaskEndTime(t)
              const occ = getTaskOccupiedSlots(slotItem.slot, effEnd)
              return { start: occ[0], end: occ[occ.length - 1], explicit: true }
            }
          }
        }
        return { start: "10:00", end: "10:00", explicit: false }
      }

      // Pass 1: Place all non-colliding timed single-day tasks first.
      // Process multi-slot tasks (span > 1) BEFORE 1-slot tasks so daySlaves is complete
      // and NO single-day card can ever be hidden behind a slave cell!
      const preparedTimed: Array<{ task: Task; occupied: string[] }> = []
      dayTasks.forEach((t) => {
        const resolved = resolveExplicitSlot(t)
        if (!resolved.explicit) {
          if (isTaskSkipped(t)) untimedSkipped.push(t)
          else untimedActive.push(t)
          return
        }
        preparedTimed.push({ task: t, occupied: getTaskOccupiedSlots(resolved.start, resolved.end) })
      })

      preparedTimed.sort((a, b) => b.occupied.length - a.occupied.length)

      preparedTimed.forEach(({ task: t, occupied }) => {
        const hitsMulti = occupied.some((s) => multiOccupied.has(`${dateStr}_${s}`))
        const hitsSlave = occupied.some((s) => daySlaves.has(`${dateStr}_${s}`))

        if (hitsMulti || hitsSlave) {
          collidingTimed.push({ task: t, origStart: occupied[0], desiredSpan: occupied.length })
        } else {
          const masterSlot = occupied[0]
          const key = `${dateStr}_${masterSlot}`
          if (!slotMap[key]) slotMap[key] = []
          slotMap[key].push(t)
          masterSpans[t.id] = occupied.length
          occupied.forEach((s, idx) => {
            usedBySingle.add(`${dateStr}_${s}`)
            if (idx > 0) {
              daySlaves.add(`${dateStr}_${s}`)
              slaves.add(`${dateStr}_${s}`)
            }
          })
        }
      })

      // Pass 2: Shift every colliding timed single-day task cleanly & queue DB sync
      collidingTimed.sort((a, b) => {
        const aSkip = isTaskSkipped(a.task) ? 1 : 0
        const bSkip = isTaskSkipped(b.task) ? 1 : 0
        if (aSkip !== bSkip) return aSkip - bSkip
        return ALL_SLOTS.indexOf(a.origStart) - ALL_SLOTS.indexOf(b.origStart)
      })

      collidingTimed.forEach(({ task: t, origStart, desiredSpan }) => {
        const found = findShiftedSlotForSingleDay(
          dateStr,
          origStart,
          desiredSpan,
          multiOccupied,
          usedBySingle,
          daySlaves
        )
        const targetStart = found ? found.start_time : origStart
        const targetEnd = found ? found.end_time : origStart
        const occupied = found ? found.occupied : [origStart]

        const key = `${dateStr}_${targetStart}`
        if (!slotMap[key]) slotMap[key] = []
        slotMap[key].push(t)
        masterSpans[t.id] = occupied.length
        occupied.forEach((s, idx) => {
          usedBySingle.add(`${dateStr}_${s}`)
          if (idx > 0) {
            daySlaves.add(`${dateStr}_${s}`)
            slaves.add(`${dateStr}_${s}`)
          }
        })

        if (found && (targetStart !== t.start_time || targetEnd !== getEffectiveTaskEndTime(t))) {
          syncUpdates.push({ id: t.id, start_time: targetStart, end_time: targetEnd })
        }
      })

      // Pass 3: Distribute remaining untimed active tasks across available non-multiday, non-slave slots
      let sIdx = 0
      untimedActive.forEach((t) => {
        let placed = false
        for (let attempts = 0; attempts < REMAINING_TIME_SLOTS.length; attempts++) {
          const candidateSlot = REMAINING_TIME_SLOTS[(sIdx + attempts) % REMAINING_TIME_SLOTS.length].slot
          const k = `${dateStr}_${candidateSlot}`
          if (!multiOccupied.has(k) && !daySlaves.has(k) && !usedBySingle.has(k)) {
            if (!slotMap[k]) slotMap[k] = []
            slotMap[k].push(t)
            masterSpans[t.id] = 1
            usedBySingle.add(k)
            sIdx = (sIdx + attempts + 1) % REMAINING_TIME_SLOTS.length
            placed = true
            break
          }
        }
        if (!placed) {
          for (let attempts = 0; attempts < REMAINING_TIME_SLOTS.length; attempts++) {
            const candidateSlot = REMAINING_TIME_SLOTS[(sIdx + attempts) % REMAINING_TIME_SLOTS.length].slot
            const k = `${dateStr}_${candidateSlot}`
            if (!multiOccupied.has(k) && !daySlaves.has(k)) {
              if (!slotMap[k]) slotMap[k] = []
              slotMap[k].push(t)
              masterSpans[t.id] = 1
              usedBySingle.add(k)
              sIdx = (sIdx + attempts + 1) % REMAINING_TIME_SLOTS.length
              break
            }
          }
        }
      })

      // Pass 4: Distribute remaining untimed skipped tasks from bottom up (avoiding multi-day slots)
      const lastSlotIndex = REMAINING_TIME_SLOTS.length - 1
      untimedSkipped.forEach((t, i) => {
        for (let step = 0; step < REMAINING_TIME_SLOTS.length; step++) {
          const targetSlotIndex = Math.max(0, lastSlotIndex - ((i + step) % REMAINING_TIME_SLOTS.length))
          const candidateSlot = REMAINING_TIME_SLOTS[targetSlotIndex].slot
          const k = `${dateStr}_${candidateSlot}`
          if (!multiOccupied.has(k) && !daySlaves.has(k)) {
            if (!slotMap[k]) slotMap[k] = []
            slotMap[k].push(t)
            masterSpans[t.id] = 1
            usedBySingle.add(k)
            break
          }
        }
      })
    })

    // In any slot, ensure skipped tasks are strictly sorted to the bottom of the card list
    Object.keys(slotMap).forEach((key) => {
      slotMap[key].sort((a, b) => {
        const aSkip = isTaskSkipped(a) ? 1 : 0
        const bSkip = isTaskSkipped(b) ? 1 : 0
        return aSkip - bSkip
      })
    })

    return {
      placedMultiDay: placedMulti,
      multiDayOccupiedSet: multiOccupied,
      singleDaySlotMap: slotMap,
      masterSpanMap: masterSpans,
      slaveSlotSet: slaves,
      autoSyncUpdates: syncUpdates,
    }
  }, [weekTasks, weekDays, weekStartStr, weekEndStr, resizingTask, horizontalResizingTask])

  // Auto-sync shifted cards to DB on load / after any layout collision so DB always matches UI
  useEffect(() => {
    if (
      loading ||
      resizingTask ||
      horizontalResizingTask ||
      searchQuery.trim() !== "" ||
      autoSyncUpdates.length === 0
    ) {
      return
    }

    const sig = autoSyncUpdates
      .map((u) => `${u.id}:${u.start_time}:${u.end_time}`)
      .sort()
      .join("|")
    if (lastAutoSyncedSigRef.current === sig) return
    lastAutoSyncedSigRef.current = sig

    const updateMap = new Map(autoSyncUpdates.map((u) => [u.id, u]))
    setTasks((prev) =>
      prev.map((t) => {
        const u = updateMap.get(t.id)
        return u ? { ...t, start_time: u.start_time, end_time: u.end_time } : t
      })
    )
    persistTaskTimeShifts(autoSyncUpdates)
  }, [autoSyncUpdates, loading, resizingTask, horizontalResizingTask, searchQuery])

  // Navigation handlers
  const handlePrevWeek = () => {
    const prev = new Date(currentWeekDate)
    prev.setDate(prev.getDate() - 7)
    setCurrentWeekDate(prev)
  }

  const handleNextWeek = () => {
    const next = new Date(currentWeekDate)
    next.setDate(next.getDate() + 7)
    setCurrentWeekDate(next)
  }

  const handleToday = () => {
    setCurrentWeekDate(new Date())
  }

  // Compute drop target placement & check collision against existing multi-day tasks
  const getDropPlacement = (task: Task, targetDateStr: string, targetTimeSlot: string) => {
    const isMultiDay = task.start_date !== task.end_date
    const grabOffset = isMultiDay ? dragGrabColOffsetRef.current : 0
    const newStartDate = isMultiDay && grabOffset !== 0 ? addDays(targetDateStr, -grabOffset) : targetDateStr
    const newEndDate = isMultiDay
      ? addDays(newStartDate, getDaysDifference(task.start_date, task.end_date))
      : newStartDate

    const origStart = getEffectiveTaskStartTime(task)
    const origEnd = getEffectiveTaskEndTime(task)
    const origSlots = getTaskOccupiedSlots(origStart, origEnd)
    const slotSpan = Math.max(1, origSlots.length)

    let newEndTime = targetTimeSlot
    if (slotSpan > 1) {
      const allowedSlots = MORNING_SLOTS.includes(targetTimeSlot) ? MORNING_SLOTS : AFTERNOON_SLOTS
      const startIndex = allowedSlots.indexOf(targetTimeSlot)
      if (startIndex !== -1) {
        const maxIndex = Math.min(allowedSlots.length - 1, startIndex + slotSpan - 1)
        let validEndIndex = startIndex
        for (let idx = startIndex + 1; idx <= maxIndex; idx++) {
          if (hasMultiDayCollision(tasks, newStartDate, newEndDate, targetTimeSlot, allowedSlots[idx], task.id)) {
            break
          }
          validEndIndex = idx
        }
        newEndTime = allowedSlots[validEndIndex]
      }
    }

    const collidingMulti = hasMultiDayCollision(
      tasks,
      newStartDate,
      newEndDate,
      targetTimeSlot,
      newEndTime,
      task.id
    )

    return {
      isMultiDay,
      newStartDate,
      newEndDate,
      newStartTime: targetTimeSlot,
      newEndTime,
      origStart,
      origEnd,
      collidingMulti,
    }
  }

  // Drag and drop drop handler
  const handleDropTask = async (targetDateStr: string, targetTimeSlot: string) => {
    const task = draggedTaskRef.current || draggedTask
    if (!task) return
    draggedTaskRef.current = null
    setDraggedTask(null)
    setDropTarget(null)

    const {
      isMultiDay,
      newStartDate,
      newEndDate,
      newStartTime,
      newEndTime,
      origStart,
      origEnd,
      collidingMulti,
    } = getDropPlacement(task, targetDateStr, targetTimeSlot)
    dragGrabColOffsetRef.current = 0

    // Existing multi-day card cannot be displaced or overlapped
    if (collidingMulti) {
      showNotification(
        isMultiDay
          ? `Slot ini bentrok dengan card multi-day "${collidingMulti.title}". Card multi-day yang sudah ada tidak bisa digeser.`
          : `Slot ini sedang ditempati card multi-day "${collidingMulti.title}". Silakan pilih jam lain.`,
        "Slot Tidak Tersedia",
        "warning"
      )
      return
    }

    // No-op if dropped on exact same date & time
    if (
      newStartDate === task.start_date &&
      newEndDate === task.end_date &&
      newStartTime === origStart &&
      newEndTime === origEnd
    ) {
      return
    }

    const prevTasks = tasks
    const updatedTask: Task = {
      ...task,
      start_date: newStartDate,
      end_date: newEndDate,
      start_time: newStartTime,
      end_time: newEndTime,
    }

    const nextTasks = tasks.map((t) => (t.id === task.id ? updatedTask : t))

    // If a multi-day task moved, shift any colliding single-day cards across all its days and sync them to DB
    const { shifts, unplaceableCount } = isMultiDay
      ? computeSingleDayShiftsForDates(nextTasks, getDateRangeStrings(newStartDate, newEndDate))
      : { shifts: [], unplaceableCount: 0 }

    // Safety guard: never drop a multi-day card if doing so would leave a single-day card with 0 available slots
    if (unplaceableCount > 0) {
      showNotification(
        "Semua slot waktu pada salah satu hari sudah penuh oleh card multi-day lain sehingga card single-day tidak dapat digeser.",
        "Slot Penuh",
        "warning"
      )
      return
    }

    const shiftMap = new Map(shifts.map((s) => [s.id, s]))

    // Snapshot previous localStorage entries so we can cleanly roll back on API failure
    const prevStorage = new Map<string, { start: string | null; end: string | null }>()
    if (typeof window !== "undefined") {
      const affectedIds = [task.id, ...shifts.map((s) => s.id)]
      affectedIds.forEach((id) => {
        prevStorage.set(id, {
          start: localStorage.getItem(`uno_task_starttime_${id}`),
          end: localStorage.getItem(`uno_task_endtime_${id}`),
        })
      })
      localStorage.setItem(`uno_task_starttime_${task.id}`, newStartTime)
      localStorage.setItem(`uno_task_endtime_${task.id}`, newEndTime)
      shifts.forEach((s) => {
        localStorage.setItem(`uno_task_starttime_${s.id}`, s.start_time)
        localStorage.setItem(`uno_task_endtime_${s.id}`, s.end_time)
      })
    }

    const rollbackDrop = () => {
      if (typeof window !== "undefined") {
        prevStorage.forEach((vals, id) => {
          if (vals.start !== null) localStorage.setItem(`uno_task_starttime_${id}`, vals.start)
          else localStorage.removeItem(`uno_task_starttime_${id}`)
          if (vals.end !== null) localStorage.setItem(`uno_task_endtime_${id}`, vals.end)
          else localStorage.removeItem(`uno_task_endtime_${id}`)
        })
      }
      setTasks(prevTasks)
      showNotification(
        "Gagal menyimpan posisi card ke server. Perubahan dibatalkan agar data tetap sinkron.",
        "Gagal Menyimpan",
        "error"
      )
    }

    lastAutoSyncedSigRef.current = ""

    // Optimistic UI update for moved task + all shifted cards atomically
    setTasks(
      nextTasks.map((t) => {
        const s = shiftMap.get(t.id)
        return s ? { ...t, start_time: s.start_time, end_time: s.end_time } : t
      })
    )

    // Persist moved task + shifted cards to DB
    try {
      const saveMovedPromise = fetch(`/api/tasks/${task.id}`, {
        method: "PUT",
        headers: getAuthHeaders(true),
        credentials: "include",
        body: JSON.stringify({
          title: task.title,
          description: task.description,
          start_date: newStartDate,
          end_date: newEndDate,
          status: task.status,
          priority: task.priority,
          recurring: task.recurring,
          start_time: newStartTime,
          end_time: newEndTime,
        }),
      })

      const [response, shiftsOk] = await Promise.all([
        saveMovedPromise,
        shifts.length > 0 ? persistTaskTimeShifts(shifts) : Promise.resolve(true),
      ])

      if (!response.ok || !shiftsOk) {
        console.error("Failed to update task position on server")
        rollbackDrop()
      }
    } catch (err) {
      console.error("Error saving task drop position:", err)
      rollbackDrop()
    }
  }

  // Bulk sync current week's displayed time slots to DB
  const handleSyncCurrentWeekTimesToDb = async () => {
    try {
      setIsSyncingTimes(true)
      const updates: Array<{ id: string; start_time: string; end_time?: string; start_date?: string; end_date?: string }> = []

      // Multi-day tasks at their actual placed time slots
      placedMultiDay.forEach((item) => {
        updates.push({
          id: item.task.id,
          start_time: item.startTime,
          end_time: item.endTime,
          start_date: item.task.start_date,
          end_date: item.task.end_date,
        })
      })

      // Single-day tasks from singleDaySlotMap
      Object.entries(singleDaySlotMap).forEach(([key, taskList]) => {
        const parts = key.split("_")
        const slotTime = parts[1]
        taskList.forEach((t) => {
          updates.push({
            id: t.id,
            start_time: slotTime,
            end_time: getEffectiveTaskEndTime(t),
            start_date: t.start_date,
            end_date: t.end_date,
          })
        })
      })

      if (updates.length === 0) {
        showNotification("No tasks to sync for this week.", "Sync Times", "info")
        return
      }

      const res = await fetch("/api/tasks/sync-times", {
        method: "POST",
        headers: getAuthHeaders(true),
        credentials: "include",
        body: JSON.stringify({ updates }),
      })
      const data = await res.json()

      if (data.success) {
        if (data.failed > 0 && data.results?.[0]?.error?.includes("start_time")) {
          showNotification(
            "Kolom 'start_time' belum ada di Supabase. Silakan jalankan script SQL di Supabase SQL Editor: ALTER TABLE tasks ADD COLUMN IF NOT EXISTS start_time VARCHAR(10) DEFAULT NULL;",
            "Perlu Eksekusi SQL",
            "warning"
          )
        } else {
          showNotification(
            `Berhasil menyimpan posisi jam untuk ${data.updated} task minggu ini ke database!`,
            "Waktu Tersimpan",
            "success"
          )
          fetchTasks()
        }
      } else {
        showNotification(`Sync failed: ${data.error || "Unknown error"}`, "Sync Error", "error")
      }
    } catch (err) {
      console.error("Failed to sync times:", err)
      showNotification("Error syncing times to database.", "Sync Error", "error")
    } finally {
      setIsSyncingTimes(false)
    }
  }

  // Quick status changer handler (matching Image 1)
  const handleQuickStatusChange = async (taskId: string, newStatus: string) => {
    // Optimistic UI update
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t)))
    setOpenPopovers((prev) => ({ ...prev, [taskId]: false }))

    const task = tasks.find((t) => t.id === taskId)
    if (!task) return

    try {
      const response = await fetch(`/api/tasks/${taskId}`, {
        method: "PUT",
        headers: getAuthHeaders(true),
        credentials: "include",
        body: JSON.stringify({
          ...task,
          status: newStatus,
        }),
      })
      if (!response.ok) {
        console.error("Failed to update status on server")
      }
    } catch (err) {
      console.error("Failed to update status:", err)
      showNotification("Failed to update status. Please try again.", "Error", "error")
    }
  }

  // Compute vertical resize bounds: ONLY allow expanding into completely empty slots below (and shrinking if span > 1)
  const getVerticalResizeBounds = (
    task: Task,
    isMultiInCell: boolean = false,
    visualStartSlot?: string,
    visualSpan?: number
  ): {
    canResize: boolean
    maxEndIdx: number
    startSlot: string
    endSlot: string
    allowedSlots: string[]
  } => {
    const normStart = visualStartSlot || getEffectiveTaskStartTime(task)
    const isMorning = MORNING_SLOTS.includes(normStart)
    const allowedSlots = isMorning ? MORNING_SLOTS : AFTERNOON_SLOTS
    const startIdx = Math.max(0, allowedSlots.indexOf(normStart))

    let endIdx = startIdx
    if (visualSpan !== undefined && visualSpan >= 1) {
      endIdx = Math.min(allowedSlots.length - 1, startIdx + visualSpan - 1)
    } else {
      const effEnd = getEffectiveTaskEndTime(task)
      const foundEnd = allowedSlots.indexOf(effEnd)
      endIdx = foundEnd >= startIdx ? foundEnd : startIdx
    }

    if (resizingTask && resizingTask.taskId === task.id) {
      return {
        canResize: true,
        maxEndIdx: resizingTask.maxEndIdx,
        startSlot: resizingTask.startSlot,
        endSlot: resizingTask.currentEndSlot,
        allowedSlots: resizingTask.allowedSlots,
      }
    }

    // Stacked cards sharing a 1-slot cell cannot vertically expand downward
    if (isMultiInCell && endIdx === startIdx) {
      return {
        canResize: false,
        maxEndIdx: endIdx,
        startSlot: normStart,
        endSlot: allowedSlots[endIdx],
        allowedSlots,
      }
    }

    const taskDates = getDateRangeStrings(task.start_date, task.end_date)
    let maxEmptyEndIdx = endIdx

    for (let idx = endIdx + 1; idx < allowedSlots.length; idx++) {
      const candSlot = allowedSlots[idx]
      let blocked = Boolean(
        hasMultiDayCollision(tasks, task.start_date, task.end_date, normStart, candSlot, task.id)
      )

      if (!blocked) {
        for (const d of taskDates) {
          const cellKey = `${d}_${candSlot}`
          if (d >= weekStartStr && d <= weekEndStr) {
            if (
              multiDayOccupiedSet.has(cellKey) ||
              slaveSlotSet.has(cellKey) ||
              (singleDaySlotMap[cellKey] || []).some((other) => other.id !== task.id)
            ) {
              blocked = true
              break
            }
          } else {
            // Check tasks on dates outside the visible week
            const occupiedOutsideWeek = tasks.some((other) => {
              if (other.id === task.id) return false
              if (d < other.start_date || d > other.end_date) return false
              const otherOccupied = getTaskOccupiedSlots(
                getEffectiveTaskStartTime(other),
                getEffectiveTaskEndTime(other)
              )
              return otherOccupied.includes(candSlot)
            })
            if (occupiedOutsideWeek) {
              blocked = true
              break
            }
          }
        }
      }

      if (blocked) break
      maxEmptyEndIdx = idx
    }

    const canExpandDown = maxEmptyEndIdx > endIdx
    const canShrinkUp = endIdx > startIdx
    return {
      canResize: canExpandDown || canShrinkUp,
      maxEndIdx: maxEmptyEndIdx,
      startSlot: normStart,
      endSlot: allowedSlots[endIdx],
      allowedSlots,
    }
  }

  // Vertical resize handlers (restricted strictly to empty slots below, never crossing Lunch Break)
  const handleResizeStart = (
    task: Task,
    e: React.MouseEvent,
    isMultiInCell: boolean = false,
    visualStartSlot?: string,
    visualSpan?: number
  ) => {
    e.stopPropagation()
    e.preventDefault()

    const bounds = getVerticalResizeBounds(task, isMultiInCell, visualStartSlot, visualSpan)
    if (!bounds.canResize) return

    isResizingRef.current = true
    setResizingTask({
      taskId: task.id,
      startY: e.clientY,
      startSlot: bounds.startSlot,
      initialEndSlot: bounds.endSlot,
      currentEndSlot: bounds.endSlot,
      allowedSlots: bounds.allowedSlots,
      maxEndIdx: bounds.maxEndIdx,
    })
  }

  useEffect(() => {
    if (!resizingTask) return

    const prevCursor = document.body.style.cursor
    const prevUserSelect = document.body.style.userSelect
    document.body.style.cursor = "ns-resize"
    document.body.style.userSelect = "none"

    const handleMouseMove = (e: MouseEvent) => {
      const { startY, startSlot, initialEndSlot, allowedSlots, maxEndIdx } = resizingTask
      const startIdx = allowedSlots.indexOf(startSlot)
      const initEndIdx = allowedSlots.indexOf(initialEndSlot)
      if (startIdx === -1 || initEndIdx === -1) return

      const deltaY = e.clientY - startY
      const step = Math.round(deltaY / 60)
      const newEndIdx = Math.max(startIdx, Math.min(maxEndIdx, initEndIdx + step))
      const newEndSlot = allowedSlots[newEndIdx]

      if (newEndSlot !== resizingTask.currentEndSlot) {
        setResizingTask((prev) => (prev ? { ...prev, currentEndSlot: newEndSlot } : null))
      }
    }

    const handleMouseUp = async () => {
      const { taskId, startSlot, currentEndSlot, initialEndSlot } = resizingTask
      setResizingTask(null)
      // Keep isResizingRef true briefly to swallow any trailing click events
      setTimeout(() => {
        isResizingRef.current = false
      }, 200)

      if (currentEndSlot && currentEndSlot !== initialEndSlot) {
        const prevTasks = tasks
        const resizedTask = tasks.find((t) => t.id === taskId)
        const nextTasks = tasks.map((t) =>
          t.id === taskId ? { ...t, start_time: startSlot, end_time: currentEndSlot } : t
        )

        // Defensive check if a multi-day card expanded vertically on dates outside the visible week
        const { shifts, unplaceableCount } =
          resizedTask && resizedTask.start_date !== resizedTask.end_date
            ? computeSingleDayShiftsForDates(
                nextTasks,
                getDateRangeStrings(resizedTask.start_date, resizedTask.end_date)
              )
            : { shifts: [], unplaceableCount: 0 }

        if (unplaceableCount > 0) {
          showNotification(
            "Tidak dapat memperluas durasi karena seluruh slot pada hari tersebut sudah penuh.",
            "Slot Penuh",
            "warning"
          )
          return
        }

        const shiftMap = new Map(shifts.map((s) => [s.id, s]))

        const prevStorage = new Map<string, { start: string | null; end: string | null }>()
        if (typeof window !== "undefined") {
          const affectedIds = [taskId, ...shifts.map((s) => s.id)]
          affectedIds.forEach((id) => {
            prevStorage.set(id, {
              start: localStorage.getItem(`uno_task_starttime_${id}`),
              end: localStorage.getItem(`uno_task_endtime_${id}`),
            })
          })
          localStorage.setItem(`uno_task_starttime_${taskId}`, startSlot)
          localStorage.setItem(`uno_task_endtime_${taskId}`, currentEndSlot)
          shifts.forEach((s) => {
            localStorage.setItem(`uno_task_starttime_${s.id}`, s.start_time)
            localStorage.setItem(`uno_task_endtime_${s.id}`, s.end_time)
          })
        }

        const rollbackResize = () => {
          if (typeof window !== "undefined") {
            prevStorage.forEach((vals, id) => {
              if (vals.start !== null) localStorage.setItem(`uno_task_starttime_${id}`, vals.start)
              else localStorage.removeItem(`uno_task_starttime_${id}`)
              if (vals.end !== null) localStorage.setItem(`uno_task_endtime_${id}`, vals.end)
              else localStorage.removeItem(`uno_task_endtime_${id}`)
            })
          }
          setTasks(prevTasks)
        }

        lastAutoSyncedSigRef.current = ""
        setTasks(
          nextTasks.map((t) => {
            const s = shiftMap.get(t.id)
            return s ? { ...t, start_time: s.start_time, end_time: s.end_time } : t
          })
        )

        try {
          const [res, shiftsOk] = await Promise.all([
            fetch(`/api/tasks/${taskId}`, {
              method: "PUT",
              headers: getAuthHeaders(true),
              credentials: "include",
              body: JSON.stringify({
                start_time: startSlot,
                end_time: currentEndSlot,
              }),
            }),
            shifts.length > 0 ? persistTaskTimeShifts(shifts) : Promise.resolve(true),
          ])
          if (!res.ok || !shiftsOk) {
            console.error("Error saving task resize on server")
            rollbackResize()
          }
          // No popup notification on resize per user request
        } catch (err) {
          console.error("Error saving task resize:", err)
          rollbackResize()
        }
      }
    }

    window.addEventListener("mousemove", handleMouseMove)
    window.addEventListener("mouseup", handleMouseUp)

    return () => {
      document.body.style.cursor = prevCursor
      document.body.style.userSelect = prevUserSelect
      window.removeEventListener("mousemove", handleMouseMove)
      window.removeEventListener("mouseup", handleMouseUp)
    }
  }, [resizingTask, tasks])

  // Compute right-edge horizontal resize bounds (single-day <-> multi-day & adjust number of days)
  const getHorizontalResizeBounds = (
    task: Task,
    visualStartSlot?: string,
    visualEndSlot?: string
  ): {
    canResize: boolean
    startCol: number
    minEndCol: number
    maxEndCol: number
    startSlot: string
    endSlot: string
    startsBeforeWeek: boolean
    endsAfterWeek: boolean
  } => {
    const startSlot = visualStartSlot || getEffectiveTaskStartTime(task)
    const endSlot = visualEndSlot || getEffectiveTaskEndTime(task)
    const startsBeforeWeek = task.start_date < weekStartStr
    const endsAfterWeek = task.end_date > weekEndStr

    let startCol = 0
    if (!startsBeforeWeek) {
      const foundIdx = weekDays.findIndex((d) => formatDate(d) === task.start_date)
      startCol = foundIdx !== -1 ? foundIdx : 0
    }
    const minEndCol = startCol

    // Scan rightward; existing multi-day cards in the same time slot block extension,
    // while single-day cards are allowed (they will automatically shift downward & sync to DB)
    let maxEndCol = startCol
    for (let col = startCol + 1; col <= 6; col++) {
      const candEndDate = formatDate(weekDays[col])
      if (hasMultiDayCollision(tasks, task.start_date, candEndDate, startSlot, endSlot, task.id)) {
        break
      }
      maxEndCol = col
    }

    const isAlreadyMultiDay = task.start_date !== task.end_date
    const canResize =
      (horizontalResizingTask !== null && horizontalResizingTask.taskId === task.id) ||
      isAlreadyMultiDay ||
      maxEndCol > startCol

    return {
      canResize,
      startCol,
      minEndCol,
      maxEndCol,
      startSlot,
      endSlot,
      startsBeforeWeek,
      endsAfterWeek,
    }
  }

  // Right-edge horizontal resize start handler
  const handleHorizontalResizeStart = (
    task: Task,
    e: React.MouseEvent,
    visualStartSlot?: string,
    visualEndSlot?: string
  ) => {
    e.stopPropagation()
    e.preventDefault()

    const bounds = getHorizontalResizeBounds(task, visualStartSlot, visualEndSlot)
    if (!bounds.canResize) return

    isResizingRef.current = true
    setHorizontalResizingTask({
      taskId: task.id,
      startCol: bounds.startCol,
      initialEndDate: task.end_date,
      currentEndDate: task.end_date,
      startSlot: bounds.startSlot,
      endSlot: bounds.endSlot,
      minEndCol: bounds.minEndCol,
      maxEndCol: bounds.maxEndCol,
      startsBeforeWeek: bounds.startsBeforeWeek,
      endsAfterWeek: bounds.endsAfterWeek,
    })
  }

  useEffect(() => {
    if (!horizontalResizingTask) return

    const prevCursor = document.body.style.cursor
    const prevUserSelect = document.body.style.userSelect
    document.body.style.cursor = "ew-resize"
    document.body.style.userSelect = "none"

    const handleMouseMove = (e: MouseEvent) => {
      const {
        taskId,
        startCol,
        initialEndDate,
        minEndCol,
        maxEndCol,
        startsBeforeWeek,
        endsAfterWeek,
      } = horizontalResizingTask
      const task = tasks.find((t) => t.id === taskId)
      if (!task) return

      const colElements = Array.from(
        document.querySelectorAll<HTMLElement>("[data-day-col-idx]")
      ).sort((a, b) => Number(a.dataset.dayColIdx) - Number(b.dataset.dayColIdx))

      if (colElements.length === 0) return

      let hoveredCol = colElements.length - 1
      for (let i = 0; i < colElements.length; i++) {
        const rect = colElements[i].getBoundingClientRect()
        if (e.clientX <= rect.right + 4) {
          hoveredCol = i
          break
        }
      }

      const targetCol = Math.max(minEndCol, Math.min(maxEndCol, hoveredCol))
      let newEndDate: string
      if (targetCol === 6 && endsAfterWeek) {
        newEndDate = initialEndDate
      } else if (!startsBeforeWeek && targetCol === startCol) {
        newEndDate = task.start_date
      } else {
        newEndDate = formatDate(weekDays[targetCol])
      }

      if (newEndDate !== horizontalResizingTask.currentEndDate) {
        setHorizontalResizingTask((prev) => (prev ? { ...prev, currentEndDate: newEndDate } : null))
      }
    }

    const handleMouseUp = async () => {
      const { taskId, currentEndDate, initialEndDate, startSlot, endSlot } = horizontalResizingTask
      setHorizontalResizingTask(null)
      // Keep isResizingRef true briefly to swallow trailing click events
      setTimeout(() => {
        isResizingRef.current = false
      }, 200)

      if (!currentEndDate || currentEndDate === initialEndDate) return

      const prevTasks = tasks
      const resizedTask = tasks.find((t) => t.id === taskId)
      if (!resizedTask) return

      const finalEndDate = currentEndDate < resizedTask.start_date ? resizedTask.start_date : currentEndDate
      const isResultMultiDay = resizedTask.start_date !== finalEndDate

      // Safety guard: ensure resulting range does not overlap another existing multi-day card
      if (
        hasMultiDayCollision(
          tasks,
          resizedTask.start_date,
          finalEndDate,
          startSlot,
          endSlot,
          taskId
        )
      ) {
        showNotification(
          "Rentang hari bentrok dengan card multi-day lain yang sudah ada di jam tersebut.",
          "Slot Tidak Tersedia",
          "warning"
        )
        return
      }

      const nextTasks = tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              end_date: finalEndDate,
              start_time: startSlot,
              end_time: endSlot,
            }
          : t
      )

      // Shift colliding single-day cards across all days covered by the resulting multi-day card
      const { shifts, unplaceableCount } = isResultMultiDay
        ? computeSingleDayShiftsForDates(
            nextTasks,
            getDateRangeStrings(resizedTask.start_date, finalEndDate)
          )
        : { shifts: [], unplaceableCount: 0 }

      if (unplaceableCount > 0) {
        showNotification(
          "Semua slot waktu pada salah satu hari sudah penuh oleh card multi-day lain sehingga card single-day tidak dapat digeser.",
          "Slot Penuh",
          "warning"
        )
        return
      }

      const shiftMap = new Map(shifts.map((s) => [s.id, s]))

      const prevStorage = new Map<string, { start: string | null; end: string | null }>()
      if (typeof window !== "undefined") {
        const affectedIds = [taskId, ...shifts.map((s) => s.id)]
        affectedIds.forEach((id) => {
          prevStorage.set(id, {
            start: localStorage.getItem(`uno_task_starttime_${id}`),
            end: localStorage.getItem(`uno_task_endtime_${id}`),
          })
        })
        localStorage.setItem(`uno_task_starttime_${taskId}`, startSlot)
        localStorage.setItem(`uno_task_endtime_${taskId}`, endSlot)
        shifts.forEach((s) => {
          localStorage.setItem(`uno_task_starttime_${s.id}`, s.start_time)
          localStorage.setItem(`uno_task_endtime_${s.id}`, s.end_time)
        })
      }

      const rollbackHorizontalResize = () => {
        if (typeof window !== "undefined") {
          prevStorage.forEach((vals, id) => {
            if (vals.start !== null) localStorage.setItem(`uno_task_starttime_${id}`, vals.start)
            else localStorage.removeItem(`uno_task_starttime_${id}`)
            if (vals.end !== null) localStorage.setItem(`uno_task_endtime_${id}`, vals.end)
            else localStorage.removeItem(`uno_task_endtime_${id}`)
          })
        }
        setTasks(prevTasks)
        showNotification(
          "Gagal menyimpan perubahan durasi hari ke server. Perubahan dibatalkan agar data tetap sinkron.",
          "Gagal Menyimpan",
          "error"
        )
      }

      lastAutoSyncedSigRef.current = ""
      setTasks(
        nextTasks.map((t) => {
          const s = shiftMap.get(t.id)
          return s ? { ...t, start_time: s.start_time, end_time: s.end_time } : t
        })
      )

      try {
        const [res, shiftsOk] = await Promise.all([
          fetch(`/api/tasks/${taskId}`, {
            method: "PUT",
            headers: getAuthHeaders(true),
            credentials: "include",
            body: JSON.stringify({
              start_date: resizedTask.start_date,
              end_date: finalEndDate,
              start_time: startSlot,
              end_time: endSlot,
            }),
          }),
          shifts.length > 0 ? persistTaskTimeShifts(shifts) : Promise.resolve(true),
        ])
        if (!res.ok || !shiftsOk) {
          console.error("Error saving horizontal task resize on server")
          rollbackHorizontalResize()
        }
      } catch (err) {
        console.error("Error saving horizontal task resize:", err)
        rollbackHorizontalResize()
      }
    }

    window.addEventListener("mousemove", handleMouseMove)
    window.addEventListener("mouseup", handleMouseUp)

    return () => {
      document.body.style.cursor = prevCursor
      document.body.style.userSelect = prevUserSelect
      window.removeEventListener("mousemove", handleMouseMove)
      window.removeEventListener("mouseup", handleMouseUp)
    }
  }, [horizontalResizingTask, tasks, weekDays])

  // Exact Modal Handlers from app/page.tsx
  const resetForm = () => {
    setNewTask({
      title: "",
      description: "",
      start_date: "",
      end_date: "",
      status: "Not started",
      priority: "medium",
      recurring: "no",
      type: "descriptive",
      start_time: "10:00",
      end_time: "10:00",
    })
    setIsCreateModalOpen(false)
    setEditingTask(null)
  }

  const handleNewTaskClick = (prefillDate?: string, prefillTime?: string) => {
    setEditingTask(null)
    const today = prefillDate || formatDate(new Date())
    const initTime = prefillTime || "10:00"
    setNewTask({
      title: "",
      description: "",
      start_date: today,
      end_date: today,
      status: "Not started",
      priority: "medium",
      recurring: "no",
      type: "descriptive",
      start_time: initTime,
      end_time: initTime,
    })
    setIsCreateModalOpen(true)
  }

  const handleEditTask = (task: Task) => {
    const normStart = getEffectiveTaskStartTime(task)
    const initialEndTime = getEffectiveTaskEndTime(task)

    setNewTask({
      title: task.title,
      description: task.description || "",
      start_date: task.start_date,
      end_date: task.end_date,
      status: task.status,
      priority: task.priority || "medium",
      recurring: task.recurring || "no",
      type: task.type || "descriptive",
      start_time: normStart,
      end_time: initialEndTime,
    })
    setEditingTask(task)
    setIsCreateModalOpen(true)
  }

  const handleCreateTask = async () => {
    if (!newTask.title) return

    try {
      setModalLoading((prev) => ({ ...prev, create: true }))
      const startDate = newTask.start_date || formatDate(new Date())
      const endDate = newTask.end_date && newTask.end_date >= startDate ? newTask.end_date : startDate
      const isMulti = startDate !== endDate

      let finalStart = newTask.start_time || "10:00"
      if (!ALL_SLOTS.includes(finalStart)) finalStart = "10:00"
      const origSlots = getTaskOccupiedSlots(finalStart, newTask.end_time || finalStart)
      let finalEnd = origSlots[origSlots.length - 1]

      // Ensure we never overlap an existing multi-day card
      if (hasMultiDayCollision(tasks, startDate, endDate, finalStart, finalEnd)) {
        const freeSlot = findFreeMultiDaySlot(tasks, startDate, endDate, finalStart, origSlots.length)
        if (!freeSlot) {
          showNotification(
            "Semua slot waktu pada rentang tanggal tersebut sudah ditempati card multi-day lain.",
            "Slot Penuh",
            "warning"
          )
          return
        }
        finalStart = freeSlot.start_time
        finalEnd = freeSlot.end_time
      }

      const taskData = {
        ...newTask,
        start_date: startDate,
        end_date: endDate,
        start_time: finalStart,
        end_time: finalEnd,
      }

      const response = await fetch("/api/tasks", {
        method: "POST",
        headers: getAuthHeaders(true),
        credentials: "include",
        body: JSON.stringify(taskData),
      })

      const data = await response.json()

      if (response.ok) {
        const createdTask: Task = { ...data.task, start_time: finalStart, end_time: finalEnd }
        const nextTasks = [...tasks, createdTask]

        const { shifts } = isMulti
          ? computeSingleDayShiftsForDates(nextTasks, getDateRangeStrings(startDate, endDate))
          : { shifts: [] }
        const shiftMap = new Map(shifts.map((s) => [s.id, s]))

        if (typeof window !== "undefined" && createdTask.id) {
          localStorage.setItem(`uno_task_starttime_${createdTask.id}`, finalStart)
          localStorage.setItem(`uno_task_endtime_${createdTask.id}`, finalEnd)
          shifts.forEach((s) => {
            localStorage.setItem(`uno_task_starttime_${s.id}`, s.start_time)
            localStorage.setItem(`uno_task_endtime_${s.id}`, s.end_time)
          })
        }

        lastAutoSyncedSigRef.current = ""
        setTasks(
          nextTasks.map((t) => {
            const s = shiftMap.get(t.id)
            return s ? { ...t, start_time: s.start_time, end_time: s.end_time } : t
          })
        )
        if (shifts.length > 0) {
          await persistTaskTimeShifts(shifts)
        }
        resetForm()
      } else {
        showNotification(`Failed to create task: ${data.error}`, "Create Task Failed", "error")
      }
    } catch (error) {
      console.error("Error creating task:", error)
      showNotification("Error creating task. Please try again.", "Error", "error")
    } finally {
      setModalLoading((prev) => ({ ...prev, create: false }))
    }
  }

  const handleUpdateTask = async () => {
    if (!editingTask || !newTask.title) return

    try {
      setModalLoading((prev) => ({ ...prev, update: true }))
      const startDate = newTask.start_date || editingTask.start_date
      const endDate = newTask.end_date && newTask.end_date >= startDate ? newTask.end_date : startDate
      const isMulti = startDate !== endDate

      let finalStart = newTask.start_time || getEffectiveTaskStartTime(editingTask)
      if (!ALL_SLOTS.includes(finalStart)) finalStart = "10:00"
      const origSlots = getTaskOccupiedSlots(finalStart, newTask.end_time || finalStart)
      let finalEnd = origSlots[origSlots.length - 1]

      // Ensure edited task never overlaps an existing multi-day card
      if (hasMultiDayCollision(tasks, startDate, endDate, finalStart, finalEnd, editingTask.id)) {
        const freeSlot = findFreeMultiDaySlot(
          tasks,
          startDate,
          endDate,
          finalStart,
          origSlots.length,
          editingTask.id
        )
        if (!freeSlot) {
          showNotification(
            "Semua slot waktu pada rentang tanggal tersebut sudah ditempati card multi-day lain.",
            "Slot Penuh",
            "warning"
          )
          return
        }
        finalStart = freeSlot.start_time
        finalEnd = freeSlot.end_time
      }

      const payload = {
        ...newTask,
        start_date: startDate,
        end_date: endDate,
        start_time: finalStart,
        end_time: finalEnd,
      }

      const response = await fetch(`/api/tasks/${editingTask.id}`, {
        method: "PUT",
        headers: getAuthHeaders(true),
        credentials: "include",
        body: JSON.stringify(payload),
      })

      const data = await response.json()

      if (response.ok) {
        const updatedTask: Task = {
          ...editingTask,
          ...data.task,
          start_date: startDate,
          end_date: endDate,
          start_time: finalStart,
          end_time: finalEnd,
        }
        const nextTasks = tasks.map((t) => (t.id === editingTask.id ? updatedTask : t))

        const { shifts } = isMulti
          ? computeSingleDayShiftsForDates(nextTasks, getDateRangeStrings(startDate, endDate))
          : { shifts: [] }
        const shiftMap = new Map(shifts.map((s) => [s.id, s]))

        if (typeof window !== "undefined") {
          localStorage.setItem(`uno_task_starttime_${editingTask.id}`, finalStart)
          localStorage.setItem(`uno_task_endtime_${editingTask.id}`, finalEnd)
          shifts.forEach((s) => {
            localStorage.setItem(`uno_task_starttime_${s.id}`, s.start_time)
            localStorage.setItem(`uno_task_endtime_${s.id}`, s.end_time)
          })
        }

        lastAutoSyncedSigRef.current = ""
        setTasks(
          nextTasks.map((t) => {
            const s = shiftMap.get(t.id)
            return s ? { ...t, start_time: s.start_time, end_time: s.end_time } : t
          })
        )
        if (shifts.length > 0) {
          await persistTaskTimeShifts(shifts)
        }
        resetForm()
      } else {
        showNotification(`Failed to update task: ${data.error}`, "Update Task Failed", "error")
      }
    } catch (error) {
      console.error("Error updating task:", error)
      showNotification("Error updating task. Please try again.", "Error", "error")
    } finally {
      setModalLoading((prev) => ({ ...prev, update: false }))
    }
  }

  const handleDeleteTask = (taskId: string) => {
    showConfirm({
      title: "Delete Task",
      message: "Are you sure you want to delete this task? This action cannot be undone.",
      confirmText: "Delete",
      cancelText: "Cancel",
      isDanger: true,
      onConfirm: async () => {
        try {
          setModalLoading((prev) => ({ ...prev, delete: true }))
          const response = await fetch(`/api/tasks/${taskId}`, {
            method: "DELETE",
            headers: getAuthHeaders(false),
            credentials: "include",
          })

          if (response.ok) {
            setTasks((prev) => prev.filter((t) => t.id !== taskId))
            resetForm()
            setConfirmModal((prev) => ({ ...prev, isOpen: false }))
          } else {
            showNotification("Failed to delete task", "Error", "error")
          }
        } catch (e) {
          console.error("Failed to delete task", e)
          showNotification("Failed to delete task", "Error", "error")
        } finally {
          setModalLoading((prev) => ({ ...prev, delete: false }))
        }
      },
    })
  }

  const handleDuplicateTask = () => {
    if (!editingTask) return
    setDuplicateLoading(true)
    const baseTitle = editingTask.title.replace(/ \d+$/, "")
    const similarTasks = tasks.filter((t) => t.title.startsWith(baseTitle) && t.type === editingTask.type)
    let maxNum = 1
    similarTasks.forEach((t) => {
      const match = t.title.match(/ (\d+)$/)
      if (match) {
        const num = Number.parseInt(match[1], 10)
        if (num > maxNum) maxNum = num
      }
    })
    const newTitle = `${baseTitle} ${maxNum + 1}`
    const isMulti = editingTask.start_date !== editingTask.end_date
    let dupStart = getEffectiveTaskStartTime(editingTask)
    let dupEnd = getEffectiveTaskEndTime(editingTask)
    if (isMulti) {
      const span = getTaskOccupiedSlots(dupStart, dupEnd).length
      const freeSlot = findFreeMultiDaySlot(tasks, editingTask.start_date, editingTask.end_date, dupStart, span)
      if (!freeSlot) {
        setDuplicateLoading(false)
        showNotification(
          "Semua slot waktu pada rentang tanggal tersebut sudah ditempati card multi-day lain.",
          "Slot Penuh",
          "warning"
        )
        return
      }
      dupStart = freeSlot.start_time
      dupEnd = freeSlot.end_time
    }

    const newTaskData = {
      ...editingTask,
      id: undefined,
      created_at: undefined,
      updated_at: undefined,
      title: newTitle,
      type: editingTask.type,
      start_time: dupStart,
      end_time: dupEnd,
    }
    fetch("/api/tasks", {
      method: "POST",
      headers: getAuthHeaders(true),
      credentials: "include",
      body: JSON.stringify(newTaskData),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.task) {
          if (typeof window !== "undefined") {
            localStorage.setItem(`uno_task_starttime_${data.task.id}`, dupStart)
            localStorage.setItem(`uno_task_endtime_${data.task.id}`, dupEnd)
          }
          lastAutoSyncedSigRef.current = ""
          setTasks((prev) => [...prev, { ...data.task, start_time: dupStart, end_time: dupEnd }])
        }
        setIsCreateModalOpen(false)
        resetForm()
      })
      .finally(() => setDuplicateLoading(false))
  }

  // Exact + Add weekly handler from app/page.tsx
  const handleRecurringTasksClick = () => {
    const prevWeekStart = formatDate(previousWeek[0])
    const prevWeekEnd = formatDate(previousWeek[6])
    const recurringTasksFromPrevWeek = tasks.filter(
      (task) =>
        task.start_date &&
        task.start_date >= prevWeekStart &&
        task.start_date <= prevWeekEnd &&
        task.recurring === "weekly",
    )

    if (recurringTasksFromPrevWeek.length === 0) {
      showNotification("No weekly recurring tasks found in the previous week.", "Weekly Tasks", "info")
      return
    }

    const currentWeekStart = formatDate(weekDays[0])
    const currentWeekEnd = formatDate(weekDays[6])

    const tasksToAdd: Task[] = []

    recurringTasksFromPrevWeek.forEach((task) => {
      const taskExistsInCurrentWeek = tasks.some(
        (t) => t.title === task.title && t.start_date >= currentWeekStart && t.start_date <= currentWeekEnd,
      )

      if (!taskExistsInCurrentWeek) {
        const originalDayIndex = previousWeek.findIndex((d) => formatDate(d) === task.start_date)
        if (originalDayIndex !== -1) {
          const newStartDate = formatDate(weekDays[originalDayIndex])
          const duration = getDaysDifference(task.start_date, task.end_date)
          const newEndDate = addDays(newStartDate, duration)

          // Preserve exact start_time and end_time (time position and slot span)
          const effectiveStart = getEffectiveTaskStartTime(task)
          const effectiveEnd = getEffectiveTaskEndTime(task)

          tasksToAdd.push({
            ...task,
            start_date: newStartDate,
            end_date: newEndDate,
            start_time: effectiveStart,
            end_time: effectiveEnd,
            status: task.status === "Meeting" || task.status === "Holiday" ? task.status : "Not started",
            type: task.type,
            description: task.type === "checklist" ? "" : task.description,
          })
        }
      }
    })

    if (tasksToAdd.length === 0) {
      showNotification("All weekly recurring tasks from the previous week are already present this week.", "Weekly Tasks", "info")
      return
    }

    setRecurringType("weekly")
    setRecurringTasksToAdd(tasksToAdd)
    setIsRecurringModalOpen(true)
  }

  const handleConfirmRecurringTasks = async () => {
    if (recurringTasksToAdd.length === 0) return

    try {
      setModalLoading((prev) => ({ ...prev, recurring: true }))
      const tasksToCreate = recurringTasksToAdd.map((task) => {
        const { id, created_at, updated_at, ...rest } = task
        return rest
      })
      const response = await fetch("/api/tasks/recurring", {
        method: "POST",
        headers: getAuthHeaders(true),
        credentials: "include",
        body: JSON.stringify({ tasks: tasksToCreate }),
      })

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(`HTTP ${response.status}: ${errorText}`)
      }

      const data = await response.json()

      if (data.error) {
        throw new Error(data.error)
      }

      // Persist start_time and end_time to localStorage for fast access
      if (typeof window !== "undefined" && Array.isArray(data.tasks)) {
        data.tasks.forEach((createdTask: Task) => {
          if (createdTask.id) {
            if (createdTask.start_time) {
              localStorage.setItem(`uno_task_starttime_${createdTask.id}`, createdTask.start_time)
            }
            if (createdTask.end_time) {
              localStorage.setItem(`uno_task_endtime_${createdTask.id}`, createdTask.end_time)
            }
          }
        })
      }

      lastAutoSyncedSigRef.current = ""
      setTasks([...tasks, ...data.tasks])
      setIsRecurringModalOpen(false)
      setRecurringTasksToAdd([])
      showNotification(
        `Successfully added ${data.tasks.length} weekly recurring task(s) with preserved time positions!`,
        "Weekly Tasks Added",
        "success"
      )
    } catch (error) {
      console.error("Error creating recurring tasks:", error)
      showNotification(`Failed to create recurring tasks: ${error instanceof Error ? error.message : "Unknown error"}`, "Error", "error")
    } finally {
      setModalLoading((prev) => ({ ...prev, recurring: false }))
    }
  }

  // 2-Step Verification Words & Handlers to delete weekly tasks in current week
  const VERIFICATION_WORDS = [
    "breeze", "harbor", "canvas", "orbit", "puzzle", "ember", "falcon",
    "meadow", "zenith", "shadow", "timber", "canyon", "pebble", "willow",
    "beacon", "ripple", "cobalt", "anchor", "spark", "forest", "valley"
  ]

  const getRandomVerificationWord = () => {
    return VERIFICATION_WORDS[Math.floor(Math.random() * VERIFICATION_WORDS.length)]
  }

  const currentWeekWeeklyCount = useMemo(() => {
    const currentWeekStart = formatDate(weekDays[0])
    const currentWeekEnd = formatDate(weekDays[6])
    return tasks.filter(
      (task) =>
        task.start_date &&
        task.start_date >= currentWeekStart &&
        task.start_date <= currentWeekEnd &&
        task.recurring === "weekly"
    ).length
  }, [tasks, weekDays])

  const handleOpenDeleteWeeklyModal = () => {
    const currentWeekStart = formatDate(weekDays[0])
    const currentWeekEnd = formatDate(weekDays[6])
    const weeklyInCurrentWeek = tasks.filter(
      (task) =>
        task.start_date &&
        task.start_date >= currentWeekStart &&
        task.start_date <= currentWeekEnd &&
        task.recurring === "weekly"
    )
    setWeeklyTasksToDelete(weeklyInCurrentWeek)
    setDeleteWeeklyStep(1)
    setVerificationWord(getRandomVerificationWord())
    setInputVerificationWord("")
    setIsDeleteWeeklyModalOpen(true)
  }

  const handleProceedToStep2 = () => {
    setVerificationWord(getRandomVerificationWord())
    setInputVerificationWord("")
    setDeleteWeeklyStep(2)
  }

  const handleConfirmDeleteWeeklyTasks = async () => {
    if (weeklyTasksToDelete.length === 0) return
    if (inputVerificationWord.trim().toLowerCase() !== verificationWord) return

    try {
      setDeleteWeeklyLoading(true)
      const idsToDelete = weeklyTasksToDelete.map((t) => t.id)

      const response = await fetch("/api/tasks", {
        method: "DELETE",
        headers: getAuthHeaders(true),
        credentials: "include",
        body: JSON.stringify({ ids: idsToDelete }),
      })

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(`HTTP ${response.status}: ${errorText}`)
      }

      // Clean up localStorage for deleted tasks
      if (typeof window !== "undefined") {
        idsToDelete.forEach((id) => {
          localStorage.removeItem(`uno_task_starttime_${id}`)
          localStorage.removeItem(`uno_task_endtime_${id}`)
        })
      }

      // Update state
      const idSet = new Set(idsToDelete)
      setTasks((prev) => prev.filter((t) => !idSet.has(t.id)))

      setIsDeleteWeeklyModalOpen(false)
      showNotification(
        `Successfully deleted ${idsToDelete.length} weekly recurring task(s) for this week!`,
        "Weekly Tasks Deleted",
        "success"
      )
    } catch (error) {
      console.error("Error deleting weekly tasks:", error)
      showNotification(
        `Failed to delete weekly tasks: ${error instanceof Error ? error.message : "Unknown error"}`,
        "Error",
        "error"
      )
    } finally {
      setDeleteWeeklyLoading(false)
    }
  }

  // Format month and range labels
  const monthYearLabel = weekDays[0].toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  })

  const weekRangeLabel = `${weekDays[0].toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  })} - ${weekDays[6].toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  })}`


  const whiteBgStyle = (
    <style
      dangerouslySetInnerHTML={{
        __html: `
          html, body {
            background-color: #ffffff !important;
            background: #ffffff !important;
          }
          body > div:first-child, main {
            background-color: #ffffff !important;
            background: #ffffff !important;
          }
          [data-radix-dialog-overlay] {
            background-color: rgba(0, 0, 0, 0.45) !important;
            background: rgba(0, 0, 0, 0.45) !important;
            backdrop-filter: blur(4px) !important;
            -webkit-backdrop-filter: blur(4px) !important;
            position: fixed !important;
            inset: 0 !important;
            z-index: 50 !important;
          }
        `,
      }}
    />
  )

  // Clean pure white state while verifying session (no full-screen spinner overlay)
  if (authChecking) {
    return (
      <>
        {whiteBgStyle}
        <div className="min-h-screen w-full bg-white" />
      </>
    )
  }

  // Mandatory Personal Login / First-Time Initial Password Setup Gate (strictly tied to Daffi Admin)
  if (!currentUser) {
    const isInitialSetup = Boolean(authStatus?.needsInitialSetup)
    const ownerName = authStatus?.owner?.name || "Daffi"
    const ownerAvatar = authStatus?.owner?.avatar

    return (
      <>
        {whiteBgStyle}
        <div className="min-h-[82vh] w-full bg-white text-gray-900 font-sans antialiased flex items-center justify-center px-4 py-10">
          <div className="w-full max-w-[380px] bg-white rounded-3xl border border-gray-200/90 shadow-sm p-7 space-y-6">
            {/* Brand Logo */}
            <div className="flex flex-col items-center gap-3">
              <img
                src="/Uno_logo.png"
                alt="Uno Logo"
                className="h-9 w-auto object-contain"
              />
            </div>

            {/* Locked Owner Identity Card (Single-Account Daffi Admin) */}
            <div className="flex items-center gap-3.5 p-3 rounded-2xl bg-gray-50/90 border border-gray-100">
              <div className="w-11 h-11 rounded-full overflow-hidden shrink-0 ring-2 ring-blue-500/20 bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-white text-sm font-bold shadow-2xs">
                {ownerAvatar ? (
                  <img src={ownerAvatar} alt={ownerName} className="w-full h-full object-cover" />
                ) : (
                  ownerName.charAt(0).toUpperCase()
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-bold text-gray-900 truncate">{ownerName}</p>
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded-full shrink-0">
                    <ShieldCheck className="w-3 h-3" />
                    Admin
                  </span>
                </div>
                <p className="text-[11px] text-gray-500 truncate mt-0.5">
                  Personal Calendar · Single Account
                </p>
              </div>
            </div>

            {/* Title & Description */}
            <div className="space-y-1 text-center">
              <h1 className="text-lg font-bold text-gray-900 tracking-tight">
                {isInitialSetup ? "Set Initial Password" : `Welcome back, ${ownerName}`}
              </h1>
              <p className="text-xs text-gray-500 leading-relaxed">
                {isInitialSetup
                  ? "Create your first-time admin password to protect and unlock your calendar."
                  : "Enter your password to view and manage your schedule."}
              </p>
            </div>

            {authError && (
              <div className="p-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            {isInitialSetup ? (
              <form onSubmit={handleSetupPasswordSubmit} className="space-y-4">
                <div>
                  <Label htmlFor="setup-password" className="text-xs font-semibold text-gray-700">
                    Initial Password
                  </Label>
                  <div className="relative mt-1">
                    <Lock className="w-4 h-4 text-gray-400 absolute left-3 top-2.5 pointer-events-none" />
                    <Input
                      id="setup-password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      autoFocus
                      placeholder="Minimum 6 characters"
                      value={authForm.password}
                      onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                      className="pl-9 pr-9 text-xs rounded-xl h-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-2.5 text-gray-400 hover:text-gray-600 cursor-pointer"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <Label htmlFor="setup-confirm-password" className="text-xs font-semibold text-gray-700">
                    Confirm Password
                  </Label>
                  <div className="relative mt-1">
                    <Lock className="w-4 h-4 text-gray-400 absolute left-3 top-2.5 pointer-events-none" />
                    <Input
                      id="setup-confirm-password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      placeholder="Repeat initial password"
                      value={authForm.confirmPassword}
                      onChange={(e) => setAuthForm({ ...authForm, confirmPassword: e.target.value })}
                      className="pl-9 text-xs rounded-xl h-9"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={authForm.remember30Days}
                    onChange={(e) => setAuthForm({ ...authForm, remember30Days: e.target.checked })}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                  />
                  <span className="font-medium">Remember me for 30 days</span>
                </label>

                <Button
                  type="submit"
                  disabled={authLoading}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white rounded-xl h-10 text-xs font-semibold shadow-sm shadow-blue-200 cursor-pointer"
                >
                  {authLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    "Set Password & Unlock"
                  )}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <Label htmlFor="gate-password" className="text-xs font-semibold text-gray-700">
                    Password
                  </Label>
                  <div className="relative mt-1">
                    <Lock className="w-4 h-4 text-gray-400 absolute left-3 top-2.5 pointer-events-none" />
                    <Input
                      id="gate-password"
                      type={showPassword ? "text" : "password"}
                      required
                      autoFocus
                      placeholder="Enter your password"
                      value={authForm.password}
                      onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                      className="pl-9 pr-9 text-xs rounded-xl h-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-2.5 text-gray-400 hover:text-gray-600 cursor-pointer"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={authForm.remember30Days}
                    onChange={(e) => setAuthForm({ ...authForm, remember30Days: e.target.checked })}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                  />
                  <span className="font-medium">Remember me for 30 days</span>
                </label>

                <Button
                  type="submit"
                  disabled={authLoading}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white rounded-xl h-10 text-xs font-semibold shadow-sm shadow-blue-200 cursor-pointer"
                >
                  {authLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Unlock Calendar"}
                </Button>
              </form>
            )}

            <p className="text-[11px] text-gray-400 text-center pt-1 border-t border-gray-100">
              Private workspace locked to <span className="font-semibold text-gray-600">{ownerName}</span>.
            </p>
          </div>
        </div>
      </>
    )
  }

  return (
    <>
      {whiteBgStyle}
      <div className="w-full bg-white text-gray-900 font-sans antialiased flex flex-col gap-4">
        <div className="w-full flex flex-col gap-4">
          {/* Top Header: Clean Uno_logo on left, Search, + Add weekly, and User profile on right */}
          <header className="flex items-center justify-between gap-4 py-1">
            {/* Brand Logo: Clean Uno_logo.png */}
            <div className="flex items-center gap-3">
              <img
                src="/Uno_logo.png"
                alt="Uno Logo"
                className="h-8 sm:h-9 w-auto object-contain cursor-pointer transition-transform hover:scale-105"
              />
            </div>

            {/* Right utility items */}
            <div className="flex items-center gap-3">
              {/* Search */}
              <div className="relative flex items-center bg-gray-50 border border-gray-200/90 rounded-full px-3.5 py-1.5 w-48 sm:w-60 focus-within:ring-2 focus-within:ring-indigo-300 shadow-2xs">
                <Search className="w-3.5 h-3.5 text-gray-400 mr-2 shrink-0" />
                <input
                  type="text"
                  placeholder="Search tasks..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="bg-transparent text-xs text-gray-700 outline-none w-full placeholder:text-gray-400"
                />
              </div>

              {/* + Add weekly Button */}
              <button
                onClick={handleRecurringTasksClick}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-gray-300 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-800 shadow-2xs transition-all active:scale-95"
              >
                <span>+ Add weekly</span>
              </button>

              {/* + New Button */}
              <button
                onClick={() => handleNewTaskClick()}
                className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-4 py-1.5 rounded-full shadow-md shadow-blue-200 transition-all active:scale-95 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New</span>
              </button>

              {/* Combined Profile Account & Settings Dropdown (Image 2) */}
              <Popover open={isProfileDropdownOpen} onOpenChange={setIsProfileDropdownOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="relative flex items-center justify-center w-9 h-9 rounded-full ring-2 ring-blue-500/20 hover:ring-blue-500/40 transition-all cursor-pointer shrink-0 overflow-hidden shadow-2xs active:scale-95"
                    title={currentUser ? `${currentUser.name} (${currentUser.email})` : "Account & Settings"}
                  >
                    {authChecking ? (
                      <div className="w-full h-full bg-blue-50 flex items-center justify-center">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                      </div>
                    ) : currentUser?.avatar ? (
                      <img
                        src={currentUser.avatar}
                        alt={currentUser.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-white text-xs font-bold">
                        {currentUser ? (
                          currentUser.name.charAt(0).toUpperCase()
                        ) : (
                          <User className="w-4 h-4 text-white" />
                        )}
                      </div>
                    )}
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  sideOffset={8}
                  className="w-64 p-2 bg-white rounded-2xl shadow-xl border border-gray-100 z-50 animate-in fade-in-50 zoom-in-95 duration-150"
                >
                  {/* Account Header */}
                  <div className="p-2.5 bg-gray-50/90 rounded-xl mb-1.5 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileDropdownOpen(false)
                        openProfileModal()
                      }}
                      className="group relative w-10 h-10 rounded-full overflow-hidden bg-blue-100 shrink-0 flex items-center justify-center cursor-pointer ring-1 ring-gray-200 hover:ring-blue-500 transition-all shadow-2xs active:scale-95"
                      title="Click to change profile photo"
                    >
                      {currentUser.avatar ? (
                        <img src={currentUser.avatar} alt="Avatar" className="w-full h-full object-cover" />
                      ) : (
                        <User className="w-5 h-5 text-blue-600" />
                      )}
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <Camera className="w-4 h-4 text-white" />
                      </div>
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-bold text-gray-900 truncate">
                          {currentUser.name}
                        </p>
                        <span className="text-[9px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.2 rounded-full">
                          Admin
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-500 truncate">
                        {currentUser.email}
                      </p>
                    </div>
                  </div>

                  {/* Settings section matching Image 2 */}
                  <div className="py-1">
                    <p className="px-2.5 py-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                      Settings
                    </p>
                    <Link
                      href="/settings"
                      onClick={() => setIsProfileDropdownOpen(false)}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer"
                    >
                      <Tag className="w-3.5 h-3.5 text-gray-400" />
                      <span>Manage Statuses</span>
                    </Link>
                    <Link
                      href="/colors"
                      onClick={() => setIsProfileDropdownOpen(false)}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer"
                    >
                      <Palette className="w-3.5 h-3.5 text-gray-400" />
                      <span>Manage Color</span>
                    </Link>
                  </div>

                  <div className="h-px bg-gray-100 my-1" />

                  {/* Weekly schedule actions */}
                  <div className="py-1">
                    <p className="px-2.5 py-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                      Weekly Schedule
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileDropdownOpen(false)
                        handleOpenDeleteWeeklyModal()
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer text-left group"
                    >
                      <div className="flex items-center gap-2.5">
                        <CalendarX className="w-3.5 h-3.5 text-rose-500 group-hover:scale-110 transition-transform" />
                        <span>Delete Weekly Tasks</span>
                      </div>
                      {currentWeekWeeklyCount > 0 && (
                        <span className="text-[10px] font-semibold text-rose-600 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded-full">
                          {currentWeekWeeklyCount}
                        </span>
                      )}
                    </button>
                  </div>

                  <div className="h-px bg-gray-100 my-1" />

                  {/* Account actions */}
                  <div className="py-1">
                    <p className="px-2.5 py-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                      Account
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileDropdownOpen(false)
                        openProfileModal()
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer text-left"
                    >
                      <div className="flex items-center gap-2.5">
                        <Camera className="w-3.5 h-3.5 text-blue-600" />
                        <span>Change Photo</span>
                      </div>
                      <span className="text-[10px] text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded-full font-medium">
                        Edit
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileDropdownOpen(false)
                        openProfileModal()
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer text-left"
                    >
                      <Settings className="w-3.5 h-3.5 text-gray-400" />
                      <span>Profile & Password</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileDropdownOpen(false)
                        handleLogout()
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer text-left"
                    >
                      <LogOut className="w-3.5 h-3.5 text-rose-500" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          </header>

          {/* Main Calendar View: Fixed Width per Day & Consistent Multi-Day Cards */}
          <section className="bg-white rounded-3xl border border-gray-200/90 p-4 sm:p-5 shadow-sm flex flex-col">
            {/* Calendar Header Controls */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                {/* Dynamic Month Year */}
                <h2 className="text-base sm:text-lg font-bold text-gray-900 tracking-tight">
                  {monthYearLabel}
                </h2>
                {/* Dynamic Week Range */}
                <span className="text-[11px] text-gray-500 font-medium bg-gray-100 px-2.5 py-0.5 rounded-full">
                  {weekRangeLabel}
                </span>
                {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500" />}
              </div>

              {/* Navigation and Action Buttons */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {/* Prev / Next Week Controls */}
                <div className="flex items-center gap-1 mr-1">
                  <button
                    onClick={handlePrevWeek}
                    className="w-7 h-7 rounded-full border border-gray-200 bg-white hover:bg-gray-50 flex items-center justify-center text-gray-600 transition-colors shadow-2xs cursor-pointer"
                    title="Previous Week"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={handleNextWeek}
                    className="w-7 h-7 rounded-full border border-gray-200 bg-white hover:bg-gray-50 flex items-center justify-center text-gray-600 transition-colors shadow-2xs cursor-pointer"
                    title="Next Week"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Today Button */}
                <button
                  onClick={handleToday}
                  className="px-3 py-1 rounded-full border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-100 transition-colors shadow-2xs active:scale-95 cursor-pointer"
                >
                  Today
                </button>

                {/* Interactive Date Picker (matching edit task popup) */}
                <DatePicker
                  value={formatDate(currentWeekDate)}
                  onChange={(dateStr) => {
                    if (dateStr) {
                      const [y, m, d] = dateStr.split("-").map(Number)
                      setCurrentWeekDate(new Date(y, m - 1, d))
                    } else {
                      setCurrentWeekDate(new Date())
                    }
                  }}
                  placeholder="Pick Date"
                  position="bottom-right"
                  variant="pill"
                />
              </div>
            </div>

            {/* Calendar Table Grid with strictly FIXED width per day */}
            <div className="overflow-x-auto">
              <div className="min-w-[1040px]">
                {/* 1. Day Headers Row (Mathematically 100% equal fixed width) */}
                <div
                  className="grid gap-2 mb-2 items-center"
                  style={{ gridTemplateColumns: GRID_TEMPLATE }}
                >
                  <div className="w-[56px] min-w-[56px]" />
                  {weekDays.map((day, idx) => {
                    const dayName = day.toLocaleDateString("en-US", { weekday: "short" })
                    const dayNum = day.getDate()
                    const dateStr = formatDate(day)
                    const isToday = dateStr === todayDateStr

                    return (
                      <div
                        key={idx}
                        data-day-col-idx={idx}
                        className={`text-center py-1.5 px-1 rounded-xl text-xs font-semibold transition-all min-w-0 w-full overflow-hidden ${
                          isToday
                            ? "bg-blue-600 text-white shadow-sm shadow-blue-300"
                            : "text-gray-600 hover:bg-gray-50"
                        }`}
                      >
                        <div className="flex items-center justify-center gap-1 truncate">
                          <span>{dayName}</span>
                          <span
                            className={`text-[11px] ${
                              isToday ? "font-bold text-white" : "font-normal text-gray-400"
                            }`}
                          >
                            {dayNum}
                          </span>
                        </div>
                        {isToday && (
                          <span className="text-[9px] font-medium tracking-wide uppercase block -mt-0.5 opacity-90 truncate">
                            Today
                          </span>
                        )}
                      </div>
                    )
                  })}
                </div>

                {/* 2. Unified Morning (09:00-11:00), Lunch Break (12:00-13:00), & Afternoon (13:00-17:00) Grids */}
                {(() => {
                  const renderSingleDayTaskCard = (
                    task: Task,
                    isMultiInCell: boolean = false,
                    spanCount: number = 1,
                    visualSlot?: string
                  ) => {
                    const statusHex =
                      statusOptions[task.status]?.hex ||
                      (task.status.toLowerCase() === "done"
                        ? "#0bc144"
                        : isTaskSkipped(task)
                        ? "#7ed321"
                        : task.status.toLowerCase() === "pending"
                        ? "#ec4899"
                        : undefined)
                    const theme = getCardTheme(task.status, statusHex)
                    const verticalBounds = getVerticalResizeBounds(task, isMultiInCell, visualSlot, spanCount)
                    const horizontalBounds = getHorizontalResizeBounds(
                      task,
                      verticalBounds.startSlot,
                      verticalBounds.endSlot
                    )
                    const isActiveResizing =
                      resizingTask?.taskId === task.id || horizontalResizingTask?.taskId === task.id

                    return (
                      <div
                        key={task.id}
                        draggable={!resizingTask && !horizontalResizingTask}
                        onDragStart={(e) => {
                          e.stopPropagation()
                          e.dataTransfer.setData("text/plain", task.id)
                          dragGrabColOffsetRef.current = 0
                          draggedTaskRef.current = task
                          setDraggedTask(task)
                        }}
                        onDragEnd={() => {
                          draggedTaskRef.current = null
                          dragGrabColOffsetRef.current = 0
                          setDraggedTask(null)
                          setDropTarget(null)
                        }}
                        onClick={(e) => {
                          if (isResizingRef.current) {
                            e.stopPropagation()
                            e.preventDefault()
                            return
                          }
                          e.stopPropagation()
                          handleEditTask(task)
                        }}
                        style={{
                          ...theme.cardStyle,
                          pointerEvents: draggedTask && draggedTask.id !== task.id ? "none" : "auto",
                        }}
                        className={`rounded-2xl px-3 py-2 border shadow-2xs hover:shadow-md transition-all duration-150 cursor-grab active:cursor-grabbing flex flex-col justify-between group/card overflow-hidden min-w-0 w-full relative ${
                          draggedTask?.id === task.id ? "opacity-40 scale-95" : ""
                        } ${isActiveResizing ? "ring-2 ring-blue-400/70 shadow-md" : ""} ${
                          spanCount > 1
                            ? "h-full min-h-[116px]"
                            : isMultiInCell
                            ? "min-h-[46px]"
                            : "h-full min-h-[50px]"
                        }`}
                      >
                        <div className="space-y-1">
                          <h4
                            className={`text-[13px] font-bold ${
                              spanCount > 1
                                ? "line-clamp-4 break-words leading-snug"
                                : isMultiInCell
                                ? "truncate leading-tight"
                                : "line-clamp-2 sm:line-clamp-3 break-words leading-snug"
                            } tracking-tight group-hover/card:opacity-80 transition-opacity`}
                            style={theme.textStyle}
                            title={task.title}
                          >
                            {task.title}
                          </h4>
                        </div>

                        <div className="flex items-center justify-between mt-1">
                          <Popover
                            open={openPopovers[task.id] || false}
                            onOpenChange={(open) => setOpenPopovers((prev) => ({ ...prev, [task.id]: open }))}
                          >
                            <PopoverTrigger asChild>
                              <button
                                type="button"
                                onClick={(e) => e.stopPropagation()}
                                className="text-[10px] font-bold text-white px-2 py-0.5 rounded-full shrink-0 shadow-2xs hover:opacity-90 active:scale-95 transition-all truncate max-w-full cursor-pointer leading-tight"
                                style={{
                                  backgroundColor: theme.badgeBg,
                                }}
                                title="Click to quick change status"
                              >
                                {task.status}
                              </button>
                            </PopoverTrigger>
                            <PopoverContent
                              className="w-[440px] sm:w-[500px] p-3.5 sm:p-4 bg-white rounded-2xl shadow-2xl border border-gray-100 z-50 animate-in fade-in-50 zoom-in-95 duration-150"
                              align="start"
                              sideOffset={6}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="flex gap-3 sm:gap-4">
                                {Object.entries(groupedStatuses).map((entry) => {
                                  const [columnName, categories] = entry as [string, { [key: string]: string[] }]
                                  return (
                                    <div key={columnName} className="flex-1 space-y-3">
                                      {Object.entries(categories).map(([category, statuses]) => {
                                        if (statuses.length === 0) return null
                                        return (
                                          <div key={category} className="space-y-1">
                                            <div className="px-2.5 py-1.5 text-xs font-bold text-gray-500 bg-gray-50/90 rounded-lg">
                                              {category}
                                            </div>
                                            <div className="space-y-1">
                                              {statuses.map((status: string) => (
                                                <button
                                                  key={status}
                                                  type="button"
                                                  className={`w-full text-left px-2.5 py-1.5 text-[13px] font-medium hover:bg-gray-100 rounded-lg flex items-center gap-2.5 cursor-pointer transition-colors ${
                                                    task.status === status ? "bg-blue-50/90 font-bold text-blue-950" : ""
                                                  }`}
                                                  onClick={(e) => {
                                                    e.stopPropagation()
                                                    handleQuickStatusChange(task.id, status)
                                                  }}
                                                >
                                                  <div
                                                    className="w-3.5 h-3.5 rounded-full shrink-0 shadow-2xs"
                                                    style={{
                                                      backgroundColor:
                                                        statusOptions[status]?.hex || "#888",
                                                    }}
                                                  />
                                                  <span className="truncate text-gray-800">{status}</span>
                                                </button>
                                              ))}
                                            </div>
                                          </div>
                                        )
                                      })}
                                    </div>
                                  )
                                })}
                              </div>
                            </PopoverContent>
                          </Popover>
                        </div>

                        {/* Bottom vertical resize handle: ONLY rendered when slot below is empty (or card can shrink up) */}
                        {verticalBounds.canResize && (
                          <div
                            data-resize-handle="vertical"
                            className="absolute bottom-0 left-0 right-2.5 h-2.5 cursor-ns-resize z-30 select-none"
                            onMouseDown={(e) =>
                              handleResizeStart(task, e, isMultiInCell, visualSlot, spanCount)
                            }
                            onClick={(e) => {
                              e.stopPropagation()
                              e.preventDefault()
                            }}
                            onMouseUp={(e) => {
                              e.stopPropagation()
                              e.preventDefault()
                            }}
                          />
                        )}

                        {/* Right-edge horizontal resize handle: drag right to convert into multi-day */}
                        {horizontalBounds.canResize && (
                          <div
                            data-resize-handle="horizontal"
                            className="absolute top-1.5 bottom-1.5 right-0 w-2.5 cursor-ew-resize z-30 select-none"
                            onMouseDown={(e) =>
                              handleHorizontalResizeStart(
                                task,
                                e,
                                verticalBounds.startSlot,
                                verticalBounds.endSlot
                              )
                            }
                            onClick={(e) => {
                              e.stopPropagation()
                              e.preventDefault()
                            }}
                            onMouseUp={(e) => {
                              e.stopPropagation()
                              e.preventDefault()
                            }}
                          />
                        )}
                      </div>
                    )
                  }

                  const renderMultiDayTaskCard = (
                    item: PlacedMultiDayItem,
                    sessionSlots: typeof MORNING_TIME_SLOTS
                  ) => {
                    const statusHex =
                      statusOptions[item.task.status]?.hex ||
                      (item.task.status.toLowerCase() === "done"
                        ? "#0bc144"
                        : isTaskSkipped(item.task)
                        ? "#7ed321"
                        : item.task.status.toLowerCase() === "pending"
                        ? "#ec4899"
                        : undefined)
                    const theme = getCardTheme(item.task.status, statusHex)
                    const totalDays = getDaysDifference(item.task.start_date, item.task.end_date) + 1
                    const verticalBounds = getVerticalResizeBounds(
                      item.task,
                      false,
                      item.startTime,
                      item.rowSpan
                    )
                    const horizontalBounds = getHorizontalResizeBounds(
                      item.task,
                      item.startTime,
                      item.endTime
                    )
                    const isActiveResizing =
                      resizingTask?.taskId === item.task.id ||
                      horizontalResizingTask?.taskId === item.task.id

                    const resolveSelfDropCell = (e: React.DragEvent<HTMLDivElement>) => {
                      const rect = e.currentTarget.getBoundingClientRect()
                      const relX = Math.max(0, Math.min(0.9999, (e.clientX - rect.left) / rect.width))
                      const relY = Math.max(0, Math.min(0.9999, (e.clientY - rect.top) / rect.height))
                      const colOffset = Math.floor(relX * item.colSpan)
                      const rowOffset = Math.floor(relY * item.rowSpan)
                      const targetCol = Math.min(6, item.startCol + colOffset)
                      const targetRow = Math.min(sessionSlots.length - 1, item.startRowIdx + rowOffset)
                      return {
                        targetDateStr: formatDate(weekDays[targetCol]),
                        targetSlot: sessionSlots[targetRow].slot,
                      }
                    }

                    return (
                      <div
                        key={`multi-${item.task.id}`}
                        draggable={!resizingTask && !horizontalResizingTask}
                        onDragStart={(e) => {
                          e.stopPropagation()
                          e.dataTransfer.setData("text/plain", item.task.id)
                          // Preserve the exact day column offset where the user grabbed this multi-day card
                          const rect = e.currentTarget.getBoundingClientRect()
                          const relX = Math.max(0, Math.min(0.9999, (e.clientX - rect.left) / rect.width))
                          const localColOffset = Math.floor(relX * item.colSpan)
                          const preWeekDays =
                            item.task.start_date < weekStartStr
                              ? getDaysDifference(item.task.start_date, weekStartStr)
                              : 0
                          dragGrabColOffsetRef.current = preWeekDays + localColOffset
                          draggedTaskRef.current = item.task
                          setDraggedTask(item.task)
                        }}
                        onDragEnd={() => {
                          draggedTaskRef.current = null
                          dragGrabColOffsetRef.current = 0
                          setDraggedTask(null)
                          setDropTarget(null)
                        }}
                        onDragOver={(e) => {
                          const activeDragged = draggedTaskRef.current || draggedTask
                          if (!activeDragged) return
                          e.stopPropagation()
                          if (activeDragged.id === item.task.id) {
                            const { targetDateStr, targetSlot } = resolveSelfDropCell(e)
                            const blocked = Boolean(getDropPlacement(activeDragged, targetDateStr, targetSlot).collidingMulti)
                            e.preventDefault()
                            e.dataTransfer.dropEffect = blocked ? "none" : "move"
                            const key = `${targetDateStr}_${targetSlot}`
                            if (dropTarget !== key) setDropTarget(key)
                          } else {
                            // Existing multi-day card cannot be overlapped or displaced
                            e.dataTransfer.dropEffect = "none"
                          }
                        }}
                        onDrop={(e) => {
                          const activeDragged = draggedTaskRef.current || draggedTask
                          if (!activeDragged) return
                          e.preventDefault()
                          e.stopPropagation()
                          if (activeDragged.id === item.task.id) {
                            const { targetDateStr, targetSlot } = resolveSelfDropCell(e)
                            handleDropTask(targetDateStr, targetSlot)
                          }
                        }}
                        onClick={(e) => {
                          if (isResizingRef.current) {
                            e.stopPropagation()
                            e.preventDefault()
                            return
                          }
                          e.stopPropagation()
                          handleEditTask(item.task)
                        }}
                        style={{
                          gridColumn: `${item.startCol + 2} / span ${item.colSpan}`,
                          gridRow: `${item.startRowIdx + 1} / span ${item.rowSpan}`,
                          ...theme.cardStyle,
                        }}
                        className={`rounded-2xl px-3.5 py-2 border shadow-2xs hover:shadow-md transition-all duration-150 cursor-grab active:cursor-grabbing overflow-hidden group/card relative z-10 min-w-0 w-full ${
                          item.rowSpan > 1
                            ? "flex flex-col justify-between min-h-[116px] h-full"
                            : "flex items-center justify-between gap-2 min-h-[58px] h-full"
                        } ${
                          draggedTask?.id === item.task.id ? "opacity-40 scale-[0.98]" : ""
                        } ${isActiveResizing ? "ring-2 ring-blue-400/70 shadow-md" : ""}`}
                      >
                        <div className="flex flex-col justify-center min-w-0 flex-1">
                          <h4
                            className={`text-[13px] font-bold tracking-tight group-hover/card:opacity-85 transition-opacity ${
                              item.rowSpan > 1 ? "line-clamp-3 break-words leading-snug" : "truncate"
                            }`}
                            style={theme.textStyle}
                            title={item.task.title}
                          >
                            {item.task.title}
                          </h4>
                          <span
                            className="text-[10px] font-medium truncate mt-0.5"
                            style={theme.subtextStyle}
                          >
                            {totalDays} days
                          </span>
                        </div>

                        <div className={item.rowSpan > 1 ? "flex items-center justify-between mt-1" : "shrink-0"}>
                          <Popover
                            open={openPopovers[item.task.id] || false}
                            onOpenChange={(open) => setOpenPopovers((prev) => ({ ...prev, [item.task.id]: open }))}
                          >
                            <PopoverTrigger asChild>
                              <button
                                type="button"
                                onClick={(e) => e.stopPropagation()}
                                className="text-[10px] font-bold text-white px-2.5 py-0.5 rounded-full shrink-0 shadow-2xs hover:opacity-90 active:scale-95 transition-all truncate max-w-[110px] cursor-pointer"
                                style={{
                                  backgroundColor: theme.badgeBg,
                                }}
                                title="Click to quick change status"
                              >
                                {item.task.status}
                              </button>
                            </PopoverTrigger>
                            <PopoverContent
                              className="w-[440px] sm:w-[500px] p-3.5 sm:p-4 bg-white rounded-2xl shadow-2xl border border-gray-100 z-50 animate-in fade-in-50 zoom-in-95 duration-150"
                              align="end"
                              sideOffset={6}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="flex gap-3 sm:gap-4">
                                {Object.entries(groupedStatuses).map((entry) => {
                                  const [columnName, categories] = entry as [string, { [key: string]: string[] }]
                                  return (
                                    <div key={columnName} className="flex-1 space-y-3">
                                      {Object.entries(categories).map(([category, statuses]) => {
                                        if (statuses.length === 0) return null
                                        return (
                                          <div key={category} className="space-y-1">
                                            <div className="px-2.5 py-1.5 text-xs font-bold text-gray-500 bg-gray-50/90 rounded-lg">
                                              {category}
                                            </div>
                                            <div className="space-y-1">
                                              {statuses.map((status: string) => (
                                                <button
                                                  key={status}
                                                  type="button"
                                                  className={`w-full text-left px-2.5 py-1.5 text-[13px] font-medium hover:bg-gray-100 rounded-lg flex items-center gap-2.5 cursor-pointer transition-colors ${
                                                    item.task.status === status ? "bg-blue-50/90 font-bold text-blue-950" : ""
                                                  }`}
                                                  onClick={(e) => {
                                                    e.stopPropagation()
                                                    handleQuickStatusChange(item.task.id, status)
                                                  }}
                                                >
                                                  <div
                                                    className="w-3.5 h-3.5 rounded-full shrink-0 shadow-2xs"
                                                    style={{
                                                      backgroundColor:
                                                        statusOptions[status]?.hex || "#888",
                                                    }}
                                                  />
                                                  <span className="truncate text-gray-800">{status}</span>
                                                </button>
                                              ))}
                                            </div>
                                          </div>
                                        )
                                      })}
                                    </div>
                                  )
                                })}
                              </div>
                            </PopoverContent>
                          </Popover>
                        </div>

                        {/* Bottom vertical resize handle: ONLY rendered when all slots below are empty (or card can shrink up) */}
                        {verticalBounds.canResize && (
                          <div
                            data-resize-handle="vertical"
                            className="absolute bottom-0 left-0 right-2.5 h-2.5 cursor-ns-resize z-30 select-none"
                            onMouseDown={(e) =>
                              handleResizeStart(item.task, e, false, item.startTime, item.rowSpan)
                            }
                            onClick={(e) => {
                              e.stopPropagation()
                              e.preventDefault()
                            }}
                            onMouseUp={(e) => {
                              e.stopPropagation()
                              e.preventDefault()
                            }}
                          />
                        )}

                        {/* Right-edge horizontal resize handle: drag right to add days or left to reduce days (e.g. 3 -> 2 -> 1) */}
                        {horizontalBounds.canResize && (
                          <div
                            data-resize-handle="horizontal"
                            className="absolute top-1.5 bottom-1.5 right-0 w-2.5 cursor-ew-resize z-30 select-none"
                            onMouseDown={(e) =>
                              handleHorizontalResizeStart(item.task, e, item.startTime, item.endTime)
                            }
                            onClick={(e) => {
                              e.stopPropagation()
                              e.preventDefault()
                            }}
                            onMouseUp={(e) => {
                              e.stopPropagation()
                              e.preventDefault()
                            }}
                          />
                        )}
                      </div>
                    )
                  }

                  const renderSessionGrid = (
                    session: "morning" | "afternoon",
                    sessionSlots: typeof MORNING_TIME_SLOTS
                  ) => {
                    const sessionMultiCards = placedMultiDay.filter((item) => item.session === session)

                    return (
                      <div
                        className="grid gap-2"
                        style={{
                          gridTemplateColumns: GRID_TEMPLATE,
                          gridTemplateRows: `repeat(${sessionSlots.length}, minmax(58px, auto))`,
                        }}
                      >
                        {/* Left Column: Time Labels */}
                        {sessionSlots.map((timeItem, sIdx) => (
                          <div
                            key={`${session}-label-${timeItem.slot}`}
                            style={{ gridRow: `${sIdx + 1} / span 1`, gridColumn: "1 / span 1" }}
                            className="w-[56px] min-w-[56px] text-[11px] font-medium text-gray-400 text-right pr-2 flex items-center justify-end"
                          >
                            {timeItem.label}
                          </div>
                        ))}

                        {/* Multi-Day Cards placed directly in this session */}
                        {!loading &&
                          sessionMultiCards.map((item) => renderMultiDayTaskCard(item, sessionSlots))}

                        {/* Single-Day & Empty Grid Cells */}
                        {weekDays.map((day, dayIdx) => {
                          const dateStr = formatDate(day)
                          const isToday = dateStr === todayDateStr

                          return sessionSlots.map((timeItem, sIdx) => {
                            const cellKey = `${dateStr}_${timeItem.slot}`
                            if (!loading && (multiDayOccupiedSet.has(cellKey) || slaveSlotSet.has(cellKey))) {
                              return null
                            }

                            const cellTasks = singleDaySlotMap[cellKey] || []
                            const isDropTarget = dropTarget === cellKey
                            const isBlockedDrop =
                              isDropTarget &&
                              Boolean(draggedTask && getDropPlacement(draggedTask, dateStr, timeItem.slot).collidingMulti)
                            const isSkeleton = loading && SKELETON_SLOTS[timeItem.slot]?.includes(dayIdx)

                            let maxSpan = 1
                            cellTasks.forEach((t) => {
                              const s = masterSpanMap[t.id] || 1
                              if (s > maxSpan) maxSpan = s
                            })
                            const allowedSpan = Math.min(maxSpan, sessionSlots.length - sIdx)

                            return (
                              <div
                                key={cellKey}
                                style={{
                                  gridRow: `${sIdx + 1} / span ${allowedSpan}`,
                                  gridColumn: `${dayIdx + 2} / span 1`,
                                }}
                                onClick={() => {
                                  if (!loading && cellTasks.length === 0) {
                                    handleNewTaskClick(dateStr, timeItem.slot)
                                  }
                                }}
                                onDragOver={(e) => {
                                  const activeDragged = draggedTaskRef.current || draggedTask
                                  if (loading || !activeDragged) return
                                  const blocked = Boolean(getDropPlacement(activeDragged, dateStr, timeItem.slot).collidingMulti)
                                  e.preventDefault()
                                  e.dataTransfer.dropEffect = blocked ? "none" : "move"
                                  if (dropTarget !== cellKey) setDropTarget(cellKey)
                                }}
                                onDragLeave={() => {
                                  if (dropTarget === cellKey) setDropTarget(null)
                                }}
                                onDrop={(e) => {
                                  if (loading) return
                                  e.preventDefault()
                                  handleDropTask(dateStr, timeItem.slot)
                                }}
                                className={`rounded-2xl border min-h-[58px] p-1 relative transition-all duration-150 flex flex-col justify-center gap-1 min-w-0 w-full overflow-hidden ${
                                  loading
                                    ? isSkeleton
                                      ? "border-transparent bg-transparent"
                                      : "border-dashed border-gray-100 bg-gray-50/20"
                                    : isBlockedDrop
                                    ? "border-2 border-dashed border-rose-400 bg-rose-50/70"
                                    : isDropTarget
                                    ? "border-2 border-dashed border-indigo-500 bg-indigo-50/70 scale-[1.01]"
                                    : cellTasks.length > 0
                                    ? "border-transparent bg-transparent"
                                    : isToday
                                    ? "border-dashed border-indigo-200 bg-indigo-50/20 hover:border-indigo-400 hover:bg-indigo-50/40 cursor-pointer group"
                                    : "border-dashed border-gray-200/90 hover:border-indigo-300 hover:bg-indigo-50/20 cursor-pointer group"
                                }`}
                              >
                                {loading ? (
                                  isSkeleton ? (
                                    <div className="rounded-2xl px-3 py-2 bg-gray-100/90 border border-gray-200/60 shadow-2xs animate-pulse flex flex-col justify-between h-full min-h-[50px] w-full">
                                      <div className="space-y-1.5">
                                        <div className="h-3.5 bg-gray-200/90 rounded-md w-4/5" />
                                        <div className="h-2.5 bg-gray-200/60 rounded-md w-1/2" />
                                      </div>
                                      <div className="flex justify-end mt-1.5">
                                        <div className="h-4 w-12 bg-gray-200/80 rounded-full" />
                                      </div>
                                    </div>
                                  ) : null
                                ) : (
                                  <>
                                    {cellTasks.length === 0 && (
                                      <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-indigo-400">
                                        <Plus className="w-3.5 h-3.5" />
                                      </div>
                                    )}

                                    {cellTasks.map((task) =>
                                      renderSingleDayTaskCard(
                                        task,
                                        cellTasks.length > 1,
                                        masterSpanMap[task.id] || 1,
                                        timeItem.slot
                                      )
                                    )}
                                  </>
                                )}
                              </div>
                            )
                          })
                        })}
                      </div>
                    )
                  }

                  return (
                    <>
                      {/* Morning Grid (09:00 - 11:00) */}
                      {renderSessionGrid("morning", MORNING_TIME_SLOTS)}

                      {/* Lunch Break Bar */}
                      <div className="grid grid-cols-[56px_1fr] gap-2 items-center my-2.5 py-0.5">
                        <div className="text-[10px] text-gray-300 font-medium text-right pr-2">
                          12:00
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="h-px bg-gray-200/70 flex-1 border-dashed border-t" />
                          <span className="text-[10px] text-gray-400 font-medium px-2 py-0.5 rounded-full bg-gray-50 border border-gray-200/60">
                            Lunch Break (12:00 - 13:00)
                          </span>
                          <div className="h-px bg-gray-200/70 flex-1 border-dashed border-t" />
                        </div>
                      </div>

                      {/* Afternoon Grid (13:00 - 17:00) */}
                      {renderSessionGrid("afternoon", AFTERNOON_TIME_SLOTS)}
                    </>
                  )
                })()}
              </div>
            </div>
          </section>
        </div>

        {/* Exact Create/Edit Task Modal from Image 2 & original app/page.tsx */}
        <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>{editingTask ? "Edit Task" : "Create New Task"}</DialogTitle>
              <DialogDescription>
                {editingTask ? "Update task details and save changes" : "Create a new task with title, dates, and other details"}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="title">Title</Label>
                <Input
                  id="title"
                  value={newTask.title}
                  onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                  placeholder="Task title"
                />
              </div>

              {editingTask?.type === "checklist" || newTask.type === "checklist" ? (
                <div className="space-y-6">
                  {CHECKLISTS.map((checklist) => {
                    let checklistState: Record<string, string[]> = {}
                    try {
                      checklistState = newTask.description
                        ? (JSON.parse(newTask.description) as Record<string, string[]>)
                        : {}
                    } catch {
                      checklistState = {}
                    }
                    const checked = checklistState[checklist.key] || []
                    const total = checklist.platforms.length
                    const completed = checked.length
                    const percent = Math.round((completed / total) * 100)
                    return (
                      <div key={checklist.key} className="bg-gray-50 rounded-lg p-4">
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-semibold text-base">{checklist.label}</span>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold">{percent}%</span>
                            <div className="w-24 h-2 bg-gray-200 rounded-full overflow-hidden">
                              <div className="h-2 bg-blue-500" style={{ width: `${percent}%` }} />
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-4">
                          {checklist.platforms.map((platform) => (
                            <label key={platform} className="flex items-center gap-1 text-sm font-medium">
                              <input
                                type="checkbox"
                                checked={checked.includes(platform)}
                                onChange={(e) => {
                                  const newChecked = checked.includes(platform)
                                    ? checked.filter((p: string) => p !== platform)
                                    : [...checked, platform]
                                  const newState = { ...checklistState, [checklist.key]: newChecked }
                                  setNewTask({ ...newTask, description: JSON.stringify(newState) })
                                }}
                                className="form-checkbox h-4 w-4 text-blue-600 border-gray-300 rounded"
                              />
                              {platform}
                            </label>
                          ))}
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div>
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    value={newTask.description || ""}
                    onChange={(e) => setNewTask({ ...newTask, description: e.target.value })}
                    placeholder="Task description"
                    rows={5}
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Start Date</Label>
                  <DatePicker
                    value={newTask.start_date}
                    onChange={(date) => setNewTask({ ...newTask, start_date: date })}
                    placeholder="Select start date"
                    position="left"
                  />
                </div>

                <div>
                  <Label>End Date</Label>
                  <DatePicker
                    value={newTask.end_date}
                    onChange={(date) => setNewTask({ ...newTask, end_date: date })}
                    placeholder="Select end date"
                    position="right"
                  />
                </div>
              </div>



              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label htmlFor="status" className="text-sm">
                    Status
                  </Label>
                  <Select value={newTask.status} onValueChange={(value) => setNewTask({ ...newTask, status: value })}>
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="max-h-80">
                      {Object.entries(selectGroupedStatuses).map(([category, statusesList]) =>
                        statusesList.length === 0 ? null : (
                          <div key={category}>
                            <div className="px-2 py-1.5 text-sm font-semibold text-gray-500 bg-gray-50">{category}</div>
                            {statusesList.map((status) => (
                              <SelectItem key={status} value={status}>
                                <div className="flex items-center gap-2">
                                  <div
                                    className="w-3 h-3 rounded-full"
                                    style={{
                                      backgroundColor:
                                        statusOptions[status as keyof typeof statusOptions]?.hex || "#888",
                                    }}
                                  />
                                  {status}
                                </div>
                              </SelectItem>
                            ))}
                          </div>
                        ),
                      )}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="priority" className="text-sm">
                    Priority
                  </Label>
                  <Select
                    value={newTask.priority}
                    onValueChange={(value: "low" | "medium" | "high") => setNewTask({ ...newTask, priority: value })}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low">Low</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="recurring" className="text-sm">
                    Recurring
                  </Label>
                  <Select
                    value={newTask.recurring}
                    onValueChange={(value: "no" | "daily" | "weekly" | "monthly") =>
                      setNewTask({ ...newTask, recurring: value })
                    }
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="no">No</SelectItem>
                      <SelectItem value="daily">Daily</SelectItem>
                      <SelectItem value="weekly">Weekly</SelectItem>
                      <SelectItem value="monthly">Monthly</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <Button
                  variant="outline"
                  onClick={resetForm}
                  disabled={modalLoading.create || modalLoading.update || modalLoading.delete}
                >
                  Cancel
                </Button>
                {editingTask && (
                  <Button
                    variant="destructive"
                    onClick={() => handleDeleteTask(editingTask.id)}
                    disabled={modalLoading.delete}
                  >
                    {modalLoading.delete ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Deleting...
                      </>
                    ) : (
                      <>
                        <Trash2 className="w-4 h-4 mr-2" />
                        Delete
                      </>
                    )}
                  </Button>
                )}
                <Button
                  onClick={editingTask ? handleUpdateTask : handleCreateTask}
                  disabled={modalLoading.create || modalLoading.update}
                >
                  {editingTask ? (
                    modalLoading.update ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Updating...
                      </>
                    ) : (
                      "Update"
                    )
                  ) : modalLoading.create ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    "Create"
                  )}
                </Button>
                {editingTask && (
                  <Button
                    style={{ backgroundColor: "#facc15", color: "#000" }}
                    className="hover:bg-yellow-500 focus:bg-yellow-500 active:bg-yellow-600 border-none"
                    onClick={handleDuplicateTask}
                    disabled={duplicateLoading}
                  >
                    {duplicateLoading ? (
                      <span className="flex items-center gap-2">
                        <Loader2 className="animate-spin w-4 h-4" /> Duplicating...
                      </span>
                    ) : (
                      "Duplicate Task"
                    )}
                  </Button>
                )}
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Exact Recurring Modal from app/page.tsx */}
        <Dialog open={isRecurringModalOpen} onOpenChange={setIsRecurringModalOpen}>
          <DialogContent className="sm:max-w-4xl">
            <DialogHeader>
              <DialogTitle>Add {recurringType === "daily" ? "Daily" : "Weekly"} Recurring Tasks</DialogTitle>
              <DialogDescription>
                Select tasks to add to your calendar for this week
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <p className="text-sm text-gray-600">
                Add {recurringTasksToAdd.length} {recurringType === "daily" ? "Daily" : "Weekly"} recurring task
                {recurringTasksToAdd.length !== 1 ? "s" : ""} to this week?
              </p>

              <div className="grid grid-cols-5 gap-2 max-h-96 overflow-y-auto p-2 border border-gray-200 rounded-lg bg-gray-50">
                {recurringTasksToAdd.map((task, index) => (
                  <div
                    key={`${task.id}-${index}`}
                    className="flex flex-col items-start gap-1 px-2.5 py-2 bg-white border border-gray-200 rounded-lg text-xs font-medium hover:bg-blue-50/50 transition shadow-2xs"
                  >
                    <div className="flex items-center justify-between w-full">
                      <div className="flex items-center gap-1">
                        <Repeat className="w-3 h-3 text-blue-500 flex-shrink-0" />
                        {recurringType === "daily" && <CalendarIcon className="w-3 h-3 text-green-500 flex-shrink-0" />}
                      </div>
                      <span className="text-[10px] font-semibold text-blue-600 bg-blue-50 border border-blue-100 px-1.5 py-0.5 rounded">
                        {task.start_time || "10:00"}
                        {task.end_time && task.end_time !== task.start_time ? ` - ${task.end_time}` : ""}
                      </span>
                    </div>
                    <div className="truncate text-gray-800 font-semibold text-xs w-full" title={task.title}>{task.title}</div>
                    <div className="text-[11px] text-gray-500">
                      {new Date(task.start_date).toLocaleDateString("en-US", {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <Button variant="outline" onClick={() => setIsRecurringModalOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleConfirmRecurringTasks} disabled={modalLoading.recurring}>
                  {modalLoading.recurring ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Adding...
                    </>
                  ) : (
                    `Add ${recurringTasksToAdd.length} Task${recurringTasksToAdd.length !== 1 ? "s" : ""}`
                  )}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Delete Weekly Tasks Modal (2-Step Verification) */}
        <Dialog open={isDeleteWeeklyModalOpen} onOpenChange={setIsDeleteWeeklyModalOpen}>
          <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-md bg-white border border-gray-100 rounded-2xl shadow-2xl p-6 overflow-hidden">
            {deleteWeeklyStep === 1 ? (
              // Step 1: Usual confirmation with list of weekly tasks in current week
              <div className="space-y-4 min-w-0 w-full">
                <div className="flex items-start gap-3.5 min-w-0 pr-6">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                    weeklyTasksToDelete.length > 0 ? "bg-rose-50 text-rose-600 border border-rose-100" : "bg-blue-50 text-blue-600 border border-blue-100"
                  }`}>
                    {weeklyTasksToDelete.length > 0 ? (
                      <CalendarX className="w-5 h-5 text-rose-600" />
                    ) : (
                      <Info className="w-5 h-5 text-blue-600" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <DialogTitle className="text-base font-bold text-gray-900 tracking-tight">
                      Delete Weekly Tasks
                    </DialogTitle>
                    <DialogDescription className="text-xs text-gray-500 mt-1 break-words">
                      {weeklyTasksToDelete.length > 0 ? (
                        <>
                          Found <span className="font-semibold text-gray-800">{weeklyTasksToDelete.length} weekly recurring task(s)</span> in this week ({weekRangeLabel}).
                        </>
                      ) : (
                        <>No weekly recurring tasks found in this week ({weekRangeLabel}).</>
                      )}
                    </DialogDescription>
                  </div>
                </div>

                {weeklyTasksToDelete.length > 0 ? (
                  <>
                    <div className="p-3 bg-rose-50/70 border border-rose-100 rounded-xl text-xs text-rose-800 leading-relaxed break-words">
                      Are you sure you want to delete all weekly recurring tasks from this week? This action cannot be undone.
                    </div>

                    <div className="max-h-48 overflow-y-auto overflow-x-hidden space-y-1.5 p-2 bg-gray-50 border border-gray-200 rounded-xl w-full min-w-0">
                      {weeklyTasksToDelete.map((task) => (
                        <div
                          key={task.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-xs min-w-0 w-full"
                        >
                          <div className="min-w-0 flex-1 truncate font-medium text-gray-800" title={task.title}>
                            {task.title}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] text-gray-500">
                              {new Date(task.start_date).toLocaleDateString("en-US", { weekday: "short" })}
                            </span>
                            <span className="text-[10px] font-semibold text-blue-600 bg-blue-50 border border-blue-100 px-1.5 py-0.2 rounded whitespace-nowrap">
                              {getEffectiveTaskStartTime(task)}
                              {getEffectiveTaskEndTime(task) && getEffectiveTaskEndTime(task) !== getEffectiveTaskStartTime(task)
                                ? ` - ${getEffectiveTaskEndTime(task)}`
                                : ""}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setIsDeleteWeeklyModalOpen(false)}
                        className="rounded-xl text-xs"
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        onClick={handleProceedToStep2}
                        className="bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold shadow-xs"
                      >
                        Continue
                      </Button>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-end pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setIsDeleteWeeklyModalOpen(false)}
                      className="rounded-xl text-xs"
                    >
                      Close
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              // Step 2: Final Verification by retyping generated random lowercase word
              <div className="space-y-4 min-w-0 w-full">
                <div className="flex items-start gap-3.5 min-w-0 pr-6">
                  <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-rose-50 text-rose-600 border border-rose-100">
                    <AlertTriangle className="w-5 h-5 text-rose-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <DialogTitle className="text-base font-bold text-gray-900 tracking-tight">
                      Security Verification
                    </DialogTitle>
                    <DialogDescription className="text-xs text-gray-500 mt-1 break-words">
                      To confirm deletion, please type the random lowercase word below.
                    </DialogDescription>
                  </div>
                </div>

                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between">
                  <span className="text-xs font-medium text-rose-700">Verification word:</span>
                  <div className="flex items-center gap-1.5">
                    <code className="text-sm font-mono font-bold text-rose-800 bg-white border border-rose-200 px-2.5 py-1 rounded-lg tracking-wider select-all">
                      {verificationWord}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        setVerificationWord(getRandomVerificationWord())
                        setInputVerificationWord("")
                      }}
                      className="text-[10px] text-rose-600 hover:text-rose-800 underline ml-1 cursor-pointer font-medium"
                      title="Generate new word"
                    >
                      Regenerate
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-gray-700">
                    Type <span className="font-mono font-semibold text-rose-600">"{verificationWord}"</span> to confirm:
                  </label>
                  <Input
                    type="text"
                    value={inputVerificationWord}
                    onChange={(e) => setInputVerificationWord(e.target.value.toLowerCase().trim())}
                    placeholder={`Type "${verificationWord}"`}
                    className="font-mono text-sm border-gray-300 focus-visible:ring-rose-500 rounded-xl"
                    autoFocus
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete="off"
                  />
                  {inputVerificationWord.length > 0 && inputVerificationWord !== verificationWord && (
                    <p className="text-[11px] text-rose-500 font-medium">
                      Word does not match. Please type exactly: <code className="font-mono">{verificationWord}</code>
                    </p>
                  )}
                  {inputVerificationWord === verificationWord && (
                    <p className="text-[11px] text-emerald-600 font-medium flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> Word verified! You can now delete.
                    </p>
                  )}
                </div>

                <div className="flex justify-between items-center gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDeleteWeeklyStep(1)}
                    disabled={deleteWeeklyLoading}
                    className="rounded-xl text-xs"
                  >
                    Back
                  </Button>
                  <Button
                    type="button"
                    onClick={handleConfirmDeleteWeeklyTasks}
                    disabled={inputVerificationWord !== verificationWord || deleteWeeklyLoading}
                    className="bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
                  >
                    {deleteWeeklyLoading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 mr-2 animate-spin" />
                        Deleting...
                      </>
                    ) : (
                      `Delete ${weeklyTasksToDelete.length} Tasks`
                    )}
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Custom Confirmation Modal */}
        <Dialog
          open={confirmModal.isOpen}
          onOpenChange={(open) => setConfirmModal((prev) => ({ ...prev, isOpen: open }))}
        >
          <DialogContent className="sm:max-w-md bg-white border border-gray-100 rounded-2xl shadow-2xl p-6">
            <div className="flex items-start gap-4">
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                  confirmModal.isDanger
                    ? "bg-rose-50 text-rose-600 border border-rose-100"
                    : "bg-amber-50 text-amber-600 border border-amber-100"
                }`}
              >
                {confirmModal.isDanger ? (
                  <Trash2 className="w-5 h-5 text-rose-600" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-amber-600" />
                )}
              </div>

              <div className="flex-1 pt-0.5">
                <DialogTitle className="text-base font-bold text-gray-900 mb-1.5 tracking-tight">
                  {confirmModal.title}
                </DialogTitle>
                <DialogDescription className="text-sm text-gray-600 leading-relaxed">
                  {confirmModal.message}
                </DialogDescription>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
                className="px-4 py-2 text-xs font-semibold rounded-xl border-gray-200 hover:bg-gray-50 text-gray-700 transition-colors"
              >
                {confirmModal.cancelText || "Cancel"}
              </Button>
              <Button
                type="button"
                onClick={() => {
                  confirmModal.onConfirm()
                }}
                disabled={modalLoading.delete}
                className={`px-5 py-2 text-xs font-semibold rounded-xl text-white shadow-xs transition-colors ${
                  confirmModal.isDanger
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-indigo-600 hover:bg-indigo-700"
                }`}
              >
                {modalLoading.delete ? (
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                ) : (
                  confirmModal.confirmText || "Confirm"
                )}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Custom Notification Modal (replaces browser alerts) */}
        <Dialog
          open={notificationModal.isOpen}
          onOpenChange={(open) => setNotificationModal((prev) => ({ ...prev, isOpen: open }))}
        >
          <DialogContent className="sm:max-w-md bg-white border border-gray-100 rounded-2xl shadow-xl p-6">
            <div className="flex items-start gap-4">
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                  notificationModal.type === "error"
                    ? "bg-rose-50 text-rose-500"
                    : notificationModal.type === "warning"
                    ? "bg-amber-50 text-amber-500"
                    : notificationModal.type === "success"
                    ? "bg-emerald-50 text-emerald-500"
                    : "bg-blue-50 text-blue-500"
                }`}
              >
                {notificationModal.type === "error" ? (
                  <AlertCircle className="w-5 h-5" />
                ) : notificationModal.type === "warning" ? (
                  <AlertCircle className="w-5 h-5" />
                ) : notificationModal.type === "success" ? (
                  <CheckCircle2 className="w-5 h-5" />
                ) : (
                  <Info className="w-5 h-5" />
                )}
              </div>

              <div className="flex-1 pt-0.5">
                <DialogTitle className="text-base font-semibold text-gray-900 mb-1.5">
                  {notificationModal.title || "Notification"}
                </DialogTitle>
                <DialogDescription className="text-sm text-gray-600 leading-relaxed">
                  {notificationModal.message}
                </DialogDescription>
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <Button
                type="button"
                onClick={() => setNotificationModal((prev) => ({ ...prev, isOpen: false }))}
                className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 text-sm font-semibold rounded-xl shadow-xs transition-colors"
              >
                OK
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Profile, Photo & Password Modal (Single-Account Daffi Admin) */}
        <Dialog open={isAuthModalOpen} onOpenChange={setIsAuthModalOpen}>
          <DialogContent className="sm:max-w-md bg-white border border-gray-100 rounded-3xl shadow-2xl p-6">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <span>Account Settings</span>
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                  <ShieldCheck className="w-3 h-3" />
                  Admin
                </span>
              </DialogTitle>
              <DialogDescription className="text-xs text-gray-500">
                Update your profile photo, display name, email, or password.
              </DialogDescription>
            </DialogHeader>

            {authError && (
              <div className="p-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleProfileSubmit} className="space-y-3.5">
              {/* Profile Photo Section */}
              <div className="p-3 bg-gradient-to-b from-gray-50 to-white rounded-2xl border border-gray-150 space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-bold text-gray-800">Profile Photo</Label>
                  <button
                    type="button"
                    onClick={() => setShowAvatarUrlInput(!showAvatarUrlInput)}
                    className="text-[11px] font-medium text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
                  >
                    {showAvatarUrlInput ? "Hide URL input" : "Enter image URL"}
                  </button>
                </div>

                <div className="flex items-center gap-3.5">
                  {/* Live Preview */}
                  <div className="relative group w-14 h-14 rounded-full overflow-hidden border-2 border-blue-200 bg-blue-50 shrink-0 shadow-inner flex items-center justify-center">
                    {authForm.avatar ? (
                      <img
                        src={authForm.avatar}
                        alt="Avatar preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-white text-base font-bold">
                        {authForm.name ? authForm.name.charAt(0).toUpperCase() : <User className="w-6 h-6" />}
                      </div>
                    )}
                    {isUploadingPhoto && (
                      <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                        <Loader2 className="w-4 h-4 text-white animate-spin" />
                      </div>
                    )}
                  </div>

                  {/* Upload / Remove Actions */}
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <input
                        ref={avatarFileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarFileChange}
                        className="hidden"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => avatarFileInputRef.current?.click()}
                        disabled={isUploadingPhoto}
                        className="h-7.5 px-2.5 rounded-xl text-xs gap-1.5 font-semibold border-gray-200 hover:bg-gray-100 hover:border-gray-300 text-gray-700 cursor-pointer shadow-2xs"
                      >
                        <Camera className="w-3.5 h-3.5 text-blue-600" />
                        <span>{isUploadingPhoto ? "Processing..." : "Upload Photo"}</span>
                      </Button>

                      {authForm.avatar && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setAuthForm((prev) => ({ ...prev, avatar: "" }))}
                          className="h-7.5 px-2 rounded-xl text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                          title="Remove Photo"
                        >
                          <Trash2 className="w-3.5 h-3.5 mr-1" />
                          Remove
                        </Button>
                      )}
                    </div>
                    <p className="text-[10px] text-gray-400">
                      Upload any image (JPG, PNG, WEBP). Automatically cropped & optimized.
                    </p>
                  </div>
                </div>

                {/* Optional Image URL Input */}
                {showAvatarUrlInput && (
                  <div className="pt-1.5 animate-in fade-in-50 duration-150">
                    <Input
                      type="url"
                      placeholder="https://example.com/avatar.jpg"
                      value={authForm.avatar.startsWith("data:") ? "" : authForm.avatar}
                      onChange={(e) => setAuthForm({ ...authForm, avatar: e.target.value })}
                      className="text-xs rounded-xl h-8"
                    />
                  </div>
                )}
              </div>

              <div>
                <Label htmlFor="prof-name" className="text-xs font-semibold text-gray-700">Display Name</Label>
                <Input
                  id="prof-name"
                  type="text"
                  required
                  value={authForm.name}
                  onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                  className="text-xs rounded-xl mt-1"
                />
              </div>

              <div>
                <Label htmlFor="prof-email" className="text-xs font-semibold text-gray-700">Email Address</Label>
                <Input
                  id="prof-email"
                  type="email"
                  required
                  value={authForm.email}
                  onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                  className="text-xs rounded-xl mt-1"
                />
              </div>

              <div className="pt-2 border-t border-gray-100">
                <p className="text-[11px] font-bold text-gray-600 mb-2">Change Password (optional)</p>
                <div className="space-y-2">
                  <div>
                    <Label htmlFor="prof-cur-pw" className="text-[11px] text-gray-500">Current Password</Label>
                    <Input
                      id="prof-cur-pw"
                      type="password"
                      placeholder="Current password"
                      value={authForm.currentPassword}
                      onChange={(e) => setAuthForm({ ...authForm, currentPassword: e.target.value })}
                      className="text-xs rounded-xl mt-0.5"
                    />
                  </div>
                  <div>
                    <Label htmlFor="prof-new-pw" className="text-[11px] text-gray-500">New Password</Label>
                    <Input
                      id="prof-new-pw"
                      type="password"
                      placeholder="New password (min 6 chars)"
                      value={authForm.newPassword}
                      onChange={(e) => setAuthForm({ ...authForm, newPassword: e.target.value })}
                      className="text-xs rounded-xl mt-0.5"
                    />
                  </div>
                </div>
              </div>

              <div className="flex gap-2 pt-3">
                <Button
                  type="submit"
                  disabled={authLoading}
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white rounded-xl py-2 text-xs font-semibold shadow-xs cursor-pointer"
                >
                  {authLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save Changes"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsAuthModalOpen(false)}
                  className="rounded-xl text-xs cursor-pointer"
                >
                  Cancel
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </>
  )
}
