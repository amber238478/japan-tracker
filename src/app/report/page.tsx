'use client'
import { Fragment, useEffect, useRef, useState } from 'react'
import { getSettings, getActiveTrip, receiptBelongsToTrip } from '@/lib/settings'
import { calcSplit, attribute } from '@/lib/split'
import { Receipt } from '@/lib/types'
import { fetchReceipts } from '@/lib/fetchReceipts'
import { exportElementToPdf, isStandaloneApp, sharePdf } from '@/lib/pdfExport'
import { isShopping, countsAsShopping, catLabel, nestSubcategories } from '@/lib/categories'
import { paymentsIn } from '@/lib/payments'

const CATEGORIES = ['餐飲', '交通', '購物', '門票', '住宿', '藥品', '代買', '其他']
const CAT_COLORS: Record<string, string> = {
  '餐飲': '#4A7A42', '交通': '#3A6AAA', '購物': '#C4875A',
  '門票': '#7A5AA8', '住宿': '#2A7A9A', '藥品': '#C04040', '代買': '#B38700', '其他': '#A09A90'
}

function PersonSection({ name, recs, otherName }: { name: string; recs: Receipt[]; otherName: string }) {
  const jpy = recs.filter(r => r.currency !== 'TWD')
  const twd = recs.filter(r => r.currency === 'TWD')
  const total = (c: Receipt[]) => c.reduce((a, r) => a + attribute(r, name, otherName)[0], 0)
  const jpyTotal = total(jpy)
  const twdTotal = total(twd)
  const jpyShop = total(jpy.filter(r => isShopping(r.category)))
  const twdShop = total(twd.filter(r => isShopping(r.category)))

  const catRows = (receipts: Receipt[], grand: number): CatRow[] =>
    CATEGORIES.map(c => {
      const raw = receipts.filter(r => r.category === c)
        .reduce((a, r) => a + attribute(r, name, otherName)[0], 0)
      const amt = Math.abs(raw)
      const isDeduction = c === '代買'
      return amt > 0 ? { name: c, amt, pct: grand > 0 ? Math.round(amt / grand * 100) : 0, color: CAT_COLORS[c], isDeduction } : null
    }).filter((r): r is NonNullable<typeof r> => r !== null).sort((a, b) => (a.isDeduction ? 1 : 0) - (b.isDeduction ? 1 : 0) || b.amt - a.amt)

  const jpyCats = catRows(jpy, jpyTotal)
  const twdCats = catRows(twd, twdTotal)
  if (jpyTotal === 0 && twdTotal === 0) return null

  return (
    <section style={{ marginBottom: 18 }}>
      <h3 style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', color: '#666', borderBottom: '0.5px solid #ddd', paddingBottom: 4, marginBottom: 10 }}>
        {name} 的支出
      </h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginBottom: 8, fontSize: 11, color: '#333' }}>
        {jpyTotal > 0 && (
          <span>日幣 <strong>¥{total(jpy.filter(r => !countsAsShopping(r.category))).toLocaleString()}</strong>
            {jpyShop > 0 && <span style={{ color: '#888' }}>（不含購物）· 購物<strong style={{ color: '#C4875A' }}>¥{jpyShop.toLocaleString()}</strong> · 含購物 ¥{jpyTotal.toLocaleString()}</span>}
          </span>
        )}
        {twdTotal > 0 && (
          <span>台幣 <strong>NT${total(twd.filter(r => !countsAsShopping(r.category))).toLocaleString()}</strong>
            {twdShop > 0 && <span style={{ color: '#888' }}>（不含購物）· 購物<strong style={{ color: '#C4875A' }}>NT${twdShop.toLocaleString()}</strong></span>}
          </span>
        )}
      </div>
      {jpyCats.length > 0 && <CatTable rows={jpyCats} symbol="¥" />}
      {twdCats.length > 0 && <CatTable rows={twdCats} symbol="NT$" style={{ marginTop: 6 }} />}
    </section>
  )
}

type CatRow = { name: string; amt: number; pct: number; color: string; isDeduction?: boolean; subs?: CatRow[] }

// 購物（含子分類藥品）另外列：其他分類的百分比以「不含購物」的總額計算
function splitShopping(rows: CatRow[]): { main: CatRow[]; shops: CatRow[] } {
  const shops = nestSubcategories(rows.filter(r => isShopping(r.name)))
  const rest = rows.filter(r => !isShopping(r.name))
  const base = rest.filter(r => !r.isDeduction).reduce((a, r) => a + r.amt, 0)
  const main = rest.map(r => ({ ...r, pct: base > 0 ? Math.round(r.amt / base * 100) : 0 }))
  return { main, shops }
}

function CatTable({ rows: allRows, symbol, style: s }: { rows: CatRow[]; symbol: string; style?: React.CSSProperties }) {
  const { main: rows, shops } = splitShopping(allRows)
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 10, tableLayout: 'fixed', ...s }}>
      <colgroup>
        <col style={{ width: 56 }} />
        <col style={{ width: '55%' }} />
        <col />
        <col style={{ width: 32 }} />
      </colgroup>
      <tbody>
        {rows.map(r => (
          <tr key={r.name}>
            <td style={{ padding: '3px 0', color: r.isDeduction ? '#aaa' : '#444', whiteSpace: 'nowrap' }}>{r.isDeduction ? '↩ ' : ''}{catLabel(r.name)}</td>
            <td style={{ padding: '3px 8px' }}>
              <div style={{ background: '#f0f0f0', borderRadius: 2, height: 5 }}>
                <div style={{ width: `${r.pct}%`, height: '100%', borderRadius: 2, background: r.isDeduction ? '#ccc' : r.color }} />
              </div>
            </td>
            <td style={{ padding: '3px 0', textAlign: 'right', fontWeight: 500, whiteSpace: 'nowrap', color: r.isDeduction ? '#aaa' : undefined }}>
              {r.isDeduction ? '−' : ''}{symbol}{r.amt.toLocaleString()}
            </td>
            <td style={{ padding: '3px 0 3px 6px', color: '#999', whiteSpace: 'nowrap' }}>{r.pct}%</td>
          </tr>
        ))}
        {shops.map(shop => (
          <Fragment key={shop.name}>
            <tr>
              <td style={{ padding: '6px 0 3px', color: '#C4875A', whiteSpace: 'nowrap', borderTop: '0.5px dashed #ddd', fontWeight: 600 }}>{shop.name}</td>
              <td style={{ padding: '6px 8px 3px', color: '#aaa', fontSize: 9, borderTop: '0.5px dashed #ddd' }}>另計，不含在上方總額{shop.subs?.length ? '（含子分類）' : ''}</td>
              <td style={{ padding: '6px 0 3px', textAlign: 'right', fontWeight: 600, whiteSpace: 'nowrap', color: '#C4875A', borderTop: '0.5px dashed #ddd' }}>{symbol}{shop.amt.toLocaleString()}</td>
              <td style={{ borderTop: '0.5px dashed #ddd' }}></td>
            </tr>
            {shop.subs?.map(sub => (
              <tr key={sub.name}>
                <td style={{ padding: '1px 0 3px 10px', color: '#C4875A', whiteSpace: 'nowrap' }}>└ {sub.name}</td>
                <td></td>
                <td style={{ padding: '1px 0 3px', textAlign: 'right', whiteSpace: 'nowrap', color: '#C4875A' }}>{symbol}{sub.amt.toLocaleString()}</td>
                <td></td>
              </tr>
            ))}
          </Fragment>
        ))}
      </tbody>
    </table>
  )
}

function buildCombinedCats(receipts: Receipt[], currency: string): CatRow[] {
  const filtered = receipts.filter(r => r.currency === currency)
  const grossTotal = filtered.filter(r => r.category !== '代買').reduce((a, r) => a + r.amount, 0)
  const rows = CATEGORIES.map(c => {
    const amt = filtered.filter(r => r.category === c).reduce((a, r) => a + r.amount, 0)
    if (amt === 0) return null
    const isDeduction = c === '代買'
    return { name: c, amt, pct: grossTotal > 0 ? Math.round(amt / grossTotal * 100) : 0, color: CAT_COLORS[c], isDeduction } as CatRow
  }).filter((r): r is CatRow => r !== null)
  return rows.sort((a, b) => (a.isDeduction ? 1 : 0) - (b.isDeduction ? 1 : 0) || b.amt - a.amt)
}

export default function ReportPage() {
  const [receipts, setReceipts] = useState<Receipt[]>([])
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [readyFile, setReadyFile] = useState<File | null>(null) // 產生好但分享被擋，等使用者再點一次
  const [canPrint, setCanPrint] = useState(false)
  const reportRef = useRef<HTMLDivElement>(null)
  // 加到主畫面的 App 不支援列印，只在瀏覽器裡顯示「列印」
  useEffect(() => { setCanPrint(!isStandaloneApp()) }, [])
  const settings = getSettings()
  const trip = getActiveTrip(settings)
  const tripReceipts = receipts.filter(r => receiptBelongsToTrip(r.trip, settings))

  useEffect(() => {
    fetchReceipts().then(r => r.json()).then(d => {
      if (d.success) setReceipts(d.data)
    }).finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    const b = document.body
    const h = document.documentElement
    const prev = { bMax: b.style.maxWidth, bMargin: b.style.margin, hMax: h.style.maxWidth }
    b.style.maxWidth = 'none'
    b.style.margin = '0'
    h.style.maxWidth = 'none'
    return () => {
      b.style.maxWidth = prev.bMax
      b.style.margin = prev.bMargin
      h.style.maxWidth = prev.hMax
    }
  }, [])

  const savePdf = async () => {
    if (!reportRef.current) return
    setExporting(true)
    try {
      const { result, file } = await exportElementToPdf(reportRef.current, `${trip.name}-旅行帳單.pdf`, `${trip.name} 旅行帳單`)
      if (result === 'blocked') setReadyFile(file)
    } catch (e) {
      console.error(e)
      alert('PDF 產生失敗，請再試一次')
    } finally {
      setExporting(false)
    }
  }

  const tripEnd = new Date(trip.tripStart)
  tripEnd.setDate(tripEnd.getDate() + trip.tripDays - 1)
  const tripEndStr = tripEnd.toISOString().split('T')[0]

  const jpy = tripReceipts.filter(r => r.currency !== 'TWD')
  const twd = tripReceipts.filter(r => r.currency === 'TWD')
  const jpyTotal = jpy.reduce((a, r) => a + (r.category === '代買' ? -r.amount : r.amount), 0)
  const twdTotal = twd.reduce((a, r) => a + (r.category === '代買' ? -r.amount : r.amount), 0)

  const split = calcSplit(tripReceipts, settings.user1, settings.user2)
  const showJpy = Math.abs(split.JPY.balance) >= 100
  const showTwd = Math.abs(split.TWD.balance) >= 30

  const payRows = paymentsIn(jpy).map(p => ({
    name: p,
    amt: jpy.filter(r => r.paymentMethod === p && r.category !== '代買').reduce((a, r) => a + r.amount, 0)
  })).filter(p => p.amt > 0).sort((a, b) => b.amt - a.amt)

  const combinedJpyCats = buildCombinedCats(tripReceipts, 'JPY')
  const combinedTwdCats = buildCombinedCats(tripReceipts, 'TWD')
  const grossJpy = jpy.filter(r => r.category !== '代買').reduce((a, r) => a + r.amount, 0)
  const grossTwd = twd.filter(r => r.category !== '代買').reduce((a, r) => a + r.amount, 0)
  const proxyJpy = jpy.filter(r => r.category === '代買').reduce((a, r) => a + r.amount, 0)
  const shopJpy = jpy.filter(r => isShopping(r.category)).reduce((a, r) => a + r.amount, 0)
  const shopTwd = twd.filter(r => isShopping(r.category)).reduce((a, r) => a + r.amount, 0)
  const proxyTwd = twd.filter(r => r.category === '代買').reduce((a, r) => a + r.amount, 0)
  const top10jpy = [...jpy].filter(r => r.category !== '代買').sort((a, b) => b.amount - a.amount).slice(0, 10)
  const top10twd = [...twd].filter(r => r.category !== '代買').sort((a, b) => b.amount - a.amount).slice(0, 10)

  const sorted = [...tripReceipts].sort((a, b) => a.date.localeCompare(b.date))

  const downloadHtml = () => {
    const catTableHtml = (allRows: CatRow[], symbol: string) => { const { main: rows, shops } = splitShopping(allRows); return rows.map(r => `
      <tr>
        <td style="padding:3px 0;color:${r.isDeduction ? '#aaa' : '#444'};white-space:nowrap">${r.isDeduction ? '↩ ' : ''}${catLabel(r.name)}</td>
        <td style="padding:3px 8px;width:55%">
          <div style="background:#f0f0f0;border-radius:2px;height:5px">
            <div style="width:${r.pct}%;height:100%;border-radius:2px;background:${r.isDeduction ? '#ccc' : r.color}"></div>
          </div>
        </td>
        <td style="padding:3px 0;text-align:right;font-weight:500;white-space:nowrap;color:${r.isDeduction ? '#aaa' : 'inherit'}">${r.isDeduction ? '−' : ''}${symbol}${r.amt.toLocaleString()}</td>
        <td style="padding:3px 0 3px 6px;color:#999;white-space:nowrap">${r.pct}%</td>
      </tr>`).join('') + shops.map(shop => `
      <tr>
        <td style="padding:6px 0 3px;color:#C4875A;font-weight:600;white-space:nowrap;border-top:0.5px dashed #ddd">${shop.name}</td>
        <td style="padding:6px 8px 3px;color:#aaa;font-size:9px;border-top:0.5px dashed #ddd">另計，不含在上方總額${shop.subs?.length ? '（含子分類）' : ''}</td>
        <td style="padding:6px 0 3px;text-align:right;font-weight:600;color:#C4875A;border-top:0.5px dashed #ddd">${symbol}${shop.amt.toLocaleString()}</td>
        <td style="border-top:0.5px dashed #ddd"></td>
      </tr>` + (shop.subs ?? []).map(sub => `
      <tr>
        <td style="padding:1px 0 3px 10px;color:#C4875A;white-space:nowrap">└ ${sub.name}</td>
        <td></td>
        <td style="padding:1px 0 3px;text-align:right;color:#C4875A">${symbol}${sub.amt.toLocaleString()}</td>
        <td></td>
      </tr>`).join('')).join('') }

    const top10Html = (items: Receipt[], symbol: string) => items.map((r, i) => `
      <tr style="border-bottom:0.5px solid #f0f0f0">
        <td style="padding:4px 0;width:20px;color:#aaa;font-weight:500">${i + 1}</td>
        <td style="padding:4px 6px;word-break:break-all">${r.items}</td>
        <td style="padding:4px 0;color:#888;white-space:nowrap;font-size:9px">${r.date.slice(5)} · ${r.storeName || r.category}</td>
        <td style="padding:4px 0;text-align:right;font-weight:500;white-space:nowrap">${symbol}${r.amount.toLocaleString()}</td>
      </tr>`).join('')

    const detailRows = sorted.map((r, i) => {
      const bg = i % 2 === 0 ? 'white' : '#fafaf8'
      const sym = r.currency === 'TWD' ? 'NT$' : '¥'
      const items = r.lineItems ?? []
      const diff = r.amount - items.reduce((a, x) => a + (Number(x.price) || 0), 0)
      const subRows = items.map(x => `
      <tr class="sub" style="background:${bg}">
        <td></td><td></td>
        <td style="padding:1px 6px 1px 14px;color:#555;white-space:normal;word-break:break-all">└ ${x.name}${(x.qty ?? 1) > 1 ? ` ×${x.qty}` : ''}</td>
        <td style="padding:1px 6px;text-align:right;color:${x.price < 0 ? '#C04040' : '#555'}">${x.price < 0 ? '−' : ''}${sym}${Math.abs(x.price).toLocaleString()}</td><td></td><td></td><td></td>
      </tr>`).join('') + (items.length > 0 && diff !== 0 ? `
      <tr class="sub" style="background:${bg}">
        <td></td><td></td>
        <td style="padding:1px 6px 3px 14px;color:#999;white-space:normal">└ 其他（稅、尾數等差額）</td>
        <td style="padding:1px 6px 3px;text-align:right;color:#999">${diff < 0 ? '−' : ''}${sym}${Math.abs(diff).toLocaleString()}</td><td></td><td></td><td></td>
      </tr>` : '')
      return `
      <tr style="background:${bg}">
        <td>${r.date.slice(5)}</td>
        <td>${catLabel(r.category)}</td>
        <td style="white-space:normal;word-break:break-all${items.length ? ';font-weight:500' : ''}">${items.length ? `共 ${items.length} 項` : r.items}</td>
        <td style="text-align:right;font-weight:500">${sym}${r.amount.toLocaleString()}${r.splitWith ? ' <span style="font-size:8px;color:#B07040">AA</span>' : ''}${r.category === '代買' ? ' <span style="font-size:8px;color:#B38700">↩</span>' : ''}</td>
        <td style="white-space:normal;word-break:break-all">${r.category === '代買' && r.proxyFor ? `→ ${r.proxyFor}` : (r.storeName || '')}</td>
        <td>${r.paidBy}</td>
        <td>${r.paymentMethod}</td>
      </tr>` + subRows
    }).join('')

    const payRowsHtml = payRows.map(p => `
      <tr>
        <td style="padding:3px 0;width:90px;color:#444">${p.name}</td>
        <td style="padding:3px 8px;width:50%">
          <div style="background:#f0f0f0;border-radius:2px;height:5px">
            <div style="width:${grossJpy > 0 ? Math.round(p.amt / grossJpy * 100) : 0}%;height:100%;border-radius:2px;background:#B07040"></div>
          </div>
        </td>
        <td style="text-align:right;font-weight:500">¥${p.amt.toLocaleString()}</td>
        <td style="padding:3px 0 3px 6px;color:#999;width:32px">${grossJpy > 0 ? Math.round(p.amt / grossJpy * 100) : 0}%</td>
      </tr>`).join('')

    const html = `<!DOCTYPE html>
<html lang="zh-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${trip.name} 旅行帳單</title>
<style>
  html, body { -webkit-text-size-adjust: none; text-size-adjust: none; }
  .sub td { font-size: 9px !important; }
  body { font-family: -apple-system, 'Helvetica Neue', Arial, sans-serif; font-size: 11px; color: #222; line-height: 1.6; max-width: 680px; margin: 0 auto; padding: 24px; }
  h1 { font-size: 18px; font-weight: 700; margin: 0 0 4px; }
  h3 { font-size: 11px; font-weight: 600; letter-spacing: 0.08em; color: #666; border-bottom: 0.5px solid #ddd; padding-bottom: 4px; margin-bottom: 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 9.5px; table-layout: fixed; }
  th { padding: 5px 6px; text-align: left; font-weight: 600; color: #555; border-bottom: 0.5px solid #ddd; white-space: nowrap; overflow: hidden; }
  td { padding: 4px 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  @media print {
    @page { size: A4; margin: 14mm 14mm; }
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
</style>
</head>
<body>
<div style="margin-bottom:20px">
  <h1>${trip.name} 旅行帳單</h1>
  <div style="font-size:11px;color:#888">${trip.tripStart} ～ ${tripEndStr}　${trip.tripDays} 天　共 ${tripReceipts.length} 筆紀錄</div>
</div>

<section style="margin-bottom:18px">
  <h3>旅程總支出</h3>
  <div style="display:flex;gap:32px;font-size:13px">
    ${grossJpy > 0 ? `<div>日幣${shopJpy > 0 ? '（不含購物）' : ''}<br><strong style="font-size:17px">¥${(grossJpy - shopJpy).toLocaleString()}</strong>${proxyJpy > 0 ? `<div style="font-size:10px;color:#aaa;margin-top:3px">毛額 ¥${grossJpy.toLocaleString()} · 代買 −¥${proxyJpy.toLocaleString()}</div>` : ''}${shopJpy > 0 ? `<div style="font-size:11px;color:#555;margin-top:3px"><span style="color:#C4875A">購物 ¥${shopJpy.toLocaleString()}</span> · 含購物 ¥${jpyTotal.toLocaleString()}</div>` : ''}</div>` : ''}
    ${grossTwd > 0 ? `<div>台幣${shopTwd > 0 ? '（不含購物）' : ''}<br><strong style="font-size:17px">NT$${(grossTwd - shopTwd).toLocaleString()}</strong>${proxyTwd > 0 ? `<div style="font-size:10px;color:#aaa;margin-top:3px">毛額 NT$${grossTwd.toLocaleString()} · 代買 −NT$${proxyTwd.toLocaleString()}</div>` : ''}${shopTwd > 0 ? `<div style="font-size:11px;color:#555;margin-top:3px"><span style="color:#C4875A">購物 NT$${shopTwd.toLocaleString()}</span> · 含購物 NT$${twdTotal.toLocaleString()}</div>` : ''}</div>` : ''}
  </div>
</section>

${combinedJpyCats.length > 0 || combinedTwdCats.length > 0 ? `
<section style="margin-bottom:18px">
  <h3>合計分類支出</h3>
  ${combinedJpyCats.length > 0 ? `<table style="table-layout:fixed;margin-bottom:6px"><tbody>${catTableHtml(combinedJpyCats, '¥')}</tbody></table>` : ''}
  ${combinedTwdCats.length > 0 ? `<table style="table-layout:fixed"><tbody>${catTableHtml(combinedTwdCats, 'NT$')}</tbody></table>` : ''}
</section>` : ''}

${(showJpy || showTwd) ? `
<section style="margin-bottom:18px">
  <h3>分帳結算</h3>
  ${showJpy ? `<div style="font-size:13px;font-weight:500;margin-bottom:4px">${split.JPY.oweText}</div>` : ''}
  ${showTwd ? `<div style="font-size:13px;font-weight:500">${split.TWD.oweText}</div>` : ''}
</section>` : ''}

${payRows.length > 0 ? `
<section style="margin-bottom:18px">
  <h3>支付方式（JPY）</h3>
  <table style="table-layout:auto"><tbody>${payRowsHtml}</tbody></table>
</section>` : ''}

${top10jpy.length > 0 ? `
<section style="margin-bottom:18px">
  <h3>前十名消費（JPY）</h3>
  <table style="table-layout:auto"><tbody>${top10Html(top10jpy, '¥')}</tbody></table>
</section>` : ''}

${top10twd.length > 0 ? `
<section style="margin-bottom:18px">
  <h3>前十名消費（TWD）</h3>
  <table style="table-layout:auto"><tbody>${top10Html(top10twd, 'NT$')}</tbody></table>
</section>` : ''}

<section>
  <h3>完整消費明細</h3>
  <table>
    <colgroup>
      <col style="width:8%"><col style="width:9%"><col style="width:24%"><col style="width:14%"><col style="width:22%"><col style="width:8%"><col style="width:15%">
    </colgroup>
    <thead>
      <tr style="background:#f5f3f0">
        <th>日期</th><th>分類</th><th>品項</th><th style="text-align:right">金額</th><th>店名</th><th>付款人</th><th>支付方式</th>
      </tr>
    </thead>
    <tbody>${detailRows}</tbody>
  </table>
</section>
</body>
</html>`

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${trip.name}-旅行帳單.html`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <style>{`
        @media print {
          .no-print { display: none !important; }
          @page { size: A4; margin: 14mm 14mm; }
          body {
            -webkit-print-color-adjust: exact; print-color-adjust: exact;
            max-width: none !important; margin: 0 !important;
            background: white !important; padding: 0 !important;
          }
          .report-content {
            max-width: none !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .page-break { page-break-before: always; }
          tr { page-break-inside: avoid; }
          section { page-break-inside: avoid; }
          .table-scroll { overflow: visible !important; }
        }
        body { font-family: -apple-system, 'Helvetica Neue', Arial, sans-serif; }
        .table-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
      `}</style>

      {/* 列印/返回按鈕（不列印） */}
      <div className="no-print" style={{ display: 'flex', gap: 10, padding: '16px 20px', borderBottom: '0.5px solid #eee', background: '#fafaf8', flexWrap: 'wrap' }}>
        <button onClick={() => history.back()}
          style={{ padding: '7px 14px', borderRadius: 8, border: '0.5px solid #ddd', background: 'white', fontSize: 13, cursor: 'pointer' }}>
          ← 返回
        </button>
        <button onClick={savePdf} disabled={loading || exporting}
          style={{ padding: '7px 18px', borderRadius: 8, border: 'none', background: '#F24B2B', color: 'white', fontSize: 13, fontWeight: 600, cursor: 'pointer', opacity: (loading || exporting) ? 0.5 : 1 }}>
          {exporting ? 'PDF 產生中…' : '📄 儲存 / 分享 PDF'}
        </button>
        {readyFile && (
          <button onClick={async () => { const r = await sharePdf(readyFile, `${trip.name} 旅行帳單`); if (r !== 'blocked') setReadyFile(null) }}
            style={{ padding: '7px 18px', borderRadius: 8, border: '1px solid #F24B2B', background: '#FFF0EC', color: '#F24B2B', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            ✅ PDF 已產生，點這裡分享／儲存
          </button>
        )}
        {canPrint && (
          <button onClick={() => window.print()} disabled={loading} style={{ padding: '7px 14px', borderRadius: 8, border: '0.5px solid #ddd', background: 'white', fontSize: 13, cursor: 'pointer' }}>
            列印
          </button>
        )}
        <button onClick={downloadHtml} disabled={loading}
          style={{ padding: '7px 18px', borderRadius: 8, border: '0.5px solid #B07040', background: 'white', color: '#B07040', fontSize: 13, fontWeight: 500, cursor: 'pointer', opacity: loading ? 0.5 : 1 }}>
          下載 HTML
        </button>
        {loading && <span style={{ fontSize: 12, color: '#999', alignSelf: 'center' }}>載入中...</span>}
      </div>

      {/* 報表本體 */}
      <div ref={reportRef} className="report-content" style={{ maxWidth: 680, margin: '0 auto', padding: '20px 24px 40px', fontSize: 11, color: '#222', lineHeight: 1.6 }}>

        {/* 標題 */}
        <div style={{ marginBottom: 20 }}>
          <h1 style={{ fontSize: 18, fontWeight: 700, margin: '0 0 4px' }}>{trip.name} 旅行帳單</h1>
          <div style={{ fontSize: 11, color: '#888' }}>{trip.tripStart} ～ {tripEndStr}　{trip.tripDays} 天　共 {tripReceipts.length} 筆紀錄</div>
        </div>

        {/* 旅程總支出 */}
        <section style={{ marginBottom: 18 }}>
          <h3 style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', color: '#666', borderBottom: '0.5px solid #ddd', paddingBottom: 4, marginBottom: 10 }}>
            旅程總支出
          </h3>
          <div style={{ display: 'flex', gap: 32, fontSize: 13 }}>
            {grossJpy > 0 && (
              <div>
                日幣{shopJpy > 0 ? '（不含購物）' : ''}<br /><strong style={{ fontSize: 17 }}>¥{(grossJpy - shopJpy).toLocaleString()}</strong>
                {proxyJpy > 0 && <div style={{ fontSize: 10, color: '#aaa', marginTop: 3 }}>毛額 ¥{grossJpy.toLocaleString()} · 代買 −¥{proxyJpy.toLocaleString()}</div>}
                {shopJpy > 0 && <div style={{ fontSize: 11, color: '#555', marginTop: 3 }}><span style={{ color: '#C4875A' }}>購物 ¥{shopJpy.toLocaleString()}</span> · 含購物 ¥{jpyTotal.toLocaleString()}</div>}
              </div>
            )}
            {grossTwd > 0 && (
              <div>
                台幣{shopTwd > 0 ? '（不含購物）' : ''}<br /><strong style={{ fontSize: 17 }}>NT${(grossTwd - shopTwd).toLocaleString()}</strong>
                {proxyTwd > 0 && <div style={{ fontSize: 10, color: '#aaa', marginTop: 3 }}>毛額 NT${grossTwd.toLocaleString()} · 代買 −NT${proxyTwd.toLocaleString()}</div>}
                {shopTwd > 0 && <div style={{ fontSize: 11, color: '#555', marginTop: 3 }}><span style={{ color: '#C4875A' }}>購物 NT${shopTwd.toLocaleString()}</span> · 含購物 NT${twdTotal.toLocaleString()}</div>}
              </div>
            )}
          </div>
        </section>

        {/* 各自支出 */}
        <PersonSection name={settings.user1} recs={tripReceipts} otherName={settings.user2} />
        <PersonSection name={settings.user2} recs={tripReceipts} otherName={settings.user1} />

        {/* 分帳結算 */}
        {(showJpy || showTwd) && (
          <section style={{ marginBottom: 18 }}>
            <h3 style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', color: '#666', borderBottom: '0.5px solid #ddd', paddingBottom: 4, marginBottom: 10 }}>
              分帳結算
            </h3>
            {showJpy && <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 4 }}>{split.JPY.oweText}</div>}
            {showTwd && <div style={{ fontSize: 13, fontWeight: 500 }}>{split.TWD.oweText}</div>}
          </section>
        )}

        {/* 支付方式 */}
        {payRows.length > 0 && (
          <section style={{ marginBottom: 18 }}>
            <h3 style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', color: '#666', borderBottom: '0.5px solid #ddd', paddingBottom: 4, marginBottom: 10 }}>
              支付方式（JPY）
            </h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 10 }}>
              <tbody>
                {payRows.map(p => (
                  <tr key={p.name}>
                    <td style={{ padding: '3px 0', width: 90, color: '#444' }}>{p.name}</td>
                    <td style={{ padding: '3px 8px', width: '50%' }}>
                      <div style={{ background: '#f0f0f0', borderRadius: 2, height: 5 }}>
                        <div style={{ width: `${grossJpy > 0 ? Math.round(p.amt / grossJpy * 100) : 0}%`, height: '100%', borderRadius: 2, background: '#B07040' }} />
                      </div>
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 500 }}>¥{p.amt.toLocaleString()}</td>
                    <td style={{ padding: '3px 0 3px 6px', color: '#999', width: 32 }}>{grossJpy > 0 ? Math.round(p.amt / grossJpy * 100) : 0}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* 合計分類支出 */}
        {(combinedJpyCats.length > 0 || combinedTwdCats.length > 0) && (
          <section style={{ marginBottom: 18 }}>
            <h3 style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', color: '#666', borderBottom: '0.5px solid #ddd', paddingBottom: 4, marginBottom: 10 }}>
              合計分類支出
            </h3>
            {combinedJpyCats.length > 0 && <CatTable rows={combinedJpyCats} symbol="¥" />}
            {combinedTwdCats.length > 0 && <CatTable rows={combinedTwdCats} symbol="NT$" style={{ marginTop: 6 }} />}
          </section>
        )}

        {/* 前十名消費 */}
        {top10jpy.length > 0 && (
          <section style={{ marginBottom: 18 }}>
            <h3 style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', color: '#666', borderBottom: '0.5px solid #ddd', paddingBottom: 4, marginBottom: 10 }}>
              前十名消費（JPY）
            </h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 10 }}>
              <tbody>
                {top10jpy.map((r, i) => (
                  <tr key={i} style={{ borderBottom: '0.5px solid #f0f0f0' }}>
                    <td style={{ padding: '4px 0', width: 20, color: '#aaa', fontWeight: 500 }}>{i + 1}</td>
                    <td style={{ padding: '4px 6px', wordBreak: 'break-all' }}>{r.items}</td>
                    <td style={{ padding: '4px 0', color: '#888', whiteSpace: 'nowrap', fontSize: 9.5 }}>{r.date.slice(5)} · {r.storeName || r.category}</td>
                    <td style={{ padding: '4px 0', textAlign: 'right', fontWeight: 500, whiteSpace: 'nowrap' }}>¥{r.amount.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
        {top10twd.length > 0 && (
          <section style={{ marginBottom: 18 }}>
            <h3 style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', color: '#666', borderBottom: '0.5px solid #ddd', paddingBottom: 4, marginBottom: 10 }}>
              前十名消費（TWD）
            </h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 10 }}>
              <tbody>
                {top10twd.map((r, i) => (
                  <tr key={i} style={{ borderBottom: '0.5px solid #f0f0f0' }}>
                    <td style={{ padding: '4px 0', width: 20, color: '#aaa', fontWeight: 500 }}>{i + 1}</td>
                    <td style={{ padding: '4px 6px', wordBreak: 'break-all' }}>{r.items}</td>
                    <td style={{ padding: '4px 0', color: '#888', whiteSpace: 'nowrap', fontSize: 9.5 }}>{r.date.slice(5)} · {r.storeName || r.category}</td>
                    <td style={{ padding: '4px 0', textAlign: 'right', fontWeight: 500, whiteSpace: 'nowrap' }}>NT${r.amount.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* 完整明細 */}
        <div className="page-break" />
        <section>
          <h3 style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', color: '#666', borderBottom: '0.5px solid #ddd', paddingBottom: 4, marginBottom: 10 }}>
            完整消費明細
          </h3>
          <div className="table-scroll">
          <table className="detail-table" style={{ width: '100%', minWidth: 600, borderCollapse: 'collapse', fontSize: 9.5, tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: '8%' }} />
              <col style={{ width: '9%' }} />
              <col style={{ width: '24%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '22%' }} />
              <col style={{ width: '8%' }} />
              <col style={{ width: '15%' }} />
            </colgroup>
            <thead>
              <tr className="keep-next" style={{ background: '#f5f3f0' }}>
                {['日期', '分類', '品項', '金額', '店名', '付款人', '支付方式'].map(h => (
                  <th key={h} style={{ padding: '5px 6px', textAlign: h === '金額' ? 'right' : 'left', fontWeight: 600, color: '#555', borderBottom: '0.5px solid #ddd', overflow: 'hidden' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map((r, i) => {
                const bg = i % 2 === 0 ? 'white' : '#fafaf8'
                const sym = r.currency === 'TWD' ? 'NT$' : '¥'
                const items = r.lineItems ?? []
                const diff = r.amount - items.reduce((a, x) => a + (Number(x.price) || 0), 0)
                return (
                <Fragment key={r.notionId ?? i}>
                <tr className={items.length ? 'keep-next' : undefined} style={{ background: bg }}>
                  <td style={{ padding: '4px 6px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#666' }}>{r.date.slice(5)}</td>
                  <td style={{ padding: '4px 6px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{catLabel(r.category)}</td>
                  <td style={{ padding: '4px 6px', wordBreak: 'break-all', fontWeight: items.length ? 500 : undefined }}>{items.length ? `共 ${items.length} 項` : r.items}</td>
                  <td style={{ padding: '4px 6px', textAlign: 'right', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {r.currency === 'TWD' ? 'NT$' : '¥'}{r.amount.toLocaleString()}
                    {r.splitWith && <span style={{ fontSize: 8.5, color: '#B07040', marginLeft: 3 }}>AA</span>}
                  </td>
                  <td style={{ padding: '4px 6px', wordBreak: 'break-all', color: '#666' }}>
                    {r.category === '代買' && r.proxyFor ? `→ ${r.proxyFor}` : r.storeName}
                  </td>
                  <td style={{ padding: '4px 6px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.paidBy}</td>
                  <td style={{ padding: '4px 6px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#666' }}>{r.paymentMethod}</td>
                </tr>
                {/* 每個品項的個別金額 */}
                {items.map((x, j) => (
                  <tr key={j} className={j < items.length - 1 || diff !== 0 ? 'keep-next' : undefined} style={{ background: bg }}>
                    <td></td>
                    <td></td>
                    <td style={{ fontSize: 9, padding: '1px 6px 1px 14px', color: '#555', wordBreak: 'break-all' }}>
                      └ {x.name}{(x.qty ?? 1) > 1 ? ` ×${x.qty}` : ''}
                    </td>
                    <td style={{ fontSize: 9, padding: '1px 6px', textAlign: 'right', color: x.price < 0 ? '#C04040' : '#555', whiteSpace: 'nowrap' }}>
                      {x.price < 0 ? '−' : ''}{sym}{Math.abs(x.price).toLocaleString()}
                    </td>
                    <td></td><td></td><td></td>
                  </tr>
                ))}
                {items.length > 0 && diff !== 0 && (
                  <tr style={{ background: bg }}>
                    <td></td>
                    <td></td>
                    <td style={{ fontSize: 9, padding: '1px 6px 3px 14px', color: '#999' }}>└ 其他（稅、尾數等差額）</td>
                    <td style={{ fontSize: 9, padding: '1px 6px 3px', textAlign: 'right', color: '#999', whiteSpace: 'nowrap' }}>{diff < 0 ? '−' : ''}{sym}{Math.abs(diff).toLocaleString()}</td>
                    <td></td><td></td><td></td>
                  </tr>
                )}
                </Fragment>
                )
              })}
            </tbody>
          </table>
          </div>
        </section>
      </div>
    </>
  )
}
