import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import { getUserById, getProviders } from '@/lib/auth-helpers';
import { PSPage, PSCard } from '@/components/ps/primitives';
import {
  updateNameAction,
  changePasswordAction,
  unlinkProviderAction,
  logoutAction,
} from './actions';

interface AccountPageProps {
  searchParams: Promise<{ error?: string; ok?: string }>;
}

const FEEDBACK_MESSAGES: Record<string, { kind: 'ok' | 'error'; text: string }> = {
  name_updated:    { kind: 'ok',    text: '昵称已更新' },
  pw_updated:      { kind: 'ok',    text: '密码已更新' },
  unlinked:        { kind: 'ok',    text: '已解绑' },
  name_empty:      { kind: 'error', text: '昵称不能为空' },
  pw_failed:       { kind: 'error', text: '密码更新失败' },
  keep_at_least_one: { kind: 'error', text: '至少保留一种登录方式' },
};

function pickFeedback(error?: string, ok?: string): { kind: 'ok' | 'error'; text: string } | null {
  if (error) {
    const found = FEEDBACK_MESSAGES[error];
    if (found) return found;
    // 模糊匹配 pw_<reason>
    if (error.startsWith('pw_')) return { kind: 'error', text: error.slice(3) };
    if (error.startsWith('unlink_')) return { kind: 'error', text: error.slice(7) };
    return { kind: 'error', text: '操作失败' };
  }
  if (ok) {
    const found = FEEDBACK_MESSAGES[ok];
    if (found) return found;
    return { kind: 'ok', text: '已更新' };
  }
  return null;
}

export default async function AccountPage({ searchParams }: AccountPageProps) {
  const session = await auth();
  if (!session?.user?.id) redirect('/login');
  const user = await getUserById(session.user.id);
  if (!user) redirect('/login');

  const sp = await searchParams;
  const feedback = pickFeedback(sp.error, sp.ok);

  const providers = getProviders(user);
  const hasEmail = providers.includes('email');
  const hasGoogle = providers.includes('google');

  return (
    <PSPage active="account" maxWidth={760}>
      <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h1 style={{
          fontSize: 22, fontWeight: 700, color: 'var(--ps-text-primary)',
          margin: 0,
        }}>
          账号设置
        </h1>

        {feedback && (
          <div style={{
            background: feedback.kind === 'ok'
              ? 'rgba(43,162,69,0.12)'
              : 'rgba(227,72,80,0.12)',
            border: `1px solid ${feedback.kind === 'ok' ? 'rgba(43,162,69,0.4)' : 'rgba(227,72,80,0.4)'}`,
            color: feedback.kind === 'ok' ? '#7BD89A' : '#FF8A8F',
            padding: '8px 12px',
            borderRadius: 4,
            fontSize: 12,
          }}>
            {feedback.text}
          </div>
        )}

        {/* 基本信息 */}
        <PSCard>
          <div style={{ padding: 20 }}>
            <h2 style={sectionTitle}>基本信息</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 16 }}>
              <Avatar name={user.name ?? user.email} avatarUrl={user.avatarUrl} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--ps-text-primary)' }}>
                  {user.name ?? '未设置昵称'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--ps-text-secondary)' }}>{user.email}</div>
                <div style={{ fontSize: 11, color: 'var(--ps-text-muted)', marginTop: 4 }}>
                  注册于 {new Date(user.createdAt).toLocaleDateString()}
                  {user.lastLoginAt && ` · 最后登录 ${new Date(user.lastLoginAt).toLocaleString()}`}
                </div>
              </div>
            </div>

            <form action={updateNameAction} style={{ display: 'flex', gap: 8 }}>
              <input
                name="name" type="text" defaultValue={user.name ?? ''}
                placeholder="昵称" style={inputStyle}
              />
              <button type="submit" style={primaryBtn}>更新昵称</button>
            </form>
          </div>
        </PSCard>

        {/* Credits 余额 */}
        <PSCard>
          <div style={{ padding: 20 }}>
            <h2 style={sectionTitle}>订阅 & 余额</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 11, color: 'var(--ps-text-muted)', textTransform: 'uppercase', letterSpacing: 1 }}>
                  当前计划
                </div>
                <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--ps-text-primary)' }}>
                  {user.plan === 'free' ? 'Free 免费版' : user.plan}
                </div>
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 11, color: 'var(--ps-text-muted)', textTransform: 'uppercase', letterSpacing: 1 }}>
                  Credits 余额
                </div>
                <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--ps-accent)' }}>
                  {user.creditsBalance}
                </div>
              </div>
            </div>
            <p style={{ fontSize: 11, color: 'var(--ps-text-muted)', marginTop: 12, lineHeight: 1.6 }}>
              详细账单与订阅管理将在后续版本上线。
            </p>
          </div>
        </PSCard>

        {/* 修改密码 */}
        {hasEmail && (
          <PSCard>
            <div style={{ padding: 20 }}>
              <h2 style={sectionTitle}>修改密码</h2>
              <form action={changePasswordAction} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <input
                  name="oldPassword" type="password" required
                  placeholder="当前密码" style={inputStyle}
                />
                <input
                  name="newPassword" type="password" required minLength={8}
                  placeholder="新密码(至少 8 位)" style={inputStyle}
                />
                <div>
                  <button type="submit" style={primaryBtn}>更新密码</button>
                </div>
              </form>
            </div>
          </PSCard>
        )}

        {/* 登录方式 */}
        <PSCard>
          <div style={{ padding: 20 }}>
            <h2 style={sectionTitle}>登录方式</h2>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <ProviderRow
                label="邮箱密码" linked={hasEmail} provider="email"
                lockedReason={providers.length === 1 && hasEmail ? '至少保留一种登录方式' : undefined}
              />
              <ProviderRow
                label="Google" linked={hasGoogle} provider="google"
                lockedReason={providers.length === 1 && hasGoogle ? '至少保留一种登录方式' : undefined}
              />
            </ul>
          </div>
        </PSCard>

        {/* 退出登录 */}
        <PSCard>
          <div style={{ padding: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <h2 style={{ ...sectionTitle, marginBottom: 4 }}>退出登录</h2>
              <p style={{ fontSize: 12, color: 'var(--ps-text-secondary)', margin: 0 }}>
                退出当前会话,需要重新登录才能访问项目。
              </p>
            </div>
            <form action={logoutAction}>
              <button type="submit" style={dangerBtnOutline}>退出登录</button>
            </form>
          </div>
        </PSCard>
      </div>
    </PSPage>
  );
}

// ─── 子组件 ─────────────────────────────────────

function Avatar({ name, avatarUrl }: { name: string; avatarUrl: string | null }) {
  if (avatarUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={avatarUrl} alt={name} style={{ width: 64, height: 64, borderRadius: '50%', objectFit: 'cover' }} />;
  }
  const initial = name.charAt(0).toUpperCase();
  return (
    <div style={{
      width: 64, height: 64, borderRadius: '50%',
      background: 'linear-gradient(135deg, #38bdf8, #6366f1, #a855f7)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      color: '#fff', fontSize: 26, fontWeight: 700,
    }}>
      {initial}
    </div>
  );
}

function ProviderRow({
  label, linked, provider, lockedReason,
}: {
  label: string;
  linked: boolean;
  provider: 'email' | 'google';
  lockedReason?: string;
}) {
  return (
    <li style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '10px 12px',
      border: '1px solid var(--ps-border-soft)',
      borderRadius: 4,
      background: 'var(--ps-bg-app)',
    }}>
      <div>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ps-text-primary)' }}>{label}</div>
        <div style={{ fontSize: 11, color: linked ? 'var(--ps-success, #2BA245)' : 'var(--ps-text-muted)' }}>
          {linked ? '已绑定' : '未绑定'}
        </div>
      </div>
      {linked && (
        <form action={unlinkProviderAction}>
          <input type="hidden" name="provider" value={provider} />
          <button
            type="submit"
            disabled={!!lockedReason}
            style={lockedReason ? disabledBtn : dangerBtnOutline}
            title={lockedReason}
          >
            {lockedReason ? '不可解绑' : '解绑'}
          </button>
        </form>
      )}
    </li>
  );
}

// ─── 样式 ──────────────────────────────────────

const sectionTitle: React.CSSProperties = {
  fontSize: 13,
  fontWeight: 600,
  color: 'var(--ps-text-primary)',
  margin: 0,
  marginBottom: 12,
  textTransform: 'uppercase',
  letterSpacing: 1,
};

const inputStyle: React.CSSProperties = {
  flex: 1,
  padding: '8px 10px',
  borderRadius: 4,
  border: '1px solid var(--ps-border-soft)',
  background: 'var(--ps-bg-app)',
  color: 'var(--ps-text-primary)',
  fontSize: 13,
  fontFamily: 'var(--font-sans), system-ui',
};

const primaryBtn: React.CSSProperties = {
  padding: '8px 14px',
  borderRadius: 4,
  border: '1px solid var(--ps-accent)',
  background: 'var(--ps-accent)',
  color: '#fff',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  fontFamily: 'var(--font-sans), system-ui',
};

const dangerBtnOutline: React.CSSProperties = {
  padding: '6px 12px',
  borderRadius: 4,
  border: '1px solid var(--ps-danger, #E34850)',
  background: 'transparent',
  color: 'var(--ps-danger, #E34850)',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  fontFamily: 'var(--font-sans), system-ui',
};

const disabledBtn: React.CSSProperties = {
  ...dangerBtnOutline,
  opacity: 0.4,
  cursor: 'not-allowed',
  borderColor: 'var(--ps-border-soft)',
  color: 'var(--ps-text-muted)',
};
