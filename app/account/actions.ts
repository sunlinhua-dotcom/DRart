'use server';

// ============================================
// 账号中心 server actions (M1.6)
// 失败 → redirect 带 ?error=<code>;成功 → revalidatePath('/account')
// ============================================

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { auth, signOut } from '@/auth';
import {
  getUserById,
  updateUserProfile,
  changePassword as doChangePassword,
  unlinkProvider as doUnlinkProvider,
  getProviders,
} from '@/lib/auth-helpers';

async function requireUserId(): Promise<string> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect('/login');
  return userId;
}

function fail(code: string): never {
  redirect(`/account?error=${encodeURIComponent(code)}`);
}

function success(toast?: string): never {
  redirect(toast ? `/account?ok=${encodeURIComponent(toast)}` : '/account?ok=1');
}

export async function updateNameAction(formData: FormData): Promise<void> {
  const userId = await requireUserId();
  const name = String(formData.get('name') || '').trim();
  if (!name) fail('name_empty');
  await updateUserProfile(userId, { name });
  revalidatePath('/account');
  success('name_updated');
}

export async function changePasswordAction(formData: FormData): Promise<void> {
  const userId = await requireUserId();
  const oldPw = String(formData.get('oldPassword') || '');
  const newPw = String(formData.get('newPassword') || '');
  const result = await doChangePassword(userId, oldPw, newPw);
  if (result.ok === false) fail(`pw_${result.reason}`);
  revalidatePath('/account');
  success('pw_updated');
}

export async function unlinkProviderAction(formData: FormData): Promise<void> {
  const userId = await requireUserId();
  const provider = String(formData.get('provider') || '') as 'email' | 'google';
  if (provider !== 'email' && provider !== 'google') fail('unknown_provider');
  const u = await getUserById(userId);
  if (!u) fail('user_not_found');
  const providers = getProviders(u);
  if (providers.length <= 1) fail('keep_at_least_one');
  const result = await doUnlinkProvider(userId, provider);
  if (result.ok === false) fail(`unlink_${result.reason}`);
  revalidatePath('/account');
  success('unlinked');
}

export async function logoutAction(): Promise<void> {
  await signOut({ redirectTo: '/login' });
}
