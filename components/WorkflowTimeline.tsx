'use client';

import { useWorkflowStore } from '@/lib/workflow-store';
import { useAppStore } from '@/lib/store';
import { ChevronDown, ChevronRight, GitBranch, Clock, Trash2 } from 'lucide-react';
import { useState, useCallback } from 'react';

/**
 * WorkflowTimeline — 左侧面板底部的线性工作流时间线
 * 
 * 自动追踪每次提交：首次生成 → 二次修改 → 三次修改...
 * 点击任意快照可回溯到该版本
 */
export default function WorkflowTimeline() {
  const { nodes, edges, clearWorkflow } = useWorkflowStore();
  const { setCanvasImage } = useAppStore();
  const [collapsed, setCollapsed] = useState(false);
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);

  // 按时间排序节点（创建顺序就是线性链路）
  const sortedNodes = [...nodes].sort((a, b) => a.data.timestamp - b.data.timestamp);

  // 点击某个快照回溯
  const handleRestore = useCallback((imageData: string) => {
    setCanvasImage(imageData);
  }, [setCanvasImage]);

  if (sortedNodes.length === 0) {
    return (
      <div style={{
        borderTop: '1px solid #f0f0f2',
        padding: '8px 12px',
        flexShrink: 0,
      }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 6,
          fontSize: 11, fontWeight: 600, color: '#a1a1aa',
          textTransform: 'uppercase', letterSpacing: '0.5px',
        }}>
          <GitBranch size={13} />
          版本历史 (0)
        </div>
        <p style={{
          fontSize: 10, color: '#d4d4d8', marginTop: 6,
          lineHeight: 1.4, textAlign: 'center',
        }}>
          每次提交将自动记录版本
        </p>
      </div>
    );
  }

  return (
    <div style={{
      borderTop: '1px solid #e4e4e7',
      flexShrink: 0,
      background: '#fafafa',
    }}>
      {/* 时间线 Header */}
      <div
        onClick={() => setCollapsed(!collapsed)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setCollapsed(!collapsed); }}
        style={{
          display: 'flex', alignItems: 'center', gap: 6,
          width: '100%', padding: '8px 12px',
          background: 'none', border: 'none', cursor: 'pointer',
          color: '#18181b', fontSize: 11, fontWeight: 700,
          textTransform: 'uppercase', letterSpacing: '0.5px',
        }}
      >
        {collapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
        <GitBranch size={13} style={{ color: '#6366f1' }} />
        版本历史 ({sortedNodes.length})
        {/* 清空按钮 */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            clearWorkflow();
          }}
          style={{
            marginLeft: 'auto', background: 'none', border: 'none',
            cursor: 'pointer', padding: 2, color: '#d4d4d8',
          }}
          title="清除历史"
        >
          <Trash2 size={11} />
        </button>
      </div>

      {/* 时间线列表 */}
      {!collapsed && (
        <div style={{
          maxHeight: 240, overflowY: 'auto',
          paddingBottom: 8,
        }}>
          {sortedNodes.map((node, i) => {
            const isFirst = i === 0;
            const isLast = i === sortedNodes.length - 1;
            const isHovered = hoveredNode === node.id;
            const time = new Date(node.data.timestamp).toLocaleTimeString([], {
              hour: '2-digit', minute: '2-digit',
            });

            // 获取连线上的操作描述
            const inEdge = edges.find(e => e.target === node.id);
            const operation = inEdge?.data?.operation || (isFirst ? '首次提交' : '修改');

            return (
              <div
                key={node.id}
                onMouseEnter={() => setHoveredNode(node.id)}
                onMouseLeave={() => setHoveredNode(null)}
                onClick={() => handleRestore(node.data.imageData)}
                style={{
                  display: 'flex', alignItems: 'flex-start', gap: 8,
                  padding: '4px 12px 4px 16px',
                  cursor: 'pointer',
                  background: isHovered ? 'rgba(99,102,241,0.05)' : 'transparent',
                  transition: 'background 0.15s',
                }}
              >
                {/* 时间线竖线 + 圆点 */}
                <div style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center',
                  paddingTop: 2, flexShrink: 0,
                  width: 16,
                }}>
                  {/* 上方连线 */}
                  {!isFirst && (
                    <div style={{
                      width: 2, height: 8,
                      background: 'linear-gradient(to bottom, #ddd6fe, #6366f1)',
                    }} />
                  )}
                  {/* 圆点 */}
                  <div style={{
                    width: isLast ? 10 : 8,
                    height: isLast ? 10 : 8,
                    borderRadius: '50%',
                    background: isLast ? '#6366f1' : isFirst ? '#10b981' : '#a78bfa',
                    border: isLast ? '2px solid #c7d2fe' : '2px solid #ede9fe',
                    boxShadow: isLast ? '0 0 6px rgba(99,102,241,0.4)' : 'none',
                    flexShrink: 0,
                    transition: 'all 0.2s',
                  }} />
                  {/* 下方连线 */}
                  {!isLast && (
                    <div style={{
                      width: 2, flex: 1, minHeight: 20,
                      background: 'linear-gradient(to bottom, #6366f1, #ddd6fe)',
                    }} />
                  )}
                </div>

                {/* 缩略图 */}
                <div style={{
                  width: 36, height: 36, borderRadius: 6,
                  overflow: 'hidden', flexShrink: 0,
                  border: isLast ? '2px solid #6366f1' : '1px solid #e4e4e7',
                  boxShadow: isHovered ? '0 2px 8px rgba(0,0,0,0.1)' : 'none',
                  transition: 'all 0.15s',
                }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={node.data.imageData}
                    alt={node.data.label}
                    style={{
                      width: '100%', height: '100%',
                      objectFit: 'cover',
                    }}
                  />
                </div>

                {/* 文字信息 */}
                <div style={{ flex: 1, minWidth: 0, paddingTop: 1 }}>
                  <div style={{
                    fontSize: 11, fontWeight: 600,
                    color: isLast ? '#4f46e5' : '#3f3f46',
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    display: 'flex', alignItems: 'center', gap: 4,
                  }}>
                    {isFirst ? '🟢' : isLast ? '🔵' : '⚪'}
                    {node.data.label}
                  </div>
                  <div style={{
                    fontSize: 9, color: '#a1a1aa', marginTop: 2,
                    display: 'flex', alignItems: 'center', gap: 3,
                  }}>
                    <Clock size={8} />
                    {time}
                    {!isFirst && (
                      <span style={{
                        padding: '0 4px', borderRadius: 3,
                        background: '#f5f3ff', color: '#7c3aed',
                        fontSize: 8, fontWeight: 600,
                      }}>
                        {operation}
                      </span>
                    )}
                  </div>
                </div>

                {/* 当前版本标记 */}
                {isLast && (
                  <div style={{
                    fontSize: 8, fontWeight: 800,
                    color: '#6366f1', padding: '1px 5px',
                    borderRadius: 4, background: '#ede9fe',
                    alignSelf: 'center', flexShrink: 0,
                  }}>
                    当前
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}