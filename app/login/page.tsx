import { auth, signIn } from '@/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';

const IS_DEV = process.env.NODE_ENV !== 'production';
const HAS_GOOGLE = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

interface LoginPageProps {
  searchParams: Promise<{ error?: string; callbackUrl?: string }>;
}

const ERROR_MESSAGES: Record<string, string> = {
  CredentialsSignin: '邮箱或密码错误',
  invalid:           '邮箱或密码错误',
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const session = await auth();
  if (session) redirect('/');
  const sp = await searchParams;
  const errorMsg = sp.error ? (ERROR_MESSAGES[sp.error] ?? '登录失败,请重试') : '';

  return (
    <div style={{
      minHeight: '100vh',
      background: 'radial-gradient(circle at 30% 20%, rgba(38,128,235,0.10), transparent 60%), radial-gradient(circle at 80% 80%, rgba(124,58,237,0.08), transparent 60%), var(--ps-bg-app)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: 'var(--font-sans), system-ui',
      padding: '24px',
      color: 'var(--ps-text-primary)',
    }}>
      <div style={{
        position: 'relative', zIndex: 1,
        background: 'var(--ps-bg-panel)',
        borderRadius: 6,
        border: '1px solid #000',
        boxShadow: '0 24px 80px rgba(0,0,0,0.6)',
        padding: '40px 36px',
        width: '100%',
        maxWidth: 400,
        textAlign: 'center',
      }}>
        {/* Logo */}
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 22 }}>
          <div style={{
            width: 52, height: 52, borderRadius: 10,
            background: 'linear-gradient(135deg, #38bdf8, #6366f1, #a855f7)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 8px 24px rgba(99,102,241,0.35)',
            position: 'relative', overflow: 'hidden',
          }}>
            <div style={{
              position: 'absolute', inset: 0,
              background: 'linear-gradient(45deg, transparent 30%, rgba(255,255,255,0.18) 50%, transparent 70%)',
            }} />
            <span style={{
              fontSize: 22, fontWeight: 900, color: '#fff',
              fontFamily: 'var(--font-display), system-ui',
              position: 'relative', zIndex: 1,
            }}>S</span>
          </div>
        </div>

        <div style={{ marginBottom: 18 }}>
          <span style={{
            fontSize: 9, fontWeight: 600, color: 'var(--ps-text-muted)',
            letterSpacing: 3, textTransform: 'uppercase',
            display: 'block', marginBottom: 4,
          }}>
            DIGIREPUB
          </span>
          <h1 style={{
            fontSize: 26, fontWeight: 900, margin: 0,
            background: 'linear-gradient(135deg, var(--ps-text-primary) 60%, #6366f1)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            fontFamily: 'var(--font-display), system-ui',
            letterSpacing: -0.5,
          }}>
            SUPERART
          </h1>
        </div>

        {errorMsg && (
          <div style={{
            background: 'rgba(227,72,80,0.12)',
            border: '1px solid rgba(227,72,80,0.4)',
            color: '#FF8A8F',
            padding: '8px 12px',
            borderRadius: 4,
            fontSize: 12,
            marginBottom: 12,
            textAlign: 'left',
          }}>
            {errorMsg}
          </div>
        )}

        {/* 邮箱密码登录 — 始终显示作为主入口 */}
        <form
          action={async (formData: FormData) => {
            'use server';
            const email = String(formData.get('email') || '').trim().toLowerCase();
            const password = String(formData.get('password') || '');
            if (!email || !password) {
              redirect('/login?error=invalid');
            }
            try {
              await signIn('credentials', { email, password, redirectTo: '/' });
            } catch (err) {
              // next-auth 的 redirect 走特殊机制,要透传
              if (err && typeof err === 'object' && 'digest' in err) throw err;
              redirect('/login?error=CredentialsSignin');
            }
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: 8, textAlign: 'left' }}
        >
          <input name="email" type="email" required placeholder="邮箱" style={inputStyle} />
          <input name="password" type="password" required placeholder="密码" style={inputStyle} />
          <button type="submit" style={primaryButtonStyle}>登录</button>
        </form>

        <div style={{ textAlign: 'center', marginTop: 12, fontSize: 12, color: 'var(--ps-text-secondary)' }}>
          还没账号?{' '}
          <Link href="/register" style={{ color: 'var(--ps-accent)' }}>立即注册</Link>
        </div>

        {/* Google 登录 */}
        {HAS_GOOGLE && (
          <>
            <Divider label="或" />
            <form action={async () => {
              'use server';
              await signIn('google', { redirectTo: '/' });
            }}>
              <button type="submit" style={secondaryButtonStyle}>
                <GoogleIcon />
                使用 Google 账号登录
              </button>
            </form>
          </>
        )}

        {/* 没配 Google 时友好提示 */}
        {!HAS_GOOGLE && !IS_DEV && (
          <p style={{
            fontSize: 11, color: 'var(--ps-text-muted)', marginTop: 16,
            lineHeight: 1.6,
          }}>
            管理员未配置 Google 登录,请使用邮箱注册/登录。
          </p>
        )}

        {/* Dev 本地登录 */}
        {IS_DEV && (
          <>
            <Divider label="本地开发" />
            <form
              action={async (formData: FormData) => {
                'use server';
                const email = String(formData.get('email') || '').trim();
                const name  = String(formData.get('name')  || '').trim();
                if (!email) return;
                await signIn('dev', { email, name, redirectTo: '/' });
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: 8, textAlign: 'left' }}
            >
              <input
                name="email" type="email" required placeholder="me@example.com"
                defaultValue="dev@local.test" style={inputStyle}
              />
              <input
                name="name" type="text" placeholder="昵称(可空)"
                defaultValue="Local Dev" style={inputStyle}
              />
              <button type="submit" style={accentButtonStyle}>
                本地开发登录(无需密码)
              </button>
            </form>
          </>
        )}

        <p style={{
          fontSize: 10, color: 'var(--ps-text-muted)', lineHeight: 1.6,
          margin: 0, marginTop: 18,
        }}>
          登录即表示你同意我们的服务条款与隐私政策。
        </p>
      </div>
    </div>
  );
}

// ─── 样式片段 ──────────────────────────────────

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '10px 12px',
  borderRadius: 4,
  border: '1px solid var(--ps-border-soft)',
  background: 'var(--ps-bg-app)',
  color: 'var(--ps-text-primary)',
  fontSize: 13,
  fontFamily: 'var(--font-sans), system-ui',
};

const primaryButtonStyle: React.CSSProperties = {
  width: '100%',
  padding: '11px 20px',
  borderRadius: 4,
  border: '1px solid var(--ps-accent)',
  background: 'var(--ps-accent)',
  cursor: 'pointer',
  fontSize: 13,
  fontWeight: 600,
  color: '#fff',
  fontFamily: 'var(--font-sans), system-ui',
  marginTop: 4,
};

const secondaryButtonStyle: React.CSSProperties = {
  width: '100%',
  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
  padding: '11px 20px',
  borderRadius: 4,
  border: '1px solid var(--ps-border-soft)',
  background: 'var(--ps-bg-tool-hover)',
  cursor: 'pointer',
  fontSize: 13, fontWeight: 600, color: 'var(--ps-text-primary)',
  fontFamily: 'var(--font-sans), system-ui',
};

const accentButtonStyle: React.CSSProperties = {
  ...primaryButtonStyle,
};

function Divider({ label }: { label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '16px 0' }}>
      <div style={{ flex: 1, height: 1, background: 'var(--ps-border-soft)' }} />
      <span style={{ fontSize: 10, color: 'var(--ps-text-muted)' }}>{label}</span>
      <div style={{ flex: 1, height: 1, background: 'var(--ps-border-soft)' }} />
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
    </svg>
  );
}
