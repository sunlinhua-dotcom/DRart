import { auth } from '@/auth';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// 不需要登录的公开路径
const PUBLIC_PATHS = ['/', '/login', '/register', '/api/auth', '/api/images', '/api/brand-assets', '/api/fonts'];

export default auth((req: NextRequest & { auth: unknown }) => {
  const { pathname } = req.nextUrl;
  
  // 检查是否是公开路径
  const isPublic = PUBLIC_PATHS.some(path =>
    pathname === path || pathname.startsWith(`${path}/`) || pathname.startsWith('/api/auth')
  );
  
  // 未登录且访问私有路由 → 重定向到登录页
  if (!req.auth && !isPublic) {
    const loginUrl = new URL('/login', req.url);
    loginUrl.searchParams.set('callbackUrl', encodeURIComponent(req.url));
    return NextResponse.redirect(loginUrl);
  }
  
  return NextResponse.next();
});

export const config = {
  matcher: [
    // 匹配所有路由，排除静态资源和 favicon
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};