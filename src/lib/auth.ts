// 單一共用密碼登入。密碼只放在 Vercel 環境變數 APP_PASSWORD，不寫進程式。
// 登入後發一張有期限、有簽章的 cookie；改密碼會讓所有裝置自動登出。
import { createHash, createHmac, timingSafeEqual } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'

export const COOKIE = 'jt_session'
export const MAX_AGE = 60 * 60 * 24 * 180 // 180 天
export const MIN_PASSWORD = 4

// 沒設定或太短都視為「未設定」：寧可全部擋下，也不要開著門
function password(): string | null {
  const p = process.env.APP_PASSWORD || ''
  return p.length >= MIN_PASSWORD ? p : null
}

export const isConfigured = () => password() !== null

const digest = (s: string) => createHash('sha256').update(s).digest()
// 簽章一定要混入伺服器才知道的長金鑰（沿用 NOTION_TOKEN）：
// 密碼很短時，只用密碼簽章的話，別人可以自己算出所有可能的 cookie，繞過登入頁的次數限制
function sign(exp: string, pass: string): string {
  const secret = process.env.NOTION_TOKEN
  if (!secret) throw new Error('NOTION_TOKEN not configured')
  return createHmac('sha256', secret).update(`jt-session:${exp}:${pass}`).digest('hex')
}

// 猜錯次數限制：全站合計 15 分鐘內錯 10 次就暫停登入（已登入的裝置不受影響）
const MAX_FAILS = 10
const LOCK_MS = 15 * 60 * 1000
let fails: number[] = []

/** 先記一次嘗試再驗證，同時送很多次也擋得住；回傳 false 代表鎖定中 */
export function takeAttempt(now = Date.now()): boolean {
  fails = fails.filter(t => now - t < LOCK_MS)
  if (fails.length >= MAX_FAILS) return false
  fails.push(now)
  return true
}
export function clearAttempts() { fails = [] }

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
  if (!p || !value || !process.env.NOTION_TOKEN) return false
  const [exp, sig, extra] = value.split('.')
  if (!exp || !sig || extra !== undefined || !/^\d+$/.test(exp) || Number(exp) <= now) return false
  return timingSafeEqual(digest(sig), digest(sign(exp, p)))
}

/** 每支資料 API 開頭都要呼叫：沒登入就回 401（proxy.ts 之外的第二道檢查） */
export function denyIfLoggedOut(req: NextRequest): NextResponse | null {
  if (verifySession(req.cookies.get(COOKIE)?.value)) return null
  return NextResponse.json({ success: false, error: '請先登入' }, { status: 401, headers: { 'Cache-Control': 'no-store' } })
}
