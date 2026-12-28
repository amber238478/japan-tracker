// 單一共用密碼登入。密碼只放在 Vercel 環境變數 APP_PASSWORD，不寫進程式。
// 登入後發一張有期限、用密碼簽章的 cookie；改密碼會讓所有裝置自動登出。
import { createHash, createHmac, timingSafeEqual } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'

export const COOKIE = 'jt_session'
export const MAX_AGE = 60 * 60 * 24 * 180 // 180 天
export const MIN_PASSWORD = 12

// 沒設定或太短都視為「未設定」：寧可全部擋下，也不要開著門
function password(): string | null {
  const p = process.env.APP_PASSWORD || ''
  return p.length >= MIN_PASSWORD ? p : null
}

export const isConfigured = () => password() !== null

const digest = (s: string) => createHash('sha256').update(s).digest()
const sign = (exp: string, key: string) => createHmac('sha256', key).update(`jt-session:${exp}`).digest('hex')

export function checkPassword(input: unknown): boolean {
  const p = password()
  return p !== null && typeof input === 'string' && timingSafeEqual(digest(input), digest(p))
}

export function createSession(now = Date.now()): string {
  const p = password()
  if (!p) throw new Error('APP_PASSWORD not configured')
  const exp = String(now + MAX_AGE * 1000)
  return `${exp}.${sign(exp, p)}`
}

export function verifySession(value: string | undefined, now = Date.now()): boolean {
  const p = password()
  if (!p || !value) return false
  const [exp, sig, extra] = value.split('.')
  if (!exp || !sig || extra !== undefined || !/^\d+$/.test(exp) || Number(exp) <= now) return false
  return timingSafeEqual(digest(sig), digest(sign(exp, p)))
}

/** 每支資料 API 開頭都要呼叫：沒登入就回 401（proxy.ts 之外的第二道檢查） */
export function denyIfLoggedOut(req: NextRequest): NextResponse | null {
  if (verifySession(req.cookies.get(COOKIE)?.value)) return null
  return NextResponse.json({ success: false, error: '請先登入' }, { status: 401, headers: { 'Cache-Control': 'no-store' } })
}
