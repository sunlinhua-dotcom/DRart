'use client';

import { MessageSquare, RefreshCw, Download, Loader2, Check, AlertCircle, Crosshair, MousePointer, Paintbrush } from 'lucide-react';
import { useAppStore } from '@/lib/store';

interface Props {
  onRegenerate: () => void;
}

/**
 * AgentPanel — 右侧 AI 助手面板
 * Smart Canvas 模式：显示画布编辑指引
 * View 模式：展示思考步骤 + 对话 + 生成图片缩略图
 */
export default function AgentPanel({ onRegenerate }: Props) {
  const { agentSteps, messages, generatedImages, generationStatus, canvasMode } = useAppStore();

  const isProcessing = generationStatus === 'thinking' || generationStatus === 'generating';
  const hasContent = agentSteps.length > 0 || messages.length > 0 || generatedImages.length > 0;
  const isSmartCanvas = canvasMode === 'smart';

  const handleDownload = (imageData: string, index: number) => {
    const link = document.createElement('a');
    link.href = imageData;
    link.download = `lovart-${index + 1}.png`;
    link.click();
  };

  return (
    <div style={{
      height: '100%',
      display: 'flex', flexDirection: 'column',
      background: 'var(--ps-bg-panel, #fff)',
      color: 'var(--ps-text-primary, #18181b)',
      overflow: 'hidden',
    }}>
      {/* 标题栏 */}
      <div style={{
        padding: '10px 12px',
        borderBottom: '1px solid var(--ps-border-divider, #f4f4f5)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{
            width: 22, height: 22, borderRadius: 4,
            background: 'var(--ps-bg-panel-alt, #f4f4f5)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            {isSmartCanvas ? (
              <Paintbrush size={12} color="var(--ps-accent, #3b82f6)" />
            ) : isProcessing ? (
              <Loader2 size={12} color="var(--ps-accent, #3b82f6)" className="anim-spin" />
            ) : (
              <MessageSquare size={12} color="var(--ps-text-muted, #a1a1aa)" />
            )}
          </div>
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ps-text-primary, #18181b)' }}>
            {isSmartCanvas ? '画布助手' : 'AI 助手'}
          </span>
          {isProcessing && (
            <span style={{
              fontSize: 9, fontWeight: 700,
              padding: '2px 7px', borderRadius: 3,
              background: 'var(--ps-accent-soft, #f0fdfa)',
              color: 'var(--ps-accent, #0891b2)',
            }}>
              生成中
            </span>
          )}
        </div>
      </div>

      {/* 内容区 */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: 16,
        display: 'flex', flexDirection: 'column', gap: 12,
      }}>
        {isSmartCanvas ? (
          /* ========= Smart Canvas 模式 ========= */
          <div style={{
            display: 'flex', flexDirection: 'column', gap: 16,
            padding: '8px 0',
          }}>
            {/* 快捷操作指南 */}
            <div style={{
              padding: 14, borderRadius: 12,
              background: 'var(--ps-accent-soft)', border: '1px solid var(--ps-border-soft)',
            }}>
              <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--ps-accent)', marginBottom: 10, letterSpacing: 0.3 }}>
                🎨 画布编辑模式
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {[
                  { icon: <MousePointer size={12} />, label: '拖拽平移', desc: '按住空格拖动画布' },
                  { icon: <Crosshair size={12} />, label: 'Mark 标记', desc: '按 M 键切换，点击图片标记元素' },
                  { icon: <Paintbrush size={12} />, label: '局部编辑', desc: '为标记添加指令，提交 AI 执行' },
                ].map((item, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                    <div style={{
                      width: 22, height: 22, borderRadius: 6,
                      background: 'var(--ps-bg-panel-alt)', flexShrink: 0,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      color: 'var(--ps-accent)',
                    }}>
                      {item.icon}
                    </div>
                    <div>
                      <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--ps-text-primary)' }}>{item.label}</p>
                      <p style={{ fontSize: 10, color: 'var(--ps-text-muted)', marginTop: 1 }}>{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 快捷键汇总 */}
            <div style={{
              padding: 12, borderRadius: 10,
              background: 'var(--ps-bg-panel-alt)', border: '1px solid var(--ps-border-soft)',
            }}>
              <p style={{ fontSize: 10, fontWeight: 700, color: 'var(--ps-text-muted)', marginBottom: 8, letterSpacing: 0.5 }}>
                ⌨️ 快捷键
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {[
                  ['M', '切换 Mark 模式'],
                  ['Space + 拖拽', '平移画布'],
                  ['Esc', '退出 Mark / 编辑面板'],
                  ['滚轮', '缩放画布'],
                ].map(([key, desc], i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 }}>
                    <kbd style={{
                      padding: '1px 6px', borderRadius: 4,
                      background: 'var(--ps-bg-panel)', border: '1px solid var(--ps-border-soft)',
                      fontSize: 10, fontWeight: 600, color: 'var(--ps-text-primary)',
                      fontFamily: 'monospace',
                    }}>
                      {key}
                    </kbd>
                    <span style={{ color: 'var(--ps-text-muted)' }}>{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : !hasContent ? (
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            height: '100%', textAlign: 'center', padding: '32px 0',
          }}>
            <div style={{
              width: 48, height: 48, borderRadius: 14,
              background: 'var(--ps-bg-panel-alt)', border: '1px solid var(--ps-border-soft)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              marginBottom: 12,
            }}>
              <MessageSquare size={20} color="var(--ps-text-disabled)" />
            </div>
            <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--ps-text-primary)' }}>开始对话</p>
            <p style={{ fontSize: 12, color: 'var(--ps-text-muted)', marginTop: 4, maxWidth: 180, lineHeight: 1.5 }}>
              在下方输入你的设计需求，AI 会一步步帮你完成创作
            </p>
          </div>
        ) : (
          <>
            {/* Agent 思考步骤 */}
            {agentSteps.length > 0 && (
              <div style={{
                padding: 12, borderRadius: 12,
                background: 'var(--ps-bg-panel-alt)', border: '1px solid var(--ps-border-soft)',
              }}>
                <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: '#0891b2', marginBottom: 8, letterSpacing: 1 }}>
                  思考过程
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {agentSteps.map((s, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                      {s.status === 'done' ? (
                        <div style={{ width: 18, height: 18, borderRadius: '50%', background: 'rgba(51,171,132,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <Check size={10} color="var(--ps-success)" />
                        </div>
                      ) : s.status === 'loading' ? (
                        <div style={{ width: 18, height: 18, borderRadius: '50%', background: 'var(--ps-accent-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <Loader2 size={10} color="var(--ps-accent)" className="anim-spin" />
                        </div>
                      ) : s.status === 'error' ? (
                        <div style={{ width: 18, height: 18, borderRadius: '50%', background: 'rgba(227,72,80,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <AlertCircle size={10} color="var(--ps-danger)" />
                        </div>
                      ) : (
                        <div style={{ width: 18, height: 18, borderRadius: '50%', background: 'var(--ps-bg-panel-alt)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <div style={{ width: 5, height: 5, borderRadius: '50%', background: 'var(--ps-text-muted)' }} />
                        </div>
                      )}
                      <span style={{ color: s.status === 'pending' ? '#a1a1aa' : '#3f3f46', fontWeight: s.status === 'loading' ? 500 : 400 }}>
                        {s.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 对话消息 — 只显示最近一轮（最后一条 user + 后续 assistant） */}
            {(() => {
              const lastUserIdx = messages.map(m => m.role).lastIndexOf('user');
              const recentMsgs = lastUserIdx >= 0 ? messages.slice(lastUserIdx) : messages.slice(-2);
              const olderCount = lastUserIdx > 0 ? lastUserIdx : 0;
              return (
                <>
                  {olderCount > 0 && (
                    <div style={{
                      fontSize: 10, color: 'var(--ps-text-muted)', textAlign: 'center',
                      padding: '4px 0', fontStyle: 'italic',
                    }}>
                      ↑ 还有 {olderCount} 条历史消息
                    </div>
                  )}
                  {recentMsgs.map((msg, i) => {
                    const displayContent = msg.role === 'user' && msg.content.length > 50
                      ? msg.content.slice(0, 50) + '...'
                      : msg.content;
                    return (
                      <div
                        key={`recent-${i}`}
                        style={{
                          fontSize: 12,
                          lineHeight: 1.6,
                          padding: '8px 12px',
                          borderRadius: 12,
                          wordBreak: 'break-word',
                          overflowWrap: 'break-word',
                          ...(msg.role === 'user' ? {
                            marginLeft: 16,
                            background: 'var(--ps-accent-soft)',
                            color: 'var(--ps-text-primary)',
                            border: '1px solid var(--ps-border-soft)',
                            borderTopRightRadius: 4,
                          } : {
                            marginRight: 16,
                            background: '#f9fafb',
                            color: 'var(--ps-text-secondary)',
                            border: '1px solid #f4f4f5',
                            borderTopLeftRadius: 4,
                          }),
                        }}
                      >
                        {displayContent}
                      </div>
                    );
                  })}
                </>
              );
            })()}

            {/* 图片缩略图 */}
            {generatedImages.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {generatedImages.map((img, i) => (
                  <div key={img.id || i} style={{ position: 'relative', borderRadius: 10, overflow: 'hidden' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img.imageData} alt={img.prompt} style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', display: 'block' }} />
                    <div
                      style={{
                        position: 'absolute', inset: 0,
                        background: 'linear-gradient(to top, rgba(0,0,0,0.5), transparent)',
                        opacity: 0, display: 'flex', alignItems: 'flex-end', justifyContent: 'flex-end',
                        padding: 6, transition: 'opacity 0.2s',
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.opacity = '1'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.opacity = '0'; }}
                    >
                      <button
                        onClick={() => handleDownload(img.imageData, i)}
                        style={{
                          width: 26, height: 26, borderRadius: 6,
                          background: '#fff', border: 'none', cursor: 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                        }}
                      >
                        <Download size={12} color="#18181b" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* 底部操作栏 */}
      {!isSmartCanvas && hasContent && (
        <div style={{
          padding: '10px 16px',
          borderTop: '1px solid #f4f4f5',
          flexShrink: 0,
        }}>
          <button
            onClick={onRegenerate}
            disabled={isProcessing}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '7px 14px', borderRadius: 999,
              border: '1px solid #e4e4e7',
              background: '#fff',
              color: isProcessing ? '#d4d4d8' : '#52525b',
              fontSize: 12, fontWeight: 600,
              cursor: isProcessing ? 'not-allowed' : 'pointer',
              transition: 'all 0.15s',
            }}
          >
            <RefreshCw size={12} className={isProcessing ? 'anim-spin' : ''} />
            重新生成
          </button>
        </div>
      )}
    </div>
  );
}
