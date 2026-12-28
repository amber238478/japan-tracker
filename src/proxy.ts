import { NextRequest, NextResponse } from 'next/server'
import { COOKIE, denyIfLoggedOut, verifySession } from '@/lib/auth'

// 預設全部要登入；只有登入頁、登入 API 和圖示等靜態檔例外
export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl
  if (pathname === '/login' || pathname === '/api/login') return NextResponse.next()
  if (pathname.startsWith('/api/')) return denyIfLoggedOut(req) ?? NextResponse.next()
  if (verifySession(req.cookies.get(COOKIE)?.value)) return NextResponse.next()
  const url = new URL('/login', req.url)
  if (pathname !== '/') url.searchParams.set('next', pathname + search)
  return NextResponse.redirect(url)
}

export const config = {
  matcher: ['/((?!_next/static/|_next/image|favicon\\.png$|apple-touch-icon\\.png$|og-image\\.png$|manifest\\.json$).*)'],
}
