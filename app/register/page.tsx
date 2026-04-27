import { auth, signIn } from '@/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import {
  getUserByEmail,
  createUser,
  validatePasswordStrength,
} from '@/lib/auth-helpers';

interface RegisterPageProps {
  searchParams: Promise<{ error?: string; email?: string }>;
}

const ERROR_MESSAGES: Record<string, string> = {
  email_taken:    '该邮箱已注册,请直接登录',
  invalid_email:  '请输入合法邮箱',
  weak_password:  '密码至少 8 位,且不能全是数字或同一字符',
  server_error:   '服务器繁忙,请稍后重试',
};

export default async function RegisterPage({ searchParams }: RegisterPageProps) {
  const session = await auth();
  if (session) redirect('/');
  const sp = await searchParams;
  const errorMsg = sp.error ? (ERROR_MESSAGES[sp.error] ?? '未知错误') : '';
  const prefilledEmail = sp.email ?? '';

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
      }}>
        {/* Logo */}
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 22 }}>
          <div style={{
            width: 52, height: 52, borderRadius: 10,
            background: 'linear-gradient(135deg, #38bdf8, #6366f1, #a855f7)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 8px 24px rgba(99,102,241,0.35)',
          }}>
            <span style={{ fontSize: 22, fontWeight: 900, color: '#fff' }}>S</span>
          </div>
        </div>

        <div style={{ textAlign: 'center', marginBottom: 22 }}>
          <span style={{
            fontSize: 9, fontWeight: 600, color: 'var(--ps-text-muted)',
            letterSpacing: 3, textTransform: 'uppercase',
            display: 'block', marginBottom: 4,
          }}>
            DIGIREPUB
          </span>
          <h1 style={{
            fontSize: 22, fontWeight: 900, margin: 0,
            color: 'var(--ps-text-primary)',
            letterSpacing: -0.5,
          }}>
            创建账号
          </h1>
          <p style={{ fontSize: 12, color: 'var(--ps-text-secondary)', marginTop: 6 }}>
            邮箱+密码即可注册,无需手机号
          </p>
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
          }}>
            {errorMsg}
          </div>
        )}

        <form
          action={async (formData: FormData) => {
            'use server';
            const email = String(formData.get('email') || '').trim().toLowerCase();
            const password = String(formData.get('password') || '');
            const name = String(formData.get('name') || '').trim();

            // 邮箱基础校验
            if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
              redirect(`/register?error=invalid_email&email=${encodeURIComponent(email)}`);
            }
            // 密码强度
            const strength = validatePasswordStrength(password);
            if (!strength.ok) {
              redirect(`/register?error=weak_password&email=${encodeURIComponent(email)}`);
            }
            // 唯一性
            const existing = await getUserByEmail(email);
            if (existing) {
              redirect(`/register?error=email_taken&email=${encodeURIComponent(email)}`);
            }
            // 创建
            try {
              await createUser({
                email,
                name: name || email.split('@')[0],
                password,
                provider: 'email',
              });
            } catch (err) {
              if (err && typeof err === 'object' && 'digest' in err) throw err; // Next.js redirect 透传
              redirect(`/register?error=server_error&email=${encodeURIComponent(email)}`);
            }
            // 自动登录
            await signIn('credentials', { email, password, redirectTo: '/' });
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          <input
            name="email" type="email" required placeholder="邮箱"
            defaultValue={prefilledEmail}
            style={inputStyle}
          />
          <input
            name="password" type="password" required minLength={8} placeholder="密码(至少 8 位)"
            style={inputStyle}
          />
          <input
            name="name" type="text" placeholder="昵称(可空)"
            style={inputStyle}
          />
          <button type="submit" style={primaryButtonStyle}>
            创建账号
          </button>
        </form>

        <div style={{
          textAlign: 'center',
          marginTop: 18,
          fontSize: 12,
          color: 'var(--ps-text-secondary)',
        }}>
          已有账号?{' '}
          <Link href="/login" style={{ color: 'var(--ps-accent)' }}>去登录</Link>
        </div>

        <p style={{
          fontSize: 10,
          color: 'var(--ps-text-muted)',
          lineHeight: 1.6,
          marginTop: 16,
          textAlign: 'center',
        }}>
          注册即表示你同意我们的服务条款与隐私政策。
        </p>
      </div>
    </div>
  );
}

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
