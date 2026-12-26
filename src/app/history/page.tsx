'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import BottomNav from '@/components/BottomNav'
import { getSettings, receiptBelongsToTrip } from '@/lib/settings'
import { Receipt } from '@/lib/types'
import { fetchReceipts, markReceiptsDirty } from '@/lib/fetchReceipts'
import { LineItemsView } from '@/components/LineItems'
import { catLabel } from '@/lib/categories'

const TAG_MAP: Record<string, string> = {
  '餐飲': 'tag-食', '交通': 'tag-交', '購物': 'tag-購',
  '門票': 'tag-門', '住宿': 'tag-住', '藥品': 'tag-藥', '代買': 'tag-代', '其他': 'tag-其'
}

export default function HistoryPage() {
  const router = useRouter()
  const [receipts, setReceipts] = useState<Receipt[]>([])
  const [loading, setLoading] = useState(true)
  const [openId, setOpenId] = useState<string | null>(null)
  const settings = getSettings()
  const tripReceipts = receipts.filter(r => receiptBelongsToTrip(r.trip, settings))

  useEffect(() => {
    fetchReceipts().then(r => r.json()).then(d => {
      if (d.success) setReceipts(d.data)
    }).finally(() => setLoading(false))
  }, [])

  const totalJPY = tripReceipts.filter(r => r.currency !== 'TWD').reduce((a, r) => a + (r.category === '代買' ? -r.amount : r.amount), 0)
  const totalTWD = tripReceipts.filter(r => r.currency === 'TWD').reduce((a, r) => a + (r.category === '代買' ? -r.amount : r.amount), 0)

  // Group by date
  const grouped: Record<string, Receipt[]> = {}
  tripReceipts.forEach(r => {
    if (!grouped[r.date]) grouped[r.date] = []
    grouped[r.date].push(r)
  })

  const deleteItem = async (r: Receipt) => {
    if (!confirm('確定刪除？')) return
    try {
      const res = await fetch('/api/notion/update', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notionId: r.notionId })
      })
      const d = await res.json()
      if (!d.success) { alert('刪除失敗：' + (d.error || '未知錯誤')); return }
    } catch {
      alert('刪除失敗，請檢查網路後再試一次')
      return
    }
    markReceiptsDirty()
    setReceipts(prev => prev.filter(x => x.notionId !== r.notionId))
  }

  return (
    <main>
      <div style={{ padding: '20px 16px 12px' }}>
        <div style={{ fontSize: 22, fontWeight: 700 }}>所有紀錄</div>
      </div>

      <div style={{ margin: '0 16px 14px' }}>
        <div className="card">
          <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 6 }}>旅行總支出</div>
          <div className="mono" style={{ fontSize: 28, fontWeight: 500 }}>¥{totalJPY.toLocaleString()}</div>
          {totalTWD > 0 && <div className="mono" style={{ fontSize: 18, fontWeight: 500, color: 'var(--text-secondary)' }}>NT${totalTWD.toLocaleString()}</div>}
          <div style={{ fontSize: 12, color: 'var(--text-hint)', marginTop: 2 }}>{tripReceipts.length} 筆</div>
        </div>
      </div>

      <div className="page">
        {loading && <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 40 }}>載入中...</div>}

        {Object.entries(grouped).sort(([a], [b]) => b.localeCompare(a)).map(([date, items]) => {
          const dayJPY = items.filter(r => r.currency !== 'TWD').reduce((a, r) => a + (r.category === '代買' ? -r.amount : r.amount), 0)
          const dayTWD = items.filter(r => r.currency === 'TWD').reduce((a, r) => a + (r.category === '代買' ? -r.amount : r.amount), 0)
          const d = new Date(date)
          const weekdays = ['日', '一', '二', '三', '四', '五', '六']
          return (
            <div key={date}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 0 6px' }}>
                <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)' }}>
                  {date}（{weekdays[d.getDay()]}）
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  ¥{dayJPY.toLocaleString()}{dayTWD > 0 && ` · NT$${dayTWD.toLocaleString()}`}
                </div>
              </div>
              {items.map((r, i) => {
                const key = r.notionId ?? `${date}-${i}`
                const open = openId === key
                return (
                <div key={key} className="card" onClick={() => setOpenId(open ? null : key)}
                  style={{ marginBottom: 8, cursor: 'pointer' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div className={`avatar ${r.paidBy === settings.user1 ? 'avatar-1' : 'avatar-2'}`}>
                    {(r.paidBy || settings.user1).charAt(0)}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.items}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2, display: 'flex', gap: 4, alignItems: 'center' }}>
                      <span className={`tag ${TAG_MAP[r.category] ?? 'tag-其'}`}>{catLabel(r.category)}</span>
                      <span>{r.paymentMethod}</span>
                      {r.splitWith && <span style={{ color: 'var(--accent)', fontSize: 10 }}>⇌ 分帳</span>}
                      {r.category === '代買' && r.proxyFor && <span style={{ color: 'var(--text-hint)', fontSize: 10 }}>→ {r.proxyFor}</span>}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div className="mono" style={{ fontSize: 14, fontWeight: 500 }}>{r.currency === 'TWD' ? 'NT$' : '¥'}{r.amount.toLocaleString()}</div>
                  </div>
                  <span style={{ fontSize: 10, color: 'var(--text-hint)', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}>▼</span>
                  <button onClick={(e) => { e.stopPropagation(); deleteItem(r) }} style={{ background: 'none', border: 'none', color: 'var(--text-hint)', cursor: 'pointer', fontSize: 16, padding: '0 0 0 4px' }}>×</button>
                  </div>
              {open && (
                <>
                  <LineItemsView receipt={r} />
                  <button onClick={e => { e.stopPropagation(); router.push(`/edit/${r.notionId}`) }}
                    style={{ marginTop: 10, width: '100%', padding: 8, borderRadius: 8, border: '0.5px solid var(--border)', background: 'transparent', color: 'var(--text-secondary)', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}>
                    ✎ 編輯這筆
                  </button>
                </>
              )}
                </div>
                )
              })}
            </div>
          )
        })}
      </div>
      {/* 浮空新增按鈕 */}
      <button onClick={() => router.push('/add')}
        style={{ position: 'fixed', right: 20, bottom: 88, width: 52, height: 52, borderRadius: '50%', border: 'none', background: 'var(--accent)', color: 'white', fontSize: 26, cursor: 'pointer', boxShadow: '0 4px 16px rgba(176,112,64,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 40 }}>
        +
      </button>
      <BottomNav />
    </main>
  )
}
