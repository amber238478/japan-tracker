'use client'
import { useEffect, useState } from 'react'
import { LOAD_ERROR_EVENT } from '@/lib/fetchReceipts'

/** 紀錄讀取失敗時，在畫面上方明講，並提供重試 */
export default function LoadErrorBanner() {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const on = () => setShow(true)
    window.addEventListener(LOAD_ERROR_EVENT, on)
    return () => window.removeEventListener(LOAD_ERROR_EVENT, on)
  }, [])
  if (!show) return null
  return (
    <div role="alert" className="no-print" style={{ position: 'sticky', top: 0, zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '10px 16px', background: '#FFF0EC', color: '#A02010', fontSize: 13 }}>
      <span>紀錄讀取失敗，下面的金額不是真的 0。</span>
      <button onClick={() => window.location.reload()}
        style={{ flexShrink: 0, padding: '6px 12px', borderRadius: 8, border: '1px solid #A02010', background: 'white', color: '#A02010', fontSize: 13, fontFamily: 'inherit', cursor: 'pointer' }}>重試</button>
    </div>
  )
}
