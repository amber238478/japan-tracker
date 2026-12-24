'use client'
import { useState } from 'react'

// 只接受站內路徑，避免登入後被導到別的網站
function nextPath(): string {
  const raw = new URLSearchParams(window.location.search).get('next') || '/'
  try {
    const url = new URL(raw, window.location.origin)
    return url.origin === window.location.origin ? url.pathname + url.search : '/'
  } catch {
    return '/'
  }
}

export default function LoginPage() {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      const d = await res.json()
      if (d.success) {
        window.location.replace(nextPath())
        return
      }
      setError(d.error || '登入失敗')
    } catch {
      setError('連不上網路，請再試一次')
    }
    setBusy(false)
  }

  return (
    <main style={{ maxWidth: 360, margin: '0 auto', padding: '22vh 24px 24px' }}>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 6 }}>旅行記帳</h1>
      <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 24 }}>輸入密碼後，這台裝置 180 天內不用再登入。</p>
      <form onSubmit={submit}>
        <input type="text" name="username" autoComplete="username" value="japan-tracker" readOnly hidden />
        <label htmlFor="password" style={{ display: 'block', fontSize: 13, marginBottom: 6 }}>密碼</label>
        <input id="password" type="password" autoComplete="current-password" value={password}
          onChange={e => setPassword(e.target.value)} required />
        {error && <p role="alert" style={{ color: '#C02010', fontSize: 13, marginTop: 10 }}>{error}</p>}
        <button className="btn-primary" type="submit" disabled={busy} style={{ marginTop: 16 }}>{busy ? '登入中…' : '登入'}</button>
      </form>
    </main>
  )
}
