import { Receipt } from './types'

// 客戶端：取得紀錄，並在本機有寫入後強制略過伺服器快取
const KEY = 'receipts:lastWrite'
export const LOAD_ERROR_EVENT = 'receipts:load-error'

export function markReceiptsDirty() {
  try { localStorage.setItem(KEY, String(Date.now())) } catch {}
}

function request(): Promise<Response> {
  let since = ''
  try { since = localStorage.getItem(KEY) ?? '' } catch {}
  return fetch(since ? `/api/notion?since=${since}` : '/api/notion', { cache: 'no-store' })
}

/** 讀取失敗時通知 LoadErrorBanner，避免畫面顯示 ¥0 讓人以為沒有紀錄 */
export async function fetchReceipts(): Promise<{ json: () => Promise<{ success: boolean; data: Receipt[] }> }> {
  let body: { success: boolean; data: Receipt[] } = { success: false, data: [] }
  try {
    const d = await (await request()).json()
    if (d?.success) body = d
  } catch {}
  if (!body.success) window.dispatchEvent(new Event(LOAD_ERROR_EVENT))
  return { json: async () => body }
}

/**
 * 存檔前檢查：同一趟、同一天、同金額、同付款人已經有紀錄就先問。
 * 回傳 true 代表可以存。查不到（沒網路、太慢）就不擋。
 */
export async function confirmNotDuplicate(r: Partial<Receipt>): Promise<boolean> {
  let dup: Receipt | undefined
  try {
    const list = await Promise.race([
      request().then(x => x.json()).then(d => (d?.success ? d.data as Receipt[] : [])),
      new Promise<Receipt[]>(resolve => setTimeout(() => resolve([]), 4000)),
    ])
    dup = list.find(x => x.trip === r.trip && x.date === r.date && x.paidBy === r.paidBy
      && x.amount === Number(r.amount) && x.currency === (r.currency ?? 'JPY'))
  } catch {}
  if (!dup) return true
  const what = [dup.storeName, dup.items].filter(Boolean).join('・').slice(0, 60)
  return confirm(`這天已經有一筆相同金額的紀錄：\n${what}\n\n可能重複了，還是要儲存嗎？`)
}
