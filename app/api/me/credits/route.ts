// /api/me/credits (M6.2)
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { getUserById } from '@/lib/auth-helpers';
import { db } from '@/lib/db-sqlite';
import { usageRecords, projects } from '@/lib/db-schema';
import { eq, gte, and, inArray } from 'drizzle-orm';

export async function GET() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const user = await getUserById(userId);
  if (!user) return NextResponse.json({ error: 'user not found' }, { status: 404 });

  // 本周累计:本用户名下所有 project 的 usage_records.credits_charged 求和(过去 7 天)
  const projRows = db.select({ id: projects.id }).from(projects).where(eq(projects.userId, userId)).all();
  const projIds = projRows.map(p => p.id);
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  let weekUsedCredits = 0;
  if (projIds.length > 0) {
    const records = db.select({ creditsCharged: usageRecords.creditsCharged, costUsd: usageRecords.costUsd })
      .from(usageRecords)
      .where(and(inArray(usageRecords.projectId, projIds), gte(usageRecords.createdAt, weekAgo)))
      .all();
    weekUsedCredits = records.reduce((sum, r) => sum + (r.creditsCharged ?? r.costUsd ?? 0), 0);
  }

  return NextResponse.json({
    balance: user.creditsBalance,
    plan: user.plan,
    weekUsedCredits,
  });
}
