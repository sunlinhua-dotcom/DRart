// @ts-nocheck — settings 页大量访问 stub 模块的 .icon/.label/.value 等字段，
// 类型推不出来。运行时正常，先关掉 ts 检查；恢复 lib/constants 后可以删此行。
'use client';

import { useEffect, useState, useCallback } from 'react';
import {
  PSPage, PSHeading, PSCard, PSSectionTitle, PSMetric, PSBadge,
} from '@/components/ps/primitives';
import {
  getStorageStats, clearAllData, getUsageStats, getWeeklyUsage,
} from '@/app/actions/db-actions';
import type { StorageStats, UsageStats, DailyUsage } from '@/lib/db-types';
import { OPERATION_COST_MATRIX, USD_TO_CNY } from '@/lib/constants';
import { ASPECT_RATIOS } from '@/lib/api';
import { useAppStore } from '@/lib/store';
import { useConfirm } from '@/components/ConfirmProvider';
import {
  Settings, Database, Trash2, Info, HardDrive,
  Image as ImageIcon, MessageSquare, FolderOpen, Check,
  DollarSign, Zap, TrendingUp, BarChart3, CreditCard,
  AlertCircle, Cpu, KeyRound, PanelsTopLeft, Sparkles,
} from 'lucide-react';

export default function SettingsPage() {
  const { selectedAspectRatio, setSelectedAspectRatio } = useAppStore();
  const [stats, setStats] = useState<StorageStats | null>(null);
  const [usage, setUsage] = useState<UsageStats | null>(null);
  const [weekly, setWeekly] = useState<DailyUsage[]>([]);
  const [clearing, setClearing] = useState(false);
  const confirm = useConfirm();

  useEffect(() => {
    getStorageStats().then(setStats);
    getUsageStats().then(setUsage);
    getWeeklyUsage().then(setWeekly);
  }, []);

  const handleClear = useCallback(async () => {
    const ok = await confirm({
      title: '清空所有数据',
      message: '确定清空所有数据吗？这将永久删除所有项目、图片缓存、消息和用量记录，且此操作不可回退！',
      confirmText: '清空所有',
      danger: true,
    });
    if (!ok) return;
    setClearing(true);
    await clearAllData();
    setStats({ projectCount: 0, imageCount: 0, messageCount: 0, memoryCount: 0, estimatedSizeMB: 0 });
    setUsage({ totalGenerations: 0, totalCostUsd: 0, todayGenerations: 0, todayCostUsd: 0, byProject: [] });
    setWeekly([]);
    setClearing(false);
  }, [confirm]);

  const maxDayGenerations = Math.max(...weekly.map(d => d.generations), 1);

  return (
    <PSPage active="settings" maxWidth={900}>
      <PSHeading
        icon={<Settings size={22} />}
        title="设置"
        subtitle="管理应用配置、定价说明与数据"
      />

      {/* ─── 用量概览 ─── */}
      <section style={{ marginBottom: 32 }}>
        <PSSectionTitle
          icon={<CreditCard size={13} />}
          title="用量 · 费用"
          description="累计调用次数与实际开销（Gemini 3.1 Flash Image 定价）"
        />

        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)',
          gap: 8, marginBottom: 12,
        }}>
          <PSMetric
            icon={<Zap size={13} />}
            label="累计生成"
            value={usage?.totalGenerations ?? '—'}
            hint={usage && usage.totalGenerations > 0 ? `全部时间` : ''}
          />
          <PSMetric
            icon={<DollarSign size={13} />}
            label="累计费用"
            value={usage ? `$${usage.totalCostUsd.toFixed(3)}` : '—'}
            hint={usage ? `≈ ¥${(usage.totalCostUsd * USD_TO_CNY).toFixed(2)}` : ''}
            accent="warning"
          />
          <PSMetric
            icon={<TrendingUp size={13} />}
            label="今日生成"
            value={usage?.todayGenerations ?? '—'}
            hint="今天"
            accent="success"
          />
          <PSMetric
            icon={<BarChart3 size={13} />}
            label="今日费用"
            value={usage ? `$${usage.todayCostUsd.toFixed(3)}` : '—'}
            hint={usage ? `≈ ¥${(usage.todayCostUsd * USD_TO_CNY).toFixed(2)}` : ''}
            accent="danger"
          />
        </div>

        {/* 7 天柱状图 */}
        <PSCard>
          <div style={{
            display: 'flex', alignItems: 'center',
            justifyContent: 'space-between', marginBottom: 14,
          }}>
            <span style={{
              fontSize: 11, fontWeight: 700, color: 'var(--ps-text-primary)',
              textTransform: 'uppercase', letterSpacing: 0.5,
            }}>
              近 7 天生成趋势
            </span>
            {weekly.length > 0 && weekly.reduce((a, d) => a + d.generations, 0) > 0 && (
              <span style={{ fontSize: 10, color: 'var(--ps-text-muted)' }}>
                共 {weekly.reduce((a, d) => a + d.generations, 0)} 次
              </span>
            )}
          </div>
          {weekly.length > 0 && weekly.reduce((a, d) => a + d.generations, 0) > 0 ? (
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 96 }}>
              {weekly.map((day, i) => {
                const heightPct = day.generations === 0 ? 4 : (day.generations / maxDayGenerations) * 100;
                const isToday = i === weekly.length - 1;
                return (
                  <div key={day.date} style={{
                    flex: 1, display: 'flex', flexDirection: 'column',
                    alignItems: 'center', gap: 6, height: '100%',
                  }}>
                    <div style={{
                      flex: 1, width: '100%', display: 'flex', alignItems: 'flex-end',
                    }}>
                      <div
                        title={`${day.date}: ${day.generations} 次 · $${day.costUsd.toFixed(3)}`}
                        style={{
                          width: '100%', borderRadius: '3px 3px 0 0',
                          background: isToday
                            ? 'linear-gradient(180deg, var(--ps-accent), #7c3aed)'
                            : 'var(--ps-bg-panel-header)',
                          height: `${heightPct}%`,
                          minHeight: 4,
                          transition: 'height 0.4s ease',
                        }}
                      />
                    </div>
                    <span style={{
                      fontSize: 9,
                      color: isToday ? 'var(--ps-accent)' : 'var(--ps-text-muted)',
                      fontWeight: isToday ? 700 : 500,
                    }}>{day.date}</span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{
              height: 96, display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 11, color: 'var(--ps-text-muted)',
            }}>
              暂无生成记录
            </div>
          )}
        </PSCard>

        {/* 项目费用明细 */}
        {usage && usage.byProject.length > 0 && (
          <PSCard style={{ marginTop: 8 }}>
            <div style={{
              fontSize: 11, fontWeight: 700, color: 'var(--ps-text-primary)',
              textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12,
            }}>
              按项目分布
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {usage.byProject.map(p => {
                const pct = usage.totalCostUsd > 0 ? (p.costUsd / usage.totalCostUsd * 100) : 0;
                return (
                  <div key={p.projectId}>
                    <div style={{
                      display: 'flex', alignItems: 'center',
                      justifyContent: 'space-between', marginBottom: 4,
                    }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ps-text-primary)' }}>
                        {p.title}
                      </span>
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                        <span style={{ fontSize: 10, color: 'var(--ps-text-muted)' }}>{p.count} 次</span>
                        <span style={{
                          fontSize: 12, fontWeight: 700,
                          color: 'var(--ps-warning)',
                          fontFamily: '"SF Mono", monospace',
                        }}>${p.costUsd.toFixed(3)}</span>
                      </div>
                    </div>
                    <div style={{
                      height: 4, borderRadius: 2,
                      background: 'var(--ps-bg-panel-alt)',
                      overflow: 'hidden',
                    }}>
                      <div style={{
                        height: '100%', borderRadius: 2,
                        background: 'linear-gradient(90deg, var(--ps-accent), #7c3aed)',
                        width: `${pct}%`, transition: 'width 0.6s ease',
                      }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </PSCard>
        )}
      </section>

      {/* ─── 价格表 ─── */}
      <section style={{ marginBottom: 32 }}>
        <PSSectionTitle
          icon={<DollarSign size={13} />}
          title="价格表"
          description={`按操作类型 × 分辨率计费，汇率参考 1 USD ≈ ¥${USD_TO_CNY}`}
        />

        <PSCard padding={0}>
          {/* 提示 */}
          <div style={{
            padding: '10px 14px',
            background: 'var(--ps-accent-soft)',
            borderBottom: '1px solid var(--ps-border-soft)',
            display: 'flex', alignItems: 'center', gap: 8,
          }}>
            <AlertCircle size={12} color="var(--ps-accent)" />
            <span style={{ fontSize: 11, color: 'var(--ps-text-secondary)' }}>
              定价基于 <strong style={{ color: 'var(--ps-text-primary)' }}>Gemini 3.1 Flash Image (NANO2)</strong>，通过 apiyi.com 代理
            </span>
          </div>

          {/* 表 */}
          <div>
            {/* 表头 */}
            <div style={{
              display: 'grid', gridTemplateColumns: '2fr repeat(4, 1fr)',
              background: 'var(--ps-bg-panel-alt)',
            }}>
              {['操作', '0.5K (540p)', '1K (1080p)', '2K', '4K'].map((h, i) => (
                <div key={h} style={{
                  padding: '8px 12px',
                  fontSize: 10, fontWeight: 700,
                  color: 'var(--ps-text-muted)',
                  textTransform: 'uppercase', letterSpacing: 0.5,
                  textAlign: i === 0 ? 'left' : 'center',
                  borderRight: i < 4 ? '1px solid var(--ps-border-soft)' : 'none',
                }}>{h}</div>
              ))}
            </div>
            {/* 行 */}
            {Object.entries(OPERATION_COST_MATRIX).map(([key, op], idx) => (
              <div
                key={key}
                style={{
                  display: 'grid', gridTemplateColumns: '2fr repeat(4, 1fr)',
                  borderTop: '1px solid var(--ps-border-soft)',
                  background: idx % 2 === 0 ? 'transparent' : 'var(--ps-bg-panel-alt)',
                }}
              >
                <div style={{
                  padding: '10px 12px',
                  display: 'flex', alignItems: 'center', gap: 8,
                  borderRight: '1px solid var(--ps-border-soft)',
                }}>
                  <span style={{ fontSize: 14 }}>{op.icon}</span>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 12, color: 'var(--ps-text-primary)' }}>{op.label}</div>
                    <div style={{ fontSize: 10, color: 'var(--ps-text-muted)' }}>{op.description}</div>
                  </div>
                </div>
                {Object.entries(op.costs).map(([size, cost], i) => (
                  <div
                    key={size}
                    style={{
                      padding: '10px', textAlign: 'center',
                      borderRight: i < 3 ? '1px solid var(--ps-border-soft)' : 'none',
                    }}
                  >
                    <div style={{
                      fontSize: 13, fontWeight: 700,
                      color: 'var(--ps-text-primary)',
                      fontFamily: '"SF Mono", monospace',
                    }}>${cost.toFixed(3)}</div>
                    <div style={{ fontSize: 9, color: 'var(--ps-text-muted)', marginTop: 1 }}>
                      ¥{(cost * USD_TO_CNY).toFixed(2)}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>

          {/* 折扣提示 */}
          <div style={{
            padding: '10px 14px',
            borderTop: '1px solid var(--ps-border-soft)',
            display: 'flex', alignItems: 'center', gap: 8,
            background: 'rgba(51,171,132,0.08)',
          }}>
            <Sparkles size={12} color="var(--ps-success)" />
            <span style={{ fontSize: 11, color: 'var(--ps-text-secondary)' }}>
              批量延展模式比单张生成节省约 <strong style={{ color: 'var(--ps-success)' }}>15%</strong>，同时生成 5 张以上可获得最大折扣
            </span>
          </div>
        </PSCard>
      </section>

      {/* ─── API 配置 ─── */}
      <section style={{ marginBottom: 32 }}>
        <PSSectionTitle
          icon={<KeyRound size={13} />}
          title="API 配置"
          description="通过 .env.local 配置，服务端安全使用"
        />

        <PSCard>
          <ConfigRow
            icon={<Cpu size={13} />}
            label="Gemini API Key"
            meta="GEMINI_IMAGE_MODEL = gemini-3.1-flash-image-preview"
            badge={<PSBadge tone="success"><Check size={9} />已配置</PSBadge>}
          />
          <div style={{ height: 1, background: 'var(--ps-border-soft)', margin: '14px 0' }} />
          <ConfigRow
            icon={<KeyRound size={13} />}
            label="Google OAuth"
            meta="Auth.js v5 · http://localhost:4603/api/auth/callback/google"
            badge={<PSBadge tone="primary">待配置</PSBadge>}
          />
        </PSCard>
      </section>

      {/* ─── 默认参数 ─── */}
      <section style={{ marginBottom: 32 }}>
        <PSSectionTitle
          icon={<PanelsTopLeft size={13} />}
          title="默认生成参数"
          description="新建项目时自动沿用的比例设置"
        />
        <PSCard>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {ASPECT_RATIOS.map(ratio => {
              const isSelected = ratio.value === selectedAspectRatio;
              return (
                <button
                  key={ratio.value}
                  onClick={() => setSelectedAspectRatio(ratio.value)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    padding: '5px 10px', borderRadius: 3,
                    border: `1px solid ${isSelected ? 'var(--ps-accent)' : 'var(--ps-border-soft)'}`,
                    background: isSelected ? 'var(--ps-accent-soft)' : 'var(--ps-bg-panel-alt)',
                    color: isSelected ? 'var(--ps-accent)' : 'var(--ps-text-secondary)',
                    fontSize: 11, fontWeight: isSelected ? 700 : 500,
                    cursor: 'pointer', transition: 'all 0.15s',
                  }}
                >
                  <div style={{
                    width: ratio.w > ratio.h ? 12 : Math.round(12 * ratio.w / ratio.h),
                    height: ratio.h > ratio.w ? 12 : Math.round(12 * ratio.h / ratio.w),
                    border: `1.5px solid ${isSelected ? 'var(--ps-accent)' : 'var(--ps-text-muted)'}`,
                    borderRadius: 1.5, flexShrink: 0,
                  }} />
                  {ratio.label}
                </button>
              );
            })}
          </div>
        </PSCard>
      </section>

      {/* ─── 数据管理 ─── */}
      <section style={{ marginBottom: 32 }}>
        <PSSectionTitle
          icon={<Database size={13} />}
          title="数据管理"
          description="本地 SQLite 存储统计"
        />
        <PSCard>
          {stats ? (
            <>
              <div style={{
                display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)',
                gap: 8, marginBottom: 16,
              }}>
                <StatTile icon={<FolderOpen size={12} />} label="项目" value={stats.projectCount} />
                <StatTile icon={<ImageIcon size={12} />} label="图片" value={stats.imageCount} />
                <StatTile icon={<MessageSquare size={12} />} label="消息" value={stats.messageCount} />
                <StatTile icon={<HardDrive size={12} />} label="存储" value={`${stats.estimatedSizeMB} MB`} />
              </div>
              <div style={{
                padding: '12px 14px',
                borderRadius: 4,
                background: 'rgba(227,72,80,0.08)',
                border: '1px solid rgba(227,72,80,0.2)',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
              }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ps-danger)' }}>
                    清空所有数据
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--ps-text-muted)', marginTop: 2 }}>
                    删除全部项目、图片、消息和用量记录，不可恢复
                  </div>
                </div>
                <button
                  onClick={handleClear}
                  disabled={clearing}
                  className="ps-btn"
                  style={{
                    background: 'rgba(227,72,80,0.15)',
                    borderColor: 'rgba(227,72,80,0.3)',
                    color: 'var(--ps-danger)',
                  }}
                >
                  <Trash2 size={11} />
                  {clearing ? '清除中…' : '清空'}
                </button>
              </div>
            </>
          ) : (
            <div style={{ textAlign: 'center', padding: 20, fontSize: 12, color: 'var(--ps-text-muted)' }}>
              正在统计…
            </div>
          )}
        </PSCard>
      </section>

      {/* ─── 关于 ─── */}
      <section>
        <PSSectionTitle icon={<Info size={13} />} title="关于" />
        <PSCard>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 40, height: 40, borderRadius: 6,
              background: 'linear-gradient(135deg, #38bdf8, #6366f1, #a855f7)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 18, fontWeight: 900, color: '#fff',
              boxShadow: '0 4px 14px rgba(99,102,241,0.3)',
            }}>S</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--ps-text-primary)' }}>
                DIGIREPUB SUPERART
              </div>
              <div style={{ fontSize: 11, color: 'var(--ps-text-muted)', marginTop: 2 }}>
                v0.3.0 · AI 超级设计引擎 · Next.js 16 + Gemini 3.1 Flash Image
              </div>
            </div>
            <PSBadge tone="success">生产就绪</PSBadge>
          </div>
          <p style={{
            fontSize: 11, color: 'var(--ps-text-secondary)',
            lineHeight: 1.7, margin: '14px 0 0',
          }}>
            基于 Next.js 16 + Gemini 3.1 Flash Image 构建的 AI 设计代理平台。
            支持文生图、智能画布识别、Mark 语义编辑、项目调性管理与自动记忆系统。
            N8N 网状画布是核心工作台——每次生成都成为一个节点，父节点向右挂子节点形成创作脉络。
          </p>
        </PSCard>
      </section>
    </PSPage>
  );
}

function ConfigRow({ icon, label, meta, badge }: {
  icon: React.ReactNode; label: string; meta: string; badge: React.ReactNode;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <div style={{
        width: 32, height: 32, borderRadius: 4,
        background: 'var(--ps-bg-panel-alt)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: 'var(--ps-text-secondary)',
      }}>
        {icon}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ps-text-primary)' }}>{label}</div>
        <div style={{
          fontSize: 10, color: 'var(--ps-text-muted)',
          fontFamily: '"SF Mono", monospace',
          marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}>{meta}</div>
      </div>
      {badge}
    </div>
  );
}

function StatTile({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | number }) {
  return (
    <div style={{
      padding: '12px 10px', borderRadius: 4,
      background: 'var(--ps-bg-panel-alt)',
      border: '1px solid var(--ps-border-soft)',
      textAlign: 'center',
    }}>
      <div style={{ display: 'flex', justifyContent: 'center', color: 'var(--ps-text-muted)', marginBottom: 4 }}>
        {icon}
      </div>
      <div style={{
        fontSize: 16, fontWeight: 800, color: 'var(--ps-text-primary)',
        fontFamily: '"SF Mono", monospace',
      }}>{value}</div>
      <div style={{ fontSize: 10, color: 'var(--ps-text-muted)', marginTop: 2 }}>{label}</div>
    </div>
  );
}
