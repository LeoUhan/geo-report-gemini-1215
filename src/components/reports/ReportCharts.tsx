import React, { useState } from 'react';
import type {
  CompetitorMetricItem,
  HistoricalTrendPoint,
  PersonaMetricItem,
  PlatformMetricItem,
  RawAnswerEvidence,
  ReportTier,
  SentimentKeywordStat,
  SourceDomainMetricItem,
} from '../../types/geo';

/* ============================================================================
 * 1. 六维核心指标雷达图 (Brand Performance Radar)
 * ========================================================================== */
interface RadarAxis {
  label: string;
  value: number; // 0 - 100
  display: string;
}

export const BrandRadarChart: React.FC<{ axes: RadarAxis[] }> = ({ axes }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const cx = 190;
  const cy = 132;
  const radius = 88;
  const levels = [25, 50, 75, 100];

  const getPoint = (idx: number, pct: number) => {
    const angle = (Math.PI * 2 * idx) / axes.length - Math.PI / 2;
    const r = (Math.max(0, Math.min(100, pct)) / 100) * radius;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const dataPoints = axes.map((a, i) => getPoint(i, a.value));
  const polygonStr = dataPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 380 264" className="w-full max-w-[400px] h-auto" role="img" aria-label="核心指标六维雷达图">
        {levels.map((lvl) => {
          const pts = axes
            .map((_, i) => {
              const p = getPoint(i, lvl);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={lvl}
              points={pts}
              fill={lvl === 100 ? '#F8FAFF' : 'none'}
              stroke="#D8E2F0"
              strokeWidth="1"
            />
          );
        })}

        {axes.map((axis, i) => {
          const end = getPoint(i, 100);
          const lbl = getPoint(i, 127);
          return (
            <g key={axis.label}>
              <line x1={cx} y1={cy} x2={end.x} y2={end.y} stroke="#E2E8F0" strokeWidth="1" />
              <text
                x={lbl.x}
                y={lbl.y}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fill-slate-700 text-[12px] font-medium"
              >
                {axis.label}
              </text>
            </g>
          );
        })}

        <polygon
          points={polygonStr}
          fill="rgba(29, 86, 216, 0.17)"
          stroke="#1D56D8"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />

        {dataPoints.map((pt, i) => {
          const active = hoveredIdx === i;
          return (
            <g
              key={axes[i].label}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <circle cx={pt.x} cy={pt.y} r="12" fill="transparent" />
              <circle
                cx={pt.x}
                cy={pt.y}
                r={active ? 5.5 : 4}
                fill={active ? '#0B1732' : '#1D56D8'}
                stroke="#FFFFFF"
                strokeWidth="2"
              />
            </g>
          );
        })}
      </svg>

      <div className="w-full pt-3 mt-1 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
        {hoveredIdx !== null ? (
          <>
            <span className="font-semibold text-slate-900">{axes[hoveredIdx].label}</span>
            <span className="font-mono tabular-nums text-sm font-bold text-[#1D56D8]">
              {axes[hoveredIdx].display}
            </span>
          </>
        ) : (
          <>
            <span>悬停顶点查看各维度精确值</span>
            <span className="font-mono tabular-nums text-slate-500">0% – 100% 标准化映射</span>
          </>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. 排名位次互斥环形分布图 (Rank Tier Donut Chart)
 * ========================================================================== */
export const RankDistributionDonut: React.FC<{
  top1Rate: number;
  top3Rate: number;
  top5Rate: number;
  totalCalls: number;
}> = ({ top1Rate, top3Rate, top5Rate, totalCalls }) => {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const s1 = Math.max(0, Math.min(100, top1Rate));
  const s2 = Math.max(0, Math.min(100 - s1, top3Rate - top1Rate));
  const s3 = Math.max(0, Math.min(100 - s1 - s2, top5Rate - top3Rate));
  const s4 = Math.max(0, Number((100 - s1 - s2 - s3).toFixed(1)));

  const segments = [
    { key: 'top1', label: 'Top 1 首位推荐', pct: Number(s1.toFixed(1)), color: '#1D56D8' },
    { key: 'top23', label: 'Top 2–3 前排可见', pct: Number(s2.toFixed(1)), color: '#13A7C7' },
    { key: 'top45', label: 'Top 4–5 候选名单', pct: Number(s3.toFixed(1)), color: '#7667E9' },
    { key: 'other', label: '未进入 Top 5', pct: Number(s4.toFixed(1)), color: '#DCE5F2' },
  ];

  const r = 60;
  const circ = 2 * Math.PI * r;
  let accPct = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-7 py-2">
      <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 156 156" className="w-full h-full -rotate-90" role="img" aria-label="排名位次互斥分布图">
          <circle cx="78" cy="78" r={r} fill="none" stroke="#EEF2F8" strokeWidth="20" />
          {segments.map((seg) => {
            const len = (seg.pct / 100) * circ;
            const offset = -(accPct / 100) * circ;
            accPct += seg.pct;
            const isHovered = hoveredKey === seg.key;
            if (seg.pct <= 0) return null;
            return (
              <circle
                key={seg.key}
                cx="78"
                cy="78"
                r={r}
                fill="none"
                stroke={seg.color}
                strokeWidth={isHovered ? 24 : 20}
                strokeDasharray={`${len} ${circ}`}
                strokeDashoffset={offset}
                onMouseEnter={() => setHoveredKey(seg.key)}
                onMouseLeave={() => setHoveredKey(null)}
                className="transition-all duration-150 cursor-pointer"
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="text-2xl font-bold text-[#0B1732] font-mono tabular-nums">
            {hoveredKey
              ? `${segments.find((s) => s.key === hoveredKey)?.pct ?? 0}%`
              : `${top3Rate}%`}
          </span>
          <span className="text-xs text-slate-500 mt-0.5">
            {hoveredKey
              ? segments.find((s) => s.key === hoveredKey)?.label.split(' ')[0]
              : `Top3 · ${totalCalls}样本`}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2 text-sm">
        {segments.map((seg) => {
          const active = hoveredKey === seg.key;
          return (
            <div
              key={seg.key}
              onMouseEnter={() => setHoveredKey(seg.key)}
              onMouseLeave={() => setHoveredKey(null)}
              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                active ? 'bg-slate-100' : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2.5 text-slate-700">
                <span
                  className="w-3 h-3 rounded-xs shrink-0"
                  style={{ backgroundColor: seg.color }}
                />
                <span>{seg.label}</span>
              </div>
              <span className="font-mono tabular-nums font-bold text-[#0B1732]">
                {seg.pct}%
              </span>
            </div>
          );
        })}
        <p className="text-xs text-slate-400 pt-1">
          按本品在 AI 推荐清单中首次出现顺位归类，四区间互斥且合计 100%。
        </p>
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. 多周期趋势折线与面积图 (Historical Multi-Period Trend Chart)
 * ========================================================================== */
export const HistoricalTrendChart: React.FC<{ points: HistoricalTrendPoint[] }> = ({ points }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  if (points.length < 2) return null;

  const w = 780;
  const h = 250;
  const padL = 46;
  const padR = 26;
  const padT = 24;
  const padB = 38;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;

  const getX = (i: number) => padL + (i / (points.length - 1)) * chartW;
  const getY = (val: number) => padT + chartH - (Math.max(0, Math.min(100, val)) / 100) * chartH;

  const series = [
    { key: 'mentionRate' as const, label: '品牌提及率', color: '#1D56D8' },
    { key: 'recommendRate' as const, label: '品牌推荐率', color: '#14966E' },
    { key: 'officialCitationRate' as const, label: '官网直接引用率', color: '#7667E9' },
  ];

  const mentionAreaPath = [
    `M ${getX(0)} ${padT + chartH}`,
    ...points.map((p, i) => `L ${getX(i)} ${getY(p.mentionRate)}`),
    `L ${getX(points.length - 1)} ${padT + chartH}`,
    'Z',
  ].join(' ');

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <div className="flex flex-wrap items-center gap-5 text-slate-600">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-2">
              <span className="w-3 h-1 rounded-full inline-block" style={{ backgroundColor: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
        {hoveredIdx !== null && (
          <div className="font-mono tabular-nums text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1">
            {points[hoveredIdx].period} · 提及 {points[hoveredIdx].mentionRate}% · 推荐{' '}
            {points[hoveredIdx].recommendRate}% · 官网引用 {points[hoveredIdx].officialCitationRate}% · SOV{' '}
            {points[hoveredIdx].sov}%
          </div>
        )}
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label="多周期趋势变化图">
        <defs>
          <linearGradient id="mentionFillGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1D56D8" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#1D56D8" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[0, 25, 50, 75, 100].map((tick) => {
          const y = getY(tick);
          return (
            <g key={tick}>
              <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#E8EEF6" strokeWidth="1" />
              <text x={padL - 10} y={y + 4} textAnchor="end" className="fill-slate-400 text-[11px] font-mono">
                {tick}%
              </text>
            </g>
          );
        })}

        <path d={mentionAreaPath} fill="url(#mentionFillGrad)" />

        {series.map((s) => {
          const path = points
            .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(p[s.key]).toFixed(1)}`)
            .join(' ');
          return (
            <path
              key={s.key}
              d={path}
              fill="none"
              stroke={s.color}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        })}

        {points.map((p, i) => {
          const x = getX(i);
          const active = hoveredIdx === i;
          return (
            <g
              key={p.period}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              {active && (
                <line
                  x1={x}
                  y1={padT}
                  x2={x}
                  y2={padT + chartH}
                  stroke="#94A3B8"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
              )}
              <rect
                x={x - chartW / points.length / 2}
                y={padT}
                width={chartW / points.length}
                height={chartH + 26}
                fill="transparent"
              />
              {series.map((s) => (
                <circle
                  key={s.key}
                  cx={x}
                  cy={getY(p[s.key])}
                  r={active ? 5 : 3.5}
                  fill={s.color}
                  stroke="#FFFFFF"
                  strokeWidth="1.8"
                />
              ))}
              <text
                x={x}
                y={h - 10}
                textAnchor="middle"
                className={`text-[12px] font-mono ${active ? 'fill-slate-900 font-bold' : 'fill-slate-500'}`}
              >
                {p.period}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

/* ============================================================================
 * 4. 各海外 AI 平台多指标分组柱状图 (Platform Grouped Bar Chart)
 * ========================================================================== */
export const PlatformGroupedBarChart: React.FC<{
  platforms: PlatformMetricItem[];
  activePlatform?: string;
  onSelectPlatform?: (platformId: string) => void;
}> = ({ platforms, activePlatform, onSelectPlatform }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  if (!platforms.length) return null;

  const w = 720;
  const h = 250;
  const padL = 44;
  const padR = 20;
  const padT = 24;
  const padB = 40;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;
  const groupW = chartW / platforms.length;
  const barW = Math.min(26, (groupW - 32) / 3);

  const metrics = [
    { key: 'mentionRate' as const, label: '品牌提及率', color: '#1D56D8' },
    { key: 'recommendRate' as const, label: '品牌推荐率', color: '#13A7C7' },
    { key: 'officialCitationRate' as const, label: '官网引用率', color: '#14966E' },
  ];

  const getY = (val: number) => padT + chartH - (Math.max(0, Math.min(100, val)) / 100) * chartH;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <div className="flex flex-wrap items-center gap-5 text-slate-600">
          {metrics.map((m) => (
            <span key={m.key} className="inline-flex items-center gap-2">
              <span className="w-3 h-3 rounded-xs inline-block" style={{ backgroundColor: m.color }} />
              {m.label}
            </span>
          ))}
        </div>
        <span className="text-xs text-slate-500">
          {hoveredIdx !== null
            ? `${platforms[hoveredIdx].platformLabel} · 提及 ${platforms[hoveredIdx].mentionRate}% · 推荐 ${platforms[hoveredIdx].recommendRate}% · 官网引用 ${platforms[hoveredIdx].officialCitationRate}%`
            : '点击柱群可联动全局平台筛选'}
        </span>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label="海外 AI 平台指标对比柱状图">
        {[0, 25, 50, 75, 100].map((tick) => {
          const y = getY(tick);
          return (
            <g key={tick}>
              <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#E8EEF6" strokeWidth="1" />
              <text x={padL - 8} y={y + 4} textAnchor="end" className="fill-slate-400 text-[11px] font-mono">
                {tick}%
              </text>
            </g>
          );
        })}

        {platforms.map((p, idx) => {
          const centerX = padL + groupW * idx + groupW / 2;
          const totalGroupBarsW = barW * 3 + 10;
          const startX = centerX - totalGroupBarsW / 2;
          const isSelected = activePlatform && activePlatform !== 'ALL' && activePlatform === p.platform;
          const isDimmed = activePlatform && activePlatform !== 'ALL' && activePlatform !== p.platform;

          return (
            <g
              key={p.platform}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => onSelectPlatform?.(p.platform)}
              className="cursor-pointer"
              opacity={isDimmed ? 0.38 : 1}
            >
              {isSelected && (
                <rect
                  x={padL + groupW * idx + 8}
                  y={padT - 8}
                  width={groupW - 16}
                  height={chartH + 14}
                  rx="8"
                  fill="#EFF6FF"
                />
              )}
              {metrics.map((m, mi) => {
                const val = p[m.key];
                const barH = (Math.max(0, Math.min(100, val)) / 100) * chartH;
                const x = startX + mi * (barW + 5);
                const y = padT + chartH - barH;
                return (
                  <g key={m.key}>
                    <rect x={x} y={y} width={barW} height={barH} rx="4" fill={m.color} />
                    <text
                      x={x + barW / 2}
                      y={y - 6}
                      textAnchor="middle"
                      className="fill-slate-600 text-[10.5px] font-mono font-medium"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}
              <text
                x={centerX}
                y={h - 12}
                textAnchor="middle"
                className={`text-[12.5px] font-medium ${isSelected ? 'fill-[#1D56D8] font-bold' : 'fill-slate-800'}`}
              >
                {p.platformLabel}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

/* ============================================================================
 * 5. 六类买家人设双指标对比横条图 (Persona Mention vs Recommend Chart)
 * ========================================================================== */
export const PersonaComparisonChart: React.FC<{
  personas: PersonaMetricItem[];
  activePersona?: string;
  onSelectPersona?: (persona: string) => void;
}> = ({ personas, activePersona, onSelectPersona }) => {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <div className="flex items-center gap-5 text-slate-600">
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-xs bg-[#1D56D8] inline-block" />
            品牌提及率
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-xs bg-[#14966E] inline-block" />
            品牌推荐率
          </span>
        </div>
        <span className="text-xs text-slate-500">样本不足人设自动标示，绝不输出确定性数值</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {personas.map((p) => {
          const selected = activePersona && activePersona !== 'ALL' && activePersona === p.persona;
          return (
            <div
              key={p.persona}
              onClick={() => onSelectPersona?.(p.persona)}
              className={`p-4 rounded-xl border transition-colors cursor-pointer ${
                selected
                  ? 'border-[#1D56D8] bg-blue-50/40'
                  : 'border-[#DFE6F0] bg-[#FAFBFD] hover:bg-white'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-[#0B1732]">{p.persona}</span>
                  <span className="text-xs text-slate-500">
                    {p.dominantStage} · {p.questionCount} 题
                  </span>
                </div>
                {p.sufficientData ? (
                  <div className="font-mono tabular-nums text-xs text-slate-700">
                    提及 <strong className="text-[#1D56D8]">{p.mentionRate}%</strong> · 推荐{' '}
                    <strong className="text-[#14966E]">{p.recommendRate}%</strong>
                    {p.avgRank !== null && ` · 均位 #${p.avgRank}`}
                  </div>
                ) : (
                  <span className="text-xs text-amber-700 font-semibold">
                    样本不足 · 暂不出具结论
                  </span>
                )}
              </div>

              {p.sufficientData ? (
                <div className="space-y-2">
                  <div className="h-2.5 w-full bg-slate-200/70 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#1D56D8] rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(100, p.mentionRate)}%` }}
                    />
                  </div>
                  <div className="h-2.5 w-full bg-slate-200/70 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#14966E] rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(100, p.recommendRate)}%` }}
                    />
                  </div>
                </div>
              ) : (
                <div className="h-4 w-full bg-slate-100 border border-dashed border-slate-300 rounded" />
              )}
              <p className="text-xs text-slate-600 mt-2.5 leading-relaxed">{p.gapSummary}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ============================================================================
 * 6. 竞品战略象限散点图 (Competitor Quadrant Scatter + SOV Share Bar)
 * ========================================================================== */
const COMP_COLORS = ['#DD8A28', '#13A7C7', '#7667E9', '#64748B', '#0F766E'];

export const CompetitorScatterChart: React.FC<{ competitors: CompetitorMetricItem[] }> = ({
  competitors,
}) => {
  const [hoveredName, setHoveredName] = useState<string | null>(null);
  if (!competitors.length) return null;

  const w = 780;
  const h = 320;
  const padL = 60;
  const padR = 36;
  const padT = 28;
  const padB = 48;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;

  const getX = (mention: number) => padL + (Math.max(0, Math.min(100, mention)) / 100) * chartW;
  const getY = (citation: number) =>
    padT + chartH - (Math.max(0, Math.min(100, citation)) / 100) * chartH;

  const hoveredItem = competitors.find((c) => c.name === hoveredName) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <div className="flex items-center gap-5 text-slate-600">
          <span className="inline-flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded-xs bg-[#1D56D8] inline-block" />
            本品（图形面积 = SOV 声量占比）
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded-full bg-[#DD8A28] inline-block" />
            同批问题核心竞品
          </span>
        </div>
        {hoveredItem && (
          <div className="font-mono tabular-nums text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-1 text-slate-800">
            {hoveredItem.name} · 提及 {hoveredItem.mentionRate}% · 官网引用 {hoveredItem.officialCitationRate}% · SOV{' '}
            {hoveredItem.sov}% · 均位 #{hoveredItem.avgRank}
          </div>
        )}
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label="竞品提及率与官网引用率象限图">
        <rect
          x={padL + chartW / 2}
          y={padT}
          width={chartW / 2}
          height={chartH / 2}
          fill="#F4F8FF"
        />
        <text
          x={padL + chartW - 10}
          y={padT + 18}
          textAnchor="end"
          className="fill-[#1D56D8] text-[11px] font-semibold"
        >
          高曝光 · 高官网权威优势区
        </text>

        {[0, 25, 50, 75, 100].map((v) => {
          const x = getX(v);
          const y = getY(v);
          return (
            <g key={v}>
              <line
                x1={x}
                y1={padT}
                x2={x}
                y2={padT + chartH}
                stroke={v === 50 ? '#CBD5E1' : '#EDF2F7'}
                strokeDasharray={v === 50 ? '4 4' : undefined}
              />
              <line
                x1={padL}
                y1={y}
                x2={padL + chartW}
                y2={y}
                stroke={v === 50 ? '#CBD5E1' : '#EDF2F7'}
                strokeDasharray={v === 50 ? '4 4' : undefined}
              />
              <text x={x} y={padT + chartH + 18} textAnchor="middle" className="fill-slate-400 text-[11px] font-mono">
                {v}%
              </text>
              <text x={padL - 10} y={y + 4} textAnchor="end" className="fill-slate-400 text-[11px] font-mono">
                {v}%
              </text>
            </g>
          );
        })}

        <line x1={padL} y1={padT + chartH} x2={padL + chartW} y2={padT + chartH} stroke="#CBD5E1" />
        <line x1={padL} y1={padT} x2={padL} y2={padT + chartH} stroke="#CBD5E1" />
        <text x={padL + chartW / 2} y={h - 6} textAnchor="middle" className="fill-slate-600 text-[12px] font-medium">
          品牌提及率（%） →
        </text>
        <text
          x={18}
          y={padT + chartH / 2}
          transform={`rotate(-90 18 ${padT + chartH / 2})`}
          textAnchor="middle"
          className="fill-slate-600 text-[12px] font-medium"
        >
          官网直接引用率（%）
        </text>

        {competitors.map((c, idx) => {
          const x = getX(c.mentionRate);
          const y = getY(c.officialCitationRate);
          const r = Math.max(8, Math.min(22, 7 + c.sov * 0.34));
          const color = c.isSelf ? '#1D56D8' : COMP_COLORS[idx % COMP_COLORS.length];
          const active = hoveredName === c.name;
          return (
            <g
              key={c.name}
              onMouseEnter={() => setHoveredName(c.name)}
              onMouseLeave={() => setHoveredName(null)}
              className="cursor-pointer"
            >
              {c.isSelf ? (
                <rect
                  x={x - r}
                  y={y - r}
                  width={r * 2}
                  height={r * 2}
                  rx="5"
                  fill={color}
                  fillOpacity={active ? 1 : 0.9}
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                />
              ) : (
                <circle
                  cx={x}
                  cy={y}
                  r={r}
                  fill={color}
                  fillOpacity={active ? 1 : 0.85}
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                />
              )}
              <text
                x={x}
                y={y - r - 8}
                textAnchor="middle"
                className={`text-[12px] ${c.isSelf ? 'fill-[#1D56D8] font-bold' : 'fill-slate-700 font-semibold'}`}
              >
                {c.name}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Stacked SOV Share Strip */}
      <div className="pt-3 border-t border-slate-100 space-y-2.5">
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span className="font-medium">同批问题品牌声量份额（SOV）分配结构</span>
          <span className="font-mono tabular-nums text-slate-500">共 {competitors.length} 个品牌</span>
        </div>
        <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-slate-100">
          {competitors.map((c, idx) => (
            <div
              key={c.name}
              style={{
                width: `${c.sov}%`,
                backgroundColor: c.isSelf ? '#1D56D8' : COMP_COLORS[idx % COMP_COLORS.length],
              }}
              title={`${c.name}: SOV ${c.sov}%`}
              className="h-full"
            />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-700 font-mono tabular-nums">
          {competitors.map((c, idx) => (
            <span key={c.name} className="inline-flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-xs inline-block"
                style={{
                  backgroundColor: c.isSelf ? '#1D56D8' : COMP_COLORS[idx % COMP_COLORS.length],
                }}
              />
              <span className={c.isSelf ? 'font-bold text-[#1D56D8]' : ''}>{c.name}</span>
              <span className="text-slate-500">{c.sov}%</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 7. 信源类型分布环形图 + 域名本品/竞品归属对比条 (Sources Distribution Visual)
 * ========================================================================== */
const CATEGORY_COLORS: Record<SourceDomainMetricItem['category'], string> = {
  品牌官网: '#1D56D8',
  行业媒体: '#13A7C7',
  '技术社区/论坛': '#7667E9',
  目录与评测: '#14966E',
  竞品官网: '#DD8A28',
};

export const SourceDistributionChart: React.FC<{ domains: SourceDomainMetricItem[] }> = ({
  domains,
}) => {
  const totalCitations = domains.reduce((s, d) => s + d.citationCount, 0) || 1;
  const catMap = new Map<SourceDomainMetricItem['category'], number>();
  domains.forEach((d) => {
    catMap.set(d.category, (catMap.get(d.category) ?? 0) + d.citationCount);
  });
  const categories = Array.from(catMap.entries()).map(([cat, count]) => ({
    cat,
    count,
    pct: Number(((count / totalCitations) * 100).toFixed(1)),
    color: CATEGORY_COLORS[cat],
  }));

  const r = 52;
  const circ = 2 * Math.PI * r;
  let acc = 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
      {/* Left Category Donut */}
      <div className="lg:col-span-5 flex items-center gap-5">
        <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 136 136" className="w-full h-full -rotate-90" role="img" aria-label="信源类型分布图">
            <circle cx="68" cy="68" r={r} fill="none" stroke="#EEF2F8" strokeWidth="18" />
            {categories.map((c) => {
              const len = (c.pct / 100) * circ;
              const offset = -(acc / 100) * circ;
              acc += c.pct;
              return (
                <circle
                  key={c.cat}
                  cx="68"
                  cy="68"
                  r={r}
                  fill="none"
                  stroke={c.color}
                  strokeWidth="18"
                  strokeDasharray={`${len} ${circ}`}
                  strokeDashoffset={offset}
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-xl font-bold text-[#0B1732] font-mono tabular-nums">
              {totalCitations}
            </span>
            <span className="text-[11px] text-slate-500">引用频次</span>
          </div>
        </div>
        <div className="space-y-2 text-sm flex-1 min-w-0">
          {categories.map((c) => (
            <div key={c.cat} className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-slate-700 truncate">
                <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: c.color }} />
                {c.cat}
              </span>
              <span className="font-mono tabular-nums text-[#0B1732] font-semibold shrink-0">
                {c.pct}%
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Right Domain Brand vs Competitor Split Bars */}
      <div className="lg:col-span-7 space-y-3 border-t lg:border-t-0 lg:border-l border-slate-100 pt-5 lg:pt-0 lg:pl-6">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="font-medium text-slate-700">核心引用域名：本品 vs 竞品归属占比</span>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#1D56D8]" /> 本品
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#DD8A28]" /> 竞品
            </span>
          </div>
        </div>
        {domains.slice(0, 5).map((d) => (
          <div key={d.domain} className="space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-mono font-medium text-slate-800 truncate">{d.domain}</span>
              <span className="font-mono tabular-nums text-xs text-slate-500 shrink-0">
                {d.citationCount} 次 · 本品 {d.brandShare}% / 竞品 {d.competitorShare}%
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-100">
              <div className="h-full bg-[#1D56D8]" style={{ width: `${d.brandShare}%` }} />
              <div className="h-full bg-[#DD8A28]" style={{ width: `${d.competitorShare}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ============================================================================
 * 8. 舆情表现可视化套件（严格对齐算法真实字段）
 *    - sentiment: 1 正面 / 0 中性 / -1 负面 / NULL 未提及
 *    - sentimentScore = 60 + 正向词×8 - 负向词×12（未提及置 NULL）
 *    - factStatus / factSubStatus: verified / unverified / subjective_opinion / conflict / outdated
 *    - pos_type / neg_type: 正负面舆情类型归类聚合（key -> count）
 *    - positiveKeywords / negativeKeywords: 正负面语义关键词命中对比
 * ========================================================================== */
const FACT_SUB_STATUS_META: Array<{
  key: 'verified' | 'unverified' | 'subjective_opinion' | 'conflict' | 'outdated';
  label: string;
  color: string;
}> = [
  { key: 'verified', label: '已核验 (verified)', color: '#14966E' },
  { key: 'subjective_opinion', label: '主观评价 (subjective_opinion)', color: '#7667E9' },
  { key: 'unverified', label: '未核验 (unverified)', color: '#DD8A28' },
  { key: 'outdated', label: '信息过时 (outdated)', color: '#D35B67' },
  { key: 'conflict', label: '与知识库冲突 (conflict)', color: '#B91C1C' },
];

export const SentimentVisualSuite: React.FC<{
  evidences: RawAnswerEvidence[];
  keywords: SentimentKeywordStat[];
  factAccuracyRate: number | null;
  tier: ReportTier;
  onClickKeyword: (sampleAnswerId: string) => void;
}> = ({ evidences, keywords, factAccuracyRate, tier, onClickKeyword }) => {
  const mentionedEvs = evidences.filter((e) => e.isMentioned === 1);
  const unmentionedCount = evidences.length - mentionedEvs.length;
  const totalMentioned = mentionedEvs.length;

  // 1. sentiment (1 / 0 / -1) — strictly over mentioned samples
  const posCount = mentionedEvs.filter((e) => e.sentiment === 1).length;
  const neuCount = mentionedEvs.filter((e) => e.sentiment === 0).length;
  const negCount = mentionedEvs.filter((e) => e.sentiment === -1).length;

  const denom = totalMentioned || 1;
  const posPct = totalMentioned ? Number(((posCount / denom) * 100).toFixed(1)) : 0;
  const neuPct = totalMentioned ? Number(((neuCount / denom) * 100).toFixed(1)) : 0;
  const negPct = totalMentioned ? Number(((negCount / denom) * 100).toFixed(1)) : 0;

  // 2. sentimentScore — exact algorithm formula: 60 + pos*8 - neg*12
  const scoredEvs = mentionedEvs.filter((e) => e.sentimentScore !== null);
  const avgSentimentScore = scoredEvs.length
    ? Math.round(scoredEvs.reduce((s, e) => s + (e.sentimentScore ?? 0), 0) / scoredEvs.length)
    : null;
  const totalPosKwHits = mentionedEvs.reduce((s, e) => s + (e.positiveKeywords?.length ?? 0), 0);
  const totalNegKwHits = mentionedEvs.reduce((s, e) => s + (e.negativeKeywords?.length ?? 0), 0);
  const scoreRingPct = avgSentimentScore !== null ? Math.max(0, Math.min(100, avgSentimentScore)) : 0;
  const scoreColor =
    avgSentimentScore === null
      ? '#94A3B8'
      : avgSentimentScore >= 70
      ? '#14966E'
      : avgSentimentScore >= 55
      ? '#1D56D8'
      : '#D35B67';

  // 3. factSubStatus distribution (strictly over mentioned samples)
  const factSubRows = FACT_SUB_STATUS_META.map((item) => {
    const count = mentionedEvs.filter((e) => e.factSubStatus === item.key).length;
    return {
      ...item,
      count,
      pct: totalMentioned ? Math.round((count / totalMentioned) * 100) : 0,
    };
  });

  // 4. pos_type & neg_type aggregation (strictly from real pos_type / neg_type objects)
  const posTypeMap = new Map<string, number>();
  const negTypeMap = new Map<string, number>();
  mentionedEvs.forEach((ev) => {
    if (ev.pos_type) {
      Object.entries(ev.pos_type).forEach(([k, v]) => {
        posTypeMap.set(k, (posTypeMap.get(k) ?? 0) + v);
      });
    }
    if (ev.neg_type) {
      Object.entries(ev.neg_type).forEach(([k, v]) => {
        negTypeMap.set(k, (negTypeMap.get(k) ?? 0) + v);
      });
    }
  });
  const posTypes = Array.from(posTypeMap.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
  const negTypes = Array.from(negTypeMap.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
  const maxTypeHit = Math.max(1, ...posTypes.map((t) => t.count), ...negTypes.map((t) => t.count));

  // 5. positiveKeywords / negativeKeywords comparison
  const posKws = keywords.filter((k) => k.polarity === '正面').sort((a, b) => b.hitCount - a.hitCount);
  const negKws = keywords.filter((k) => k.polarity === '负面').sort((a, b) => b.hitCount - a.hitCount);
  const maxHit = Math.max(1, ...keywords.map((k) => k.hitCount));

  const r = 46;
  const circ = 2 * Math.PI * r;
  const rings = [
    { label: '正面 (1)', count: posCount, pct: posPct, color: '#14966E' },
    { label: '中性 (0)', count: neuCount, pct: neuPct, color: '#94A3B8' },
    { label: '负面 (-1)', count: negCount, pct: negPct, color: '#D35B67' },
  ];
  let acc = 0;

  return (
    <div className="space-y-6">
      {/* Top 3-Column Visual Cards (Exact Algorithm Metrics) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Card 1: sentiment (1 / 0 / -1) Polarity Donut */}
        <div className="p-5 rounded-xl border border-[#DFE6F0] bg-[#FAFBFD] space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-[#0B1732]">舆情极性分布 (sentiment)</span>
            <span className="font-mono tabular-nums text-xs text-slate-500">
              已提及 {totalMentioned} 条
            </span>
          </div>
          <div className="flex items-center gap-4">
            <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" role="img" aria-label="舆情极性环形图">
                <circle cx="60" cy="60" r={r} fill="none" stroke="#E2E8F0" strokeWidth="15" />
                {rings.map((seg) => {
                  const len = (seg.pct / 100) * circ;
                  const offset = -(acc / 100) * circ;
                  acc += seg.pct;
                  if (seg.pct <= 0) return null;
                  return (
                    <circle
                      key={seg.label}
                      cx="60"
                      cy="60"
                      r={r}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="15"
                      strokeDasharray={`${len} ${circ}`}
                      strokeDashoffset={offset}
                    />
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-lg font-bold text-[#14966E] font-mono tabular-nums">{posPct}%</span>
                <span className="text-[11px] text-slate-500">正面</span>
              </div>
            </div>
            <div className="flex-1 space-y-2 text-xs">
              {rings.map((seg) => (
                <div key={seg.label} className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-700">
                    <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: seg.color }} />
                    {seg.label}
                  </span>
                  <span className="font-mono tabular-nums text-[#0B1732] font-semibold">
                    {seg.count} · {seg.pct}%
                  </span>
                </div>
              ))}
              {unmentionedCount > 0 && (
                <div className="pt-1 border-t border-slate-200 text-[11px] text-slate-400">
                  另 {unmentionedCount} 条未提及（NULL 不计入）
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Card 2: sentimentScore Gauge (Exact Formula: 60 + pos*8 - neg*12) */}
        <div className="p-5 rounded-xl border border-[#DFE6F0] bg-[#FAFBFD] flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-[#0B1732]">舆情综合打分 (sentimentScore)</span>
            <span className="text-xs font-mono text-slate-500">基准 60 分</span>
          </div>
          <div className="flex items-center gap-4">
            <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90" role="img" aria-label="舆情综合打分环图">
                <circle cx="50" cy="50" r="38" fill="none" stroke="#E2E8F0" strokeWidth="12" />
                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  fill="none"
                  stroke={scoreColor}
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={`${(scoreRingPct / 100) * 2 * Math.PI * 38} ${2 * Math.PI * 38}`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-lg font-bold font-mono tabular-nums" style={{ color: scoreColor }}>
                  {avgSentimentScore !== null ? avgSentimentScore : '—'}
                </span>
                <span className="text-[10px] text-slate-500">均值</span>
              </div>
            </div>
            <div className="flex-1 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">正向词命中 (×8)</span>
                <strong className="font-mono text-[#14966E]">+{totalPosKwHits * 8}（{totalPosKwHits}词）</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">负向词命中 (×12)</span>
                <strong className="font-mono text-[#D35B67]">-{totalNegKwHits * 12}（{totalNegKwHits}词）</strong>
              </div>
              <div className="pt-1 border-t border-slate-200 text-[11px] font-mono text-slate-400">
                60 + 正向词×8 − 负向词×12
              </div>
            </div>
          </div>
        </div>

        {/* Card 3: factStatus & factSubStatus Distribution */}
        <div className="p-5 rounded-xl border border-[#DFE6F0] bg-[#FAFBFD] flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-[#0B1732]">事实细分标签 (factSubStatus)</span>
            {tier !== 'CLIENT_BASIC' && factAccuracyRate !== null && (
              <span className="font-mono text-xs font-bold text-[#14966E]">
                正确率 {factAccuracyRate}%
              </span>
            )}
          </div>

          {tier === 'CLIENT_BASIC' ? (
            <div className="space-y-1.5 my-auto">
              <div className="text-base font-bold text-slate-700">基础版不判定事实正误</div>
              <p className="text-xs text-slate-500 leading-relaxed">
                客户自助基础报告未接入企业知识库，不输出 factStatus / factSubStatus 事实核验定论，仅展示舆情极性与正负关键词。
              </p>
            </div>
          ) : (
            <div className="space-y-2 text-xs">
              {factSubRows.map((row) => (
                <div key={row.key} className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-700 truncate">{row.label}</span>
                    <span className="font-mono tabular-nums font-semibold text-[#0B1732] shrink-0">
                      {row.count} 条 ({row.pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${row.pct}%`, backgroundColor: row.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Chart 4: pos_type vs neg_type Category Aggregation */}
      <div className="p-5 rounded-xl border border-[#DFE6F0] bg-[#FAFBFD] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-[#0B1732]">正 / 负面舆情类型归类聚合（pos_type vs neg_type）</h4>
            <p className="text-xs text-slate-500 mt-0.5">
              由 positiveKeywords 与 negativeKeywords 按词表归类聚合统计命中次数（未提及回答置 NULL 不计入）
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-[#14966E]">正面舆情类型 (pos_type)</div>
            {posTypes.length > 0 ? (
              posTypes.map((t) => (
                <div key={t.label} className="space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-[#0B1732]">{t.label}</span>
                    <span className="font-mono tabular-nums text-xs font-bold text-[#14966E]">
                      {t.count} 次
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-slate-200/70 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#14966E] rounded-full"
                      style={{ width: `${Math.max(12, (t.count / maxTypeHit) * 100)}%` }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <div className="text-xs text-slate-400 py-3">当前切片下无正面舆情类型命中（pos_type 为空）</div>
            )}
          </div>

          <div className="space-y-2.5 md:border-l md:border-slate-200 md:pl-6">
            <div className="text-xs font-semibold text-[#D35B67]">负面舆情类型 (neg_type)</div>
            {negTypes.length > 0 ? (
              negTypes.map((t) => (
                <div key={t.label} className="space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-[#0B1732]">{t.label}</span>
                    <span className="font-mono tabular-nums text-xs font-bold text-[#D35B67]">
                      {t.count} 次
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-slate-200/70 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#D35B67] rounded-full"
                      style={{ width: `${Math.max(12, (t.count / maxTypeHit) * 100)}%` }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <div className="text-xs text-slate-400 py-3">当前切片下无负面舆情类型命中（neg_type 为空）</div>
            )}
          </div>
        </div>
      </div>

      {/* Chart 5: positiveKeywords vs negativeKeywords Clickable Comparison */}
      <div className="p-5 rounded-xl border border-[#DFE6F0] bg-white space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-[#0B1732]">
              正 / 负面语义关键词命中对比（positiveKeywords vs negativeKeywords）
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              品牌词所在段落命中的正负语义关键词；点击任意词条可直达对应原始 AI 回答核查上下文
            </p>
          </div>
          <div className="flex items-center gap-5 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#14966E]" /> positiveKeywords
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#D35B67]" /> negativeKeywords
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-[#14966E]">正向语义关键词（命中频次）</div>
            {posKws.length > 0 ? (
              posKws.map((k) => (
                <button
                  key={k.keyword}
                  type="button"
                  onClick={() => onClickKeyword(k.sampleAnswerId)}
                  className="w-full text-left p-2.5 rounded-lg hover:bg-emerald-50/60 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center justify-between gap-2 text-sm mb-1.5">
                    <span className="font-semibold text-slate-900 group-hover:text-emerald-800 truncate">
                      {k.keyword}
                    </span>
                    <span className="font-mono tabular-nums text-xs text-emerald-700 shrink-0">
                      {k.hitCount} 次 · {k.sentimentType}
                    </span>
                  </div>
                  <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#14966E] rounded-full transition-all"
                      style={{ width: `${Math.max(14, (k.hitCount / maxHit) * 100)}%` }}
                    />
                  </div>
                </button>
              ))
            ) : (
              <div className="text-sm text-slate-400 py-4">当前筛选范围内暂无 positiveKeywords 命中</div>
            )}
          </div>

          <div className="space-y-2.5 md:border-l md:border-slate-100 md:pl-6">
            <div className="text-xs font-semibold text-[#D35B67]">负向语义关键词（命中频次）</div>
            {negKws.length > 0 ? (
              negKws.map((k) => (
                <button
                  key={k.keyword}
                  type="button"
                  onClick={() => onClickKeyword(k.sampleAnswerId)}
                  className="w-full text-left p-2.5 rounded-lg hover:bg-rose-50/60 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center justify-between gap-2 text-sm mb-1.5">
                    <span className="font-semibold text-slate-900 group-hover:text-rose-800 truncate">
                      {k.keyword}
                    </span>
                    <span className="font-mono tabular-nums text-xs text-rose-700 shrink-0">
                      {k.hitCount} 次 · {k.sentimentType}
                    </span>
                  </div>
                  <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#D35B67] rounded-full transition-all"
                      style={{ width: `${Math.max(14, (k.hitCount / maxHit) * 100)}%` }}
                    />
                  </div>
                </button>
              ))
            ) : (
              <div className="text-sm text-slate-400 py-4">当前筛选范围内暂无 negativeKeywords 命中</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
