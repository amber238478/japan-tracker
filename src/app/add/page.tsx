'use client'
import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { getSettings, getActiveTrip } from '@/lib/settings'
import { Category, PaymentMethod } from '@/lib/types'
import { confirmNotDuplicate, markReceiptsDirty } from '@/lib/fetchReceipts'
import SplitShare from '@/components/SplitShare'
import ScanOverlay from '@/components/ScanOverlay'
import { useReceiptScan } from '@/lib/useReceiptScan'
import { catLabel } from '@/lib/categories'
import { localToday } from '@/lib/date'
import { paymentOptions } from '@/lib/payments'

const CATEGORIES: Category[] = ['餐飲', '交通', '購物', '門票', '住宿', '藥品', '代買', '其他']

export default function AddPage() {
  const router = useRouter()
  const s = getSettings()
  const trip = getActiveTrip(s)
  const [saving, setSaving] = useState(false)
  const uploadRef = useRef<HTMLInputElement>(null)
  const { busy: scanning, stage, scan } = useReceiptScan()
  const [form, setForm] = useState({
    items: '', storeName: '', amount: '', currency: 'JPY' as 'JPY' | 'TWD',
    category: '餐飲' as Category, paymentMethod: '現金' as PaymentMethod,
    date: localToday(),
    paidBy: s.user1, splitWith: null as string | null, splitRatio: 0.5, proxyFor: '', notes: '',
    storeNameJa: '', itemsJa: '', region: '', trip: trip.name,
  })

  const set = (key: string, val: any) => setForm(f => ({ ...f, [key]: val }))

  const save = async () => {
    if (!form.items || !form.amount) return alert('請填寫品項和金額')
    setSaving(true)
    try {
      const amount = Math.round(Number(form.amount))
      if (!(await confirmNotDuplicate({ ...form, amount }))) return
      const res = await fetch('/api/notion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, amount, currency: form.currency })
      })
      const d = await res.json()
      if (!d.success) { alert('儲存失敗：' + (d.error || '未知錯誤')); return }
      markReceiptsDirty()
      router.push('/')
    } catch {
      alert('儲存失敗')
    } finally {
      setSaving(false)
    }
  }

  return (
    <main style={{ padding: '20px 16px 100px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
        <button onClick={() => router.back()} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: 'var(--text-secondary)' }}>←</button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 20, fontWeight: 700 }}>手動新增</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>沒有收據時使用</div>
        </div>
        {/* 從相簿選收據照片 → AI 辨識 → 確認頁 */}
        <button onClick={() => uploadRef.current?.click()} disabled={scanning}
          style={{ flexShrink: 0, padding: '8px 12px', borderRadius: 10, border: '1px solid var(--accent)', background: 'var(--accent-light)', color: 'var(--accent)', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
          🖼️ 相簿上傳
        </button>
        <input ref={uploadRef} type="file" accept="image/*" style={{ display: 'none' }}
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) scan(f) }} />
      </div>
      {scanning && <ScanOverlay stage={stage} />}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="card">
          <div style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.06em', marginBottom: 8 }}>品項 *</div>
          <input value={form.items} onChange={e => set('items', e.target.value)} placeholder="例：拉麵、啤酒" style={{ marginBottom: 8 }} />
          <input value={form.storeName} onChange={e => set('storeName', e.target.value)} placeholder="店名（選填）" />
        </div>

        <div className="card" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 10 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <div style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.06em' }}>金額 *</div>
              <select value={form.currency} onChange={e => set('currency', e.target.value)} style={{ fontSize: 12 }}>
                <option value="JPY">JPY</option>
                <option value="TWD">TWD</option>
              </select>
            </div>
            <input type="number" value={form.amount} onChange={e => set('amount', e.target.value)} placeholder="0" />
          </div>
          <div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.06em', marginBottom: 6 }}>日期</div>
            <input type="date" value={form.date} onChange={e => set('date', e.target.value)} />
          </div>
        </div>

        <div className="card" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 10 }}>
          <div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.06em', marginBottom: 6 }}>類別</div>
            <select value={form.category} onChange={e => set('category', e.target.value)}>
              {CATEGORIES.map(c => <option key={c} value={c}>{catLabel(c)}</option>)}
            </select>
          </div>
          <div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.06em', marginBottom: 6 }}>支付方式</div>
            <select value={form.paymentMethod} onChange={e => set('paymentMethod', e.target.value)}>
              {paymentOptions(form.paymentMethod).map(p => <option key={p}>{p}</option>)}
            </select>
          </div>
        </div>

        {form.category === '代買' && (
          <div className="card">
            <div style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.06em', marginBottom: 8 }}>代買對象</div>
            <input value={form.proxyFor} onChange={e => set('proxyFor', e.target.value)} placeholder="幫誰買？（例：媽媽）" />
          </div>
        )}

        {/* Split */}
        <div className="card">
          <div style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.06em', marginBottom: 10 }}>分帳（選填）</div>
          <div style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>付款人</div>
            <div style={{ display: 'flex', gap: 8 }}>
              {[s.user1, s.user2].map(u => (
                <button key={u} onClick={() => setForm((f: any) => ({ ...f, paidBy: u, splitWith: f.splitWith == null ? f.splitWith : (u === s.user1 ? s.user2 : s.user1) }))}
                  style={{ flex: 1, padding: '8px', borderRadius: 8, border: '0.5px solid', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13,
                    borderColor: form.paidBy === u ? 'var(--accent)' : 'var(--border)',
                    background: form.paidBy === u ? 'var(--accent-light)' : 'transparent',
                    color: form.paidBy === u ? 'var(--accent)' : 'var(--text-secondary)' }}>
                  {u}
                </button>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={() => set('splitWith', null)}
              style={{ flex: 1, padding: '8px', borderRadius: 8, border: '0.5px solid', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13,
                borderColor: 'var(--border)', background: form.splitWith === null ? 'var(--bg-surface)' : 'transparent',
                color: form.splitWith === null ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
              不分帳
            </button>
            <button onClick={() => set('splitWith', form.paidBy === s.user1 ? s.user2 : s.user1)}
              style={{ flex: 1, padding: '8px', borderRadius: 8, border: '0.5px solid', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13,
                borderColor: form.splitWith !== null ? 'var(--accent)' : 'var(--border)',
                background: form.splitWith !== null ? 'var(--accent-light)' : 'transparent',
                color: form.splitWith !== null ? 'var(--accent)' : 'var(--text-secondary)' }}>
              AA 分帳
            </button>
          </div>
          {form.splitWith !== null && (
            <SplitShare users={[s.user1, s.user2]} total={Number(form.amount) || 0} ratio={form.splitRatio} paidBy={form.paidBy} splitWith={form.splitWith} currency={form.currency} onChange={v => set('splitRatio', v)} />
          )}
        </div>

        <button className="btn-primary" onClick={save} disabled={saving} style={{ opacity: saving ? 0.5 : 1 }}>
          {saving ? '儲存中...' : '儲存'}
        </button>
      </div>
    </main>
  )
}
