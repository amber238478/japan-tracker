import { NextRequest, NextResponse } from 'next/server'
import { COOKIE, MAX_AGE, checkPassword, createSession, isConfigured } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  if (!isConfigured()) {
    return NextResponse.json({ success: false, error: '還沒設定登入密碼（Vercel 環境變數 APP_PASSWORD，至少 12 個字）' }, { status: 503 })
  }
  const body = await req.json().catch(() => null)
  if (!checkPassword(body?.password)) {
    await new Promise(r => setTimeout(r, 1000)) // 放慢連續猜密碼
    return NextResponse.json({ success: false, error: '密碼不對，再試一次' }, { status: 401 })
  }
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
