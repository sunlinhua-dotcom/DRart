// NextAuth v5 catch-all route — 把 auth.ts 暴露的 handlers 接到 HTTP /api/auth/* 上
// 缺这一个文件 → 所有 /api/auth/signin、/api/auth/callback/google 都 404
import { handlers } from '@/auth';
export const { GET, POST } = handlers;
