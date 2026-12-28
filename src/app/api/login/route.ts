import { NextRequest, NextResponse } from 'next/server'
import { COOKIE, MAX_AGE, checkPassword, clearAttempts, createSession, isConfigured, takeAttempt } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  if (!isConfigured()) {
    return NextResponse.json({ success: false, error: '還沒設定登入密碼（Vercel 環境變數 APP_PASSWORD，至少 4 個字）' }, { status: 503 })
  }
  const body = await req.json().catch(() => null)
  if (!takeAttempt()) {
    return NextResponse.json({ success: false, error: '猜錯太多次，請 15 分鐘後再試' }, { status: 429 })
  }
  if (!checkPassword(body?.password)) {
    await new Promise(r => setTimeout(r, 1000)) // 放慢連續猜密碼
    return NextResponse.json({ success: false, error: '密碼不對，再試一次' }, { status: 401 })
  }
  clearAttempts()
  const res = NextResponse.json({ success: true })
  res.cookies.set(COOKIE, createSession(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE,
  })
  return res
}
