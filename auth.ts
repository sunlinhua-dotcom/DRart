import NextAuth from 'next-auth';
import Google from 'next-auth/providers/google';
import Credentials from 'next-auth/providers/credentials';

const IS_DEV = process.env.NODE_ENV !== 'production';
const HAS_GOOGLE = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

// 生产/开发都启用:邮箱+密码登录(M1.3)
// authorize 在请求时动态 import auth-helpers,避免 server-only 模块在 edge/build 阶段被求值
const emailCredentials = Credentials({
  id: 'credentials',
  name: '邮箱密码',
  credentials: {
    email: { label: '邮箱', type: 'email' },
    password: { label: '密码', type: 'password' },
  },
  async authorize(creds) {
    const email = String(creds?.email || '').trim().toLowerCase();
    const password = String(creds?.password || '');
    if (!email || !password) return null;
    const { getUserByEmail, verifyPassword, touchLastLogin } = await import('@/lib/auth-helpers');
    const user = await getUserByEmail(email);
    if (!user?.passwordHash) return null;
    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) return null;
    await touchLastLogin(user.id);
    return { id: user.id, email: user.email, name: user.name ?? email.split('@')[0] };
  },
});

// Dev-only:填任意邮箱即可登录,不校验密码。生产构建(NODE_ENV=production)不启用。
// 同时落 users 表,保证后续操作 user_id 一致
const devCredentials = Credentials({
  id: 'dev',
  name: '本地开发登录',
  credentials: {
    email: { label: '邮箱', type: 'email', placeholder: 'me@example.com' },
    name:  { label: '昵称', type: 'text',  placeholder: 'Local Dev' },
  },
  async authorize(creds) {
    const email = String(creds?.email || '').trim().toLowerCase();
    if (!email) return null;
    const name = String(creds?.name || '').trim() || email.split('@')[0];
    const { getUserByEmail, createUser, touchLastLogin } = await import('@/lib/auth-helpers');
    let user = await getUserByEmail(email);
    if (!user) {
      user = await createUser({ email, name, provider: 'dev' });
    } else {
      await touchLastLogin(user.id);
    }
    return { id: user.id, email: user.email, name: user.name ?? name };
  },
});

export const { handlers, auth: rawAuth, signIn, signOut } = NextAuth({
  trustHost: true,
  providers: [
    ...(HAS_GOOGLE ? [Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
    })] : []),
    emailCredentials,
    ...(IS_DEV ? [devCredentials] : []),
  ],
  pages: {
    signIn: '/login',
  },
  session: {
    strategy: 'jwt',
  },
  callbacks: {
    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
      }
      return session;
    },
    async jwt({ token, account, profile, user }) {
      // 首次 sign-in 时 user 有值
      if (user) {
        token.sub = user.id;
      }
      // Google OAuth 流:首次登录建/链 user 行 + 同 email 归一
      if (account?.provider === 'google' && profile?.email) {
        const email = String(profile.email).toLowerCase();
        const { getUserByEmail, createUser, linkProviderToUser, touchLastLogin } =
          await import('@/lib/auth-helpers');
        const existing = await getUserByEmail(email);
        if (existing) {
          await linkProviderToUser(email, 'google');
          await touchLastLogin(existing.id);
          token.sub = existing.id;
        } else {
          const created = await createUser({
            email,
            name: typeof profile.name === 'string' ? profile.name : email.split('@')[0],
            provider: 'google',
            externalId: account.providerAccountId,
            avatarUrl: typeof profile.picture === 'string' ? profile.picture : undefined,
          });
          token.sub = created.id;
        }
        token.googleId = account.providerAccountId;
      }
      return token;
    },
  },
});

/**
 * 防御版 auth():
 *   - 无参 await auth() (SSR 拿 session) → 抛 JWTSessionError 时返回 null
 *   - auth(callback)(middleware/route 装饰器用法) → 透传给原生 auth,不动其行为
 *
 * dev 期跨重启换 secret 很常见,生产 secret 轮换也可能,都不应让 RootLayout 整体崩
 */
export const auth: typeof rawAuth = ((...args: unknown[]) => {
  // middleware / route handler 装饰器用法:auth(callback) 同步返回一个 middleware function,不 await
  if (args.length > 0 && typeof args[0] === 'function') {
    // @ts-expect-error - 透传给原生 auth(callback) 签名
    return rawAuth(...args);
  }

  // SSR / server action 用法:await auth() 拿 session;此处包一层 try/catch
  return (async () => {
    try {
      // @ts-expect-error - 0 参或 req 参透传
      return await rawAuth(...args);
    } catch (err) {
      if (process.env.NODE_ENV !== 'production') {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn('[auth] session decode failed (likely stale cookie):', msg.slice(0, 120));
      }
      return null;
    }
  })();
}) as typeof rawAuth;
