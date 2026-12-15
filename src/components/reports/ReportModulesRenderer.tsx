import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  FileSearch,
  FilterX,
  Gauge,
  Globe,
  Info,
  MessageSquareText,
  Plus,
  RotateCcw,
  Search,
  Star,
  ThumbsUp,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import type {
  CompetitorMetricItem,
  DataBatch,
  DeliveryReport,
  FactSubStatus,
  OptimizationFocusItem,
  PersonaMetricItem,
  PlatformMetricItem,
  QuestionItem,
  RawAnswerEvidence,
  ReportVersionSnapshot,
  SentimentKeywordStat,
  SourceDomainMetricItem,
} from '../../types/geo';
import { REPORT_TIER_META } from '../../data/moduleRegistry';
import {
  BrandRadarChart,
  CompetitorScatterChart,
  HistoricalTrendChart,
  PersonaComparisonChart,
  PlatformGroupedBarChart,
  RankDistributionDonut,
  SentimentVisualSuite,
  SourceDistributionChart,
} from './ReportCharts';

interface ReportModulesRendererProps {
  report: DeliveryReport;
  batch: DataBatch;
  snapshot: ReportVersionSnapshot;
  editable?: boolean;
  onUpdateDomainConclusion?: (domainId: string, text: string) => void;
  onUpdateServiceDelivery?: (
    field: keyof ReportVersionSnapshot['serviceDelivery'],
    text: string,
  ) => void;
  onUpdateOptimizationFocusItems?: (items: OptimizationFocusItem[]) => void;
}

const STANDARD_PLATFORMS: Array<{ id: string; label: string }> = [
  { id: 'chatgpt', label: 'ChatGPT' },
  { id: 'perplexity', label: 'Perplexity' },
  { id: 'gemini', label: 'Gemini' },
  { id: 'google_ai', label: 'Google AI Overview' },
  { id: 'claude', label: 'Claude' },
];

const AGENT_METRIC_DEFINITIONS = [
  {
    name: '品牌提及率 (isMentioned)',
    definition: 'AI 回答正文中明确提及目标品牌（isMentioned=1）的样本比例',
    formula: 'isMentioned=1 样本数 ÷ 有效回答总数 × 100%',
    source: 'GEO Agent 实体识别（同步输出 mentionCount）',
  },
  {
    name: '品牌推荐率 (recommendTendency)',
    definition: 'AI 回答对本品给出推荐倾向（1 推荐 / 0 中性 / -1 不推荐 / NULL 未提及）的比例',
    formula: 'recommendTendency=1 样本数 ÷ isInRecommendDenominator=1 样本数 × 100%',
    source: '算法服务端派生分母，并附 recommendReason 说明',
  },
  {
    name: '相对声量 (SOV / brands)',
    definition: '同批问题下，目标品牌在 brands（本品+竞品首次出现序列）中的提及份额',
    formula: '本品提及频次 ÷ 全部监测品牌提及总频次 × 100%',
    source: 'brands 与 isCompetitorHit / competitorHits',
  },
  {
    name: '官网直接引用率 (isOfficialCited)',
    definition: 'AI 回答附带的可展示引用（isCitable=1）中直接指向品牌官方域名的占比',
    formula: 'isOfficialCited=1 样本数 ÷ 有效回答总数 × 100%',
    source: 'AI 引用链接域名归属解析',
  },
  {
    name: 'Top1 / Top3 / Top5 与位次 (brandRank)',
    definition: 'brand 在 brands（按首次出现位置升序）第 1 / 前 3 / 前 5 位的分布，以及 brandRank / rankTotal',
    formula: 'top1 / top3 / top5 命中数 ÷ 有效回答总数 × 100%（hasRank=0 时 brandRank 为 null）',
    source: '推荐序列首次出现位次提取',
  },
  {
    name: '舆情打分 (sentimentScore)',
    definition: '基于品牌词所在段落命中的 positiveKeywords 与 negativeKeywords 计算的综合舆情分',
    formula: '60 + 正向关键词命中数×8 − 负向关键词命中数×12（未提及置 NULL）',
    source: '算法舆情词表聚合（同步输出 pos_type / neg_type 与 sentiment）',
  },
  {
    name: '品牌事实核验 (factStatus / factSubStatus)',
    definition: 'factStatus（1 正确 / -1 错误 / 0 无法判断 / NULL 未提及）及细分标签与 factReason',
    formula: '细分标签：verified / unverified / subjective_opinion / conflict / outdated',
    source: 'GEO Agent 品牌知识库核验（基础版未接入知识库不出具正误定论）',
  },
];

const PLATFORM_TOP_ACCENTS = [
  'border-t-[#1D56D8]',
  'border-t-[#14966E]',
  'border-t-[#13A7C7]',
  'border-t-[#7667E9]',
];

const FACT_SUB_LABEL: Record<FactSubStatus, string> = {
  verified: '已核验 (verified)',
  unverified: '未核验 (unverified)',
  subjective_opinion: '主观评价 (subjective_opinion)',
  conflict: '与知识库冲突 (conflict)',
  outdated: '信息过时 (outdated)',
};

function formatRecommendTendency(val: RawAnswerEvidence['recommendTendency']): string {
  if (val === 1) return '推荐 (1)';
  if (val === 0) return '中性 (0)';
  if (val === -1) return '不推荐 (-1)';
  return 'NULL（未提及）';
}

function formatSentiment(val: RawAnswerEvidence['sentiment']): string {
  if (val === 1) return '正面 (1)';
  if (val === 0) return '中性 (0)';
  if (val === -1) return '负面 (-1)';
  return 'NULL（未提及）';
}

function formatFactStatus(val: RawAnswerEvidence['factStatus']): string {
  if (val === 1) return '正确 (1)';
  if (val === -1) return '错误 (-1)';
  if (val === 0) return '无法判断 (0)';
  return 'NULL（未提及）';
}

function parseActionItems(raw: string): Array<{ priority: string; title: string; body: string }> {
  const lines = raw
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  const tags = ['P0 · 高优先级', 'P1 · 重点推进', 'P2 · 持续巩固', 'P2 · 周期复盘'];
  return lines.map((line, idx) => {
    const cleaned = line.replace(/^\d+[.、)\s]+/, '');
    const colonIdx = cleaned.search(/[：:]/);
    if (colonIdx > 1 && colonIdx < 24) {
      return {
        priority: tags[idx] ?? 'P2 · 持续推进',
        title: cleaned.slice(0, colonIdx).trim(),
        body: cleaned.slice(colonIdx + 1).trim(),
      };
    }
    return {
      priority: tags[idx] ?? 'P2 · 持续推进',
      title: `关键动作 ${idx + 1}`,
      body: cleaned,
    };
  });
}

const MODULE_THEMES = {
  blue: {
    topBar: 'bg-[#1D56D8]',
    leftBar: 'bg-[#1D56D8]',
    tagText: 'text-[#1D56D8]',
    topWash: 'from-[#F4F8FF]',
  },
  indigo: {
    topBar: 'bg-[#5B5CE6]',
    leftBar: 'bg-[#5B5CE6]',
    tagText: 'text-[#5B5CE6]',
    topWash: 'from-[#F5F5FF]',
  },
  royal: {
    topBar: 'bg-[#2563EB]',
    leftBar: 'bg-[#2563EB]',
    tagText: 'text-[#2563EB]',
    topWash: 'from-[#F3F7FF]',
  },
  violet: {
    topBar: 'bg-[#7C3AED]',
    leftBar: 'bg-[#7C3AED]',
    tagText: 'text-[#7C3AED]',
    topWash: 'from-[#F9F5FF]',
  },
  emerald: {
    topBar: 'bg-[#0D9488]',
    leftBar: 'bg-[#0D9488]',
    tagText: 'text-[#0D9488]',
    topWash: 'from-[#F1FBF8]',
  },
  amber: {
    topBar: 'bg-[#D97706]',
    leftBar: 'bg-[#D97706]',
    tagText: 'text-[#D97706]',
    topWash: 'from-[#FFFBF2]',
  },
  sky: {
    topBar: 'bg-[#3B5BDB]',
    leftBar: 'bg-[#3B5BDB]',
    tagText: 'text-[#3B5BDB]',
    topWash: 'from-[#F4F7FF]',
  },
} as const;

type ModuleThemeKey = keyof typeof MODULE_THEMES;

const SectionHeading: React.FC<{
  id?: string;
  moduleTag: string;
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  barClass?: string;
  tagClass?: string;
}> = ({
  id,
  moduleTag,
  title,
  subtitle,
  rightSlot,
  barClass = 'bg-[#5B5CE6]',
  tagClass = 'text-[#5B5CE6]',
}) => (
  <div id={id} className="flex flex-wrap items-end justify-between gap-4">
    <div className="flex items-stretch gap-3.5">
      <div aria-hidden="true" className={`w-1.5 rounded-full ${barClass} shrink-0`} />
      <div>
        <div className={`text-xs font-bold ${tagClass} tracking-wide`}>{moduleTag}</div>
        <h2 className="text-2xl sm:text-[26px] font-bold text-[#0F172A] tracking-tight mt-0.5 leading-tight">
          {title}
        </h2>
      </div>
    </div>
    {rightSlot ? (
      <div className="shrink-0">{rightSlot}</div>
    ) : subtitle ? (
      <p className="text-sm text-slate-500 max-w-xl lg:text-right">{subtitle}</p>
    ) : null}
  </div>
);

const ModuleShell: React.FC<{
  id: string;
  headingId?: string;
  theme: ModuleThemeKey;
  moduleTag: string;
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}> = ({ id, headingId, theme, moduleTag, title, subtitle, rightSlot, children }) => {
  const palette = MODULE_THEMES[theme];
  return (
    <section
      id={id}
      className={`scroll-mt-24 rounded-[20px] border border-[#E2E8F0] shadow-[0_8px_28px_rgba(15,23,42,0.05)] overflow-hidden bg-gradient-to-b ${palette.topWash} via-white via-[140px] to-white`}
    >
      <div className={`h-1 w-full ${palette.topBar}`} />
      <div className="p-6 sm:p-8 space-y-6">
        <SectionHeading
          id={headingId}
          moduleTag={moduleTag}
          title={title}
          subtitle={subtitle}
          rightSlot={rightSlot}
          barClass={palette.leftBar}
          tagClass={palette.tagText}
        />
        {children}
      </div>
    </section>
  );
};

const SliceEmptyState: React.FC<{
  sliceTitle: string;
  sectionLabel: string;
  reason?: string;
  onReset: () => void;
}> = ({ sliceTitle, sectionLabel, reason, onReset }) => (
  <div className="bg-white border border-dashed border-[#CBD5E1] rounded-[14px] px-6 py-10 text-center space-y-3">
    <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-slate-100 text-slate-400">
      <FilterX className="w-5 h-5" />
    </div>
    <div className="space-y-1">
      <div className="text-sm font-bold text-[#0B1732]">
        当前筛选条件（{sliceTitle}）下暂无「{sectionLabel}」数据与结论
      </div>
      <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
        {reason ??
          '本批次在该筛选切片下未捕获到有效回答样本，按数据诚实原则留空展示，不混用其他平台或全量汇总数据。'}
      </p>
    </div>
    <button
      type="button"
      onClick={onReset}
      className="no-print inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#1D56D8] hover:bg-blue-50 border border-blue-200 rounded-lg cursor-pointer"
    >
      <RotateCcw className="w-3.5 h-3.5" />
      重置筛选查看全量数据
    </button>
  </div>
);

export const ReportModulesRenderer: React.FC<ReportModulesRendererProps> = ({
  report,
  batch,
  snapshot,
  editable = false,
  onUpdateDomainConclusion,
  onUpdateServiceDelivery,
  onUpdateOptimizationFocusItems,
}) => {
  const [selectedEvidence, setSelectedEvidence] = useState<RawAnswerEvidence | null>(null);
  const [platformFilter, setPlatformFilter] = useState<string>('ALL');
  const [keywordFilter, setKeywordFilter] = useState<string>('ALL');
  const [questionSearch, setQuestionSearch] = useState<string>('');
  const [sentimentFilter, setSentimentFilter] = useState<'ALL' | '正面' | '负面'>('ALL');
  const [showMetricDefs, setShowMetricDefs] = useState(true);
  const [focusPriorityFilter, setFocusPriorityFilter] = useState<'ALL' | 'P0' | 'P1' | 'P2'>('ALL');
  const [focusDomainFilter, setFocusDomainFilter] = useState<string>('ALL');

  const isEnabled = (moduleId: string) => snapshot.enabledModuleIds.includes(moduleId);
  const m = batch.overviewMetrics;
  const tierMeta = REPORT_TIER_META[report.tier];
  const isOpsEditable = editable && report.tier === 'OPS_DEEP';
  const isFiltered = platformFilter !== 'ALL' || keywordFilter !== 'ALL';

  const resetFilters = () => {
    setPlatformFilter('ALL');
    setKeywordFilter('ALL');
    setFocusPriorityFilter('ALL');
    setFocusDomainFilter('ALL');
  };

  // Map questionId -> QuestionItem so every evidence strictly links back to its keywords & question
  const questionByIdMap = useMemo(() => {
    const map = new Map<string, QuestionItem>();
    batch.questions.forEach((q) => map.set(q.id, q));
    return map;
  }, [batch.questions]);

  // Deduplicated keyword list strictly derived from batch.questions
  const availableKeywords = useMemo(() => {
    const countMap = new Map<string, number>();
    batch.questions.forEach((q) => {
      const seenInQ = new Set<string>();
      q.keywords.forEach((rawKw) => {
        const kw = rawKw.trim();
        if (!kw || seenInQ.has(kw)) return;
        seenInQ.add(kw);
        countMap.set(kw, (countMap.get(kw) ?? 0) + 1);
      });
    });
    return Array.from(countMap.entries())
      .map(([keyword, questionCount]) => ({ keyword, questionCount }))
      .sort((a, b) => b.questionCount - a.questionCount || a.keyword.localeCompare(b.keyword));
  }, [batch.questions]);

  // Full dropdown options including standard overseas platforms (marking uncollected ones)
  const platformFilterOptions = useMemo(() => {
    const map = new Map<string, PlatformMetricItem>();
    batch.platformMetrics.forEach((p) => map.set(p.platform, p));
    const list: Array<{ id: string; label: string; collected: boolean; sampleCount: number }> = [];
    const seen = new Set<string>();
    for (const std of STANDARD_PLATFORMS) {
      const found = map.get(std.id);
      seen.add(std.id);
      list.push({
        id: std.id,
        label: found ? found.platformLabel : std.label,
        collected: Boolean(found && found.sampleCount > 0),
        sampleCount: found?.sampleCount ?? 0,
      });
    }
    batch.platformMetrics.forEach((p) => {
      if (!seen.has(p.platform)) {
        list.push({
          id: p.platform,
          label: p.platformLabel,
          collected: p.sampleCount > 0,
          sampleCount: p.sampleCount,
        });
      }
    });
    return list;
  }, [batch.platformMetrics]);

  const activePlatformLabel = useMemo(() => {
    if (platformFilter === 'ALL') return '全部引擎';
    return platformFilterOptions.find((o) => o.id === platformFilter)?.label ?? platformFilter;
  }, [platformFilter, platformFilterOptions]);

  const activeSliceTitle = useMemo(() => {
    if (!isFiltered) {
      const names = batch.platformMetrics.map((p) => p.platformLabel).join(' / ');
      return `${batch.market}/${batch.language} · ${names || '全部海外引擎'}`;
    }
    const parts: string[] = [];
    if (platformFilter !== 'ALL') parts.push(activePlatformLabel);
    if (keywordFilter !== 'ALL') parts.push(`关键词「${keywordFilter}」`);
    return parts.join(' × ');
  }, [isFiltered, batch.market, batch.language, batch.platformMetrics, platformFilter, activePlatformLabel, keywordFilter]);

  const activePlatformMetric = useMemo(() => {
    if (platformFilter === 'ALL') return null;
    return batch.platformMetrics.find((p) => p.platform === platformFilter) ?? null;
  }, [batch.platformMetrics, platformFilter]);

  // STRICT filtered raw evidences by Platform × Keyword (NEVER falls back to full batch!)
  const filteredEvidences = useMemo(() => {
    return batch.evidences.filter((ev) => {
      if (platformFilter !== 'ALL' && ev.platform !== platformFilter) return false;
      if (keywordFilter !== 'ALL') {
        const linkedQ = questionByIdMap.get(ev.questionId);
        if (!linkedQ || !linkedQ.keywords.some((kw) => kw.trim() === keywordFilter)) return false;
      }
      return true;
    });
  }, [batch.evidences, platformFilter, keywordFilter, questionByIdMap]);

  const mentionedFilteredEvidences = useMemo(
    () => filteredEvidences.filter((ev) => ev.isMentioned === 1),
    [filteredEvidences],
  );

  // Average sentimentScore computed strictly from mentioned evidences (60 + pos*8 - neg*12)
  const sliceAvgSentimentScore = useMemo(() => {
    const scored = mentionedFilteredEvidences.filter((e) => e.sentimentScore !== null);
    if (scored.length === 0) return null;
    return Math.round(scored.reduce((s, e) => s + (e.sentimentScore ?? 0), 0) / scored.length);
  }, [mentionedFilteredEvidences]);

  // Does this filter slice actually have data?
  const sliceHasData = useMemo(() => {
    if (!isFiltered) return true;
    if (platformFilter !== 'ALL' && !activePlatformMetric) return false;
    return filteredEvidences.length > 0;
  }, [isFiltered, platformFilter, activePlatformMetric, filteredEvidences.length]);

  // Rank distribution rates strictly from top1/top3/top5 flags
  const sliceRankRates = useMemo(() => {
    if (!isFiltered) {
      return {
        top1Rate: m.top1Rate,
        top3Rate: m.top3Rate,
        top5Rate: m.top5Rate,
        totalCalls: batch.totalPlannedCalls,
      };
    }
    if (filteredEvidences.length === 0) {
      return { top1Rate: 0, top3Rate: 0, top5Rate: 0, totalCalls: 0 };
    }
    const n = filteredEvidences.length;
    const top1 = Math.round((filteredEvidences.filter((e) => e.top1 === 1).length / n) * 100);
    const top3 = Math.round((filteredEvidences.filter((e) => e.top3 === 1).length / n) * 100);
    const top5 = Math.round((filteredEvidences.filter((e) => e.top5 === 1).length / n) * 100);
    const totalCalls =
      platformFilter !== 'ALL' && keywordFilter === 'ALL' && activePlatformMetric
        ? activePlatformMetric.sampleCount
        : n;
    return { top1Rate: top1, top3Rate: top3, top5Rate: top5, totalCalls };
  }, [
    isFiltered,
    m.top1Rate,
    m.top3Rate,
    m.top5Rate,
    batch.totalPlannedCalls,
    filteredEvidences,
    platformFilter,
    keywordFilter,
    activePlatformMetric,
  ]);

  // Strictly-scoped KPIs (zero fabricated metrics)
  const displayKpis = useMemo(() => {
    if (!isFiltered) {
      return {
        hasData: true,
        mentionRate: m.mentionRate,
        recommendRate: m.recommendRate,
        avgRank: m.avgRank,
        officialCitationRate: m.officialCitationRate,
        sov: m.sov,
        top1Rate: m.top1Rate,
        top3Rate: m.top3Rate,
        top5Rate: m.top5Rate,
        factAccuracyRate: m.factAccuracyRate,
        avgSentimentScore: sliceAvgSentimentScore,
        validAnswerRate: batch.validAnswerRate,
        sampleCount: batch.totalPlannedCalls,
        sliceLabel: activeSliceTitle,
      };
    }

    if (!sliceHasData) {
      return {
        hasData: false,
        mentionRate: 0,
        recommendRate: 0,
        avgRank: null as number | null,
        officialCitationRate: 0,
        sov: 0,
        top1Rate: 0,
        top3Rate: 0,
        top5Rate: 0,
        factAccuracyRate: null as number | null,
        avgSentimentScore: null as number | null,
        validAnswerRate: 0,
        sampleCount: 0,
        sliceLabel: `${activeSliceTitle} · 0 条匹配样本`,
      };
    }

    const n = filteredEvidences.length;
    const evMention = Math.round((filteredEvidences.filter((e) => e.isMentioned === 1).length / n) * 100);
    const recDenom = filteredEvidences.filter((e) => e.isInRecommendDenominator === 1);
    const evRecommend =
      recDenom.length > 0
        ? Math.round((recDenom.filter((e) => e.recommendTendency === 1).length / recDenom.length) * 100)
        : 0;
    const evOfficial = Math.round((filteredEvidences.filter((e) => e.isOfficialCited === 1).length / n) * 100);
    const ranked = filteredEvidences.filter((e) => e.hasRank === 1 && e.brandRank !== null);
    const evAvgRank =
      ranked.length > 0
        ? Number((ranked.reduce((s, e) => s + (e.brandRank ?? 0), 0) / ranked.length).toFixed(1))
        : null;

    // Fact accuracy rate strictly from factStatus (1 vs -1) when KB is enabled
    let sliceFactAcc: number | null = null;
    if (m.factAccuracyRate !== null && report.tier === 'OPS_DEEP') {
      const verifiable = filteredEvidences.filter((e) => e.factStatus === 1 || e.factStatus === -1);
      if (verifiable.length > 0) {
        sliceFactAcc = Math.round(
          (verifiable.filter((e) => e.factStatus === 1).length / verifiable.length) * 100,
        );
      }
    }

    if (platformFilter !== 'ALL' && keywordFilter === 'ALL' && activePlatformMetric) {
      const sovFactor = m.mentionRate > 0 ? activePlatformMetric.mentionRate / m.mentionRate : 0;
      const sliceSov = Math.min(100, Math.round(m.sov * sovFactor));
      const linkedQCount = new Set(filteredEvidences.map((e) => e.questionId)).size;
      const linkedPersonaCount = new Set(filteredEvidences.map((e) => e.persona)).size;
      return {
        hasData: true,
        mentionRate: activePlatformMetric.mentionRate,
        recommendRate: activePlatformMetric.recommendRate,
        avgRank: activePlatformMetric.avgRank,
        officialCitationRate: activePlatformMetric.officialCitationRate,
        sov: sliceSov,
        top1Rate: sliceRankRates.top1Rate,
        top3Rate: sliceRankRates.top3Rate,
        top5Rate: sliceRankRates.top5Rate,
        factAccuracyRate: sliceFactAcc,
        avgSentimentScore: sliceAvgSentimentScore,
        validAnswerRate: batch.validAnswerRate,
        sampleCount: activePlatformMetric.sampleCount,
        sliceLabel: `${activePlatformMetric.platformLabel} · 关联 ${linkedQCount} 题 / ${linkedPersonaCount} 类人设（采样 ${activePlatformMetric.sampleCount} 次）`,
      };
    }

    const sovFactor = m.mentionRate > 0 ? evMention / m.mentionRate : 0;
    const sliceSov = Math.min(100, Math.round(m.sov * sovFactor));
    const linkedQCount = new Set(filteredEvidences.map((e) => e.questionId)).size;
    const linkedPersonaCount = new Set(filteredEvidences.map((e) => e.persona)).size;
    return {
      hasData: true,
      mentionRate: evMention,
      recommendRate: evRecommend,
      avgRank: evAvgRank,
      officialCitationRate: evOfficial,
      sov: sliceSov,
      top1Rate: sliceRankRates.top1Rate,
      top3Rate: sliceRankRates.top3Rate,
      top5Rate: sliceRankRates.top5Rate,
      factAccuracyRate: sliceFactAcc,
      avgSentimentScore: sliceAvgSentimentScore,
      validAnswerRate: 100,
      sampleCount: n,
      sliceLabel: `${activeSliceTitle} · 关联 ${linkedQCount} 题 / ${linkedPersonaCount} 类人设（明细 ${n} 条）`,
    };
  }, [
    isFiltered,
    sliceHasData,
    m,
    report.tier,
    batch.validAnswerRate,
    batch.totalPlannedCalls,
    activeSliceTitle,
    filteredEvidences,
    platformFilter,
    keywordFilter,
    activePlatformMetric,
    sliceRankRates,
    sliceAvgSentimentScore,
  ]);

  // STRICT filtered platform cards & chart
  const filteredPlatformMetrics = useMemo<PlatformMetricItem[]>(() => {
    if (!isFiltered) return batch.platformMetrics;
    if (!sliceHasData) return [];

    if (platformFilter !== 'ALL' && keywordFilter === 'ALL') {
      return activePlatformMetric ? [activePlatformMetric] : [];
    }

    const grouped = new Map<string, RawAnswerEvidence[]>();
    filteredEvidences.forEach((ev) => {
      const arr = grouped.get(ev.platform) ?? [];
      arr.push(ev);
      grouped.set(ev.platform, arr);
    });

    const result: PlatformMetricItem[] = [];
    batch.platformMetrics.forEach((pm) => {
      if (platformFilter !== 'ALL' && pm.platform !== platformFilter) return;
      const list = grouped.get(pm.platform);
      if (!list || list.length === 0) return;
      const n = list.length;
      const recDenom = list.filter((e) => e.isInRecommendDenominator === 1);
      const ranked = list.filter((e) => e.hasRank === 1 && e.brandRank !== null);
      result.push({
        platform: pm.platform,
        platformLabel: pm.platformLabel,
        mentionRate: Math.round((list.filter((e) => e.isMentioned === 1).length / n) * 100),
        recommendRate:
          recDenom.length > 0
            ? Math.round((recDenom.filter((e) => e.recommendTendency === 1).length / recDenom.length) * 100)
            : 0,
        avgRank:
          ranked.length > 0
            ? Number((ranked.reduce((s, e) => s + (e.brandRank ?? 0), 0) / ranked.length).toFixed(1))
            : null,
        officialCitationRate: Math.round((list.filter((e) => e.isOfficialCited === 1).length / n) * 100),
        sampleCount: n,
      });
    });
    return result;
  }, [isFiltered, sliceHasData, batch.platformMetrics, platformFilter, keywordFilter, activePlatformMetric, filteredEvidences]);

  // STRICT filtered persona metrics: shows ALL buyer personas linked under the selected Platform × Keyword
  const filteredPersonaMetrics = useMemo<PersonaMetricItem[]>(() => {
    if (!isFiltered) return batch.personaMetrics;
    if (!sliceHasData) return [];

    const grouped = new Map<string, RawAnswerEvidence[]>();
    filteredEvidences.forEach((ev) => {
      const arr = grouped.get(ev.persona) ?? [];
      arr.push(ev);
      grouped.set(ev.persona, arr);
    });

    return batch.personaMetrics
      .filter((p) => grouped.has(p.persona))
      .map((p) => {
        const list = grouped.get(p.persona)!;
        const n = list.length;
        const recDenom = list.filter((e) => e.isInRecommendDenominator === 1);
        const ranked = list.filter((e) => e.hasRank === 1 && e.brandRank !== null);
        const mentionRate = Math.round((list.filter((e) => e.isMentioned === 1).length / n) * 100);
        const recommendRate =
          recDenom.length > 0
            ? Math.round((recDenom.filter((e) => e.recommendTendency === 1).length / recDenom.length) * 100)
            : 0;
        const avgRank =
          ranked.length > 0
            ? Number((ranked.reduce((s, e) => s + (e.brandRank ?? 0), 0) / ranked.length).toFixed(1))
            : null;
        return {
          ...p,
          questionCount: new Set(list.map((e) => e.questionId)).size,
          mentionRate,
          recommendRate,
          avgRank,
          sufficientData: true,
          gapSummary:
            mentionRate === 0
              ? `在「${activeSliceTitle}」范围下该采购角色未命中本品（isMentioned=0），需补强对应关键词与场景的外部权威背书。`
              : recommendRate < mentionRate
              ? `在「${activeSliceTitle}」范围下已获提及但推荐转化偏低，需针对该角色关切补充结构化证据与案例。`
              : `在「${activeSliceTitle}」范围下获得明确推荐（平均位次 ${avgRank ? `#${avgRank}` : '无位次'}），可作为核心标杆场景巩固。`,
        };
      });
  }, [isFiltered, sliceHasData, batch.personaMetrics, filteredEvidences, activeSliceTitle]);

  const purchaseStageBreakdown = useMemo(() => {
    const stageOrder = ['认知探索', '方案评估', '供应商筛选', '采购决策'] as const;
    return stageOrder.map((stage) => {
      const items = filteredPersonaMetrics.filter((p) => p.dominantStage === stage && p.sufficientData);
      if (!items.length) {
        return { stage, count: 0, mentionRate: null, recommendRate: null };
      }
      const avgMention = Math.round(items.reduce((s, x) => s + x.mentionRate, 0) / items.length);
      const avgRecommend = Math.round(items.reduce((s, x) => s + x.recommendRate, 0) / items.length);
      return { stage, count: items.length, mentionRate: avgMention, recommendRate: avgRecommend };
    });
  }, [filteredPersonaMetrics]);

  // STRICT filtered questions by Platform × Keyword × inline search
  const filteredQuestions = useMemo(() => {
    if (isFiltered && !sliceHasData) return [];
    const q = questionSearch.trim().toLowerCase();
    const allowedQIds =
      platformFilter !== 'ALL' ? new Set(filteredEvidences.map((ev) => ev.questionId)) : null;

    return batch.questions.filter((item) => {
      if (keywordFilter !== 'ALL' && !item.keywords.some((kw) => kw.trim() === keywordFilter)) {
        return false;
      }
      if (allowedQIds && !allowedQIds.has(item.id)) return false;
      if (!q) return true;
      return (
        item.text.toLowerCase().includes(q) ||
        item.keywords.some((kw) => kw.toLowerCase().includes(q)) ||
        item.persona.toLowerCase().includes(q)
      );
    });
  }, [isFiltered, sliceHasData, batch.questions, keywordFilter, platformFilter, filteredEvidences, questionSearch]);

  // All linked questions & keywords strictly under the active Platform × Keyword scope (independent of Module 6 search box)
  const sliceLinkedQuestions = useMemo(() => {
    if (!sliceHasData) return [];
    const linkedIds = new Set(filteredEvidences.map((ev) => ev.questionId));
    return batch.questions.filter((q) => linkedIds.has(q.id));
  }, [sliceHasData, filteredEvidences, batch.questions]);

  const sliceLinkedKeywords = useMemo(() => {
    const set = new Set<string>();
    sliceLinkedQuestions.forEach((q) => {
      q.keywords.forEach((kw) => {
        const clean = kw.trim();
        if (clean) set.add(clean);
      });
    });
    return Array.from(set);
  }, [sliceLinkedQuestions]);

  // STRICT filtered source domains
  const filteredSourceDomains = useMemo<SourceDomainMetricItem[]>(() => {
    if (!isFiltered) return batch.sourceDomains;
    if (!sliceHasData) return [];

    const domainHits = new Map<string, { count: number; brandHits: number; compHits: number; sampleQ: string }>();
    filteredEvidences.forEach((ev) => {
      if (ev.isCitable !== 1) return;
      ev.citedDomains.forEach((domain) => {
        const cur = domainHits.get(domain) ?? { count: 0, brandHits: 0, compHits: 0, sampleQ: ev.questionText };
        cur.count += 1;
        if (ev.isMentioned === 1) cur.brandHits += 1;
        else cur.compHits += 1;
        domainHits.set(domain, cur);
      });
    });

    const knownMap = new Map(batch.sourceDomains.map((d) => [d.domain, d]));
    const rows: SourceDomainMetricItem[] = [];
    domainHits.forEach((stat, domain) => {
      const known = knownMap.get(domain);
      const brandShare = Math.round((stat.brandHits / stat.count) * 100);
      rows.push({
        domain,
        category: known?.category ?? '行业媒体',
        citationCount: stat.count,
        brandShare: known ? known.brandShare : brandShare,
        competitorShare: known ? known.competitorShare : Math.max(0, 100 - brandShare),
        samplePageUrl: known?.samplePageUrl ?? `https://${domain}`,
        sampleQuestionText: stat.sampleQ,
      });
    });
    return rows.sort((a, b) => b.citationCount - a.citationCount);
  }, [isFiltered, sliceHasData, batch.sourceDomains, filteredEvidences]);

  // STRICT filtered sentiment keywords directly from positiveKeywords & negativeKeywords (pos_type / neg_type)
  const filteredSentimentKeywords = useMemo<SentimentKeywordStat[]>(() => {
    if (!isFiltered) {
      return batch.sentimentKeywords.filter(
        (k) => sentimentFilter === 'ALL' || k.polarity === sentimentFilter,
      );
    }
    if (!sliceHasData || mentionedFilteredEvidences.length === 0) return [];

    const knownMap = new Map(batch.sentimentKeywords.map((k) => [k.keyword, k]));
    const kwMap = new Map<string, SentimentKeywordStat>();

    mentionedFilteredEvidences.forEach((ev) => {
      const posTypeKeys = ev.pos_type ? Object.keys(ev.pos_type) : [];
      const negTypeKeys = ev.neg_type ? Object.keys(ev.neg_type) : [];

      if (ev.positiveKeywords && (sentimentFilter === 'ALL' || sentimentFilter === '正面')) {
        ev.positiveKeywords.forEach((kwText, idx) => {
          const known = knownMap.get(kwText);
          const typeLabel = known?.sentimentType ?? posTypeKeys[idx % Math.max(1, posTypeKeys.length)] ?? '正面语义认可';
          const existing = kwMap.get(`pos:${kwText}`);
          if (existing) {
            existing.hitCount += 1;
            if (!existing.relatedQuestionIds.includes(ev.questionId)) {
              existing.relatedQuestionIds.push(ev.questionId);
            }
          } else {
            kwMap.set(`pos:${kwText}`, {
              keyword: kwText,
              polarity: '正面',
              hitCount: 1,
              sentimentType: typeLabel,
              relatedQuestionIds: [ev.questionId],
              sampleAnswerId: ev.id,
            });
          }
        });
      }

      if (ev.negativeKeywords && (sentimentFilter === 'ALL' || sentimentFilter === '负面')) {
        ev.negativeKeywords.forEach((kwText, idx) => {
          const known = knownMap.get(kwText);
          const typeLabel = known?.sentimentType ?? negTypeKeys[idx % Math.max(1, negTypeKeys.length)] ?? '负面风险反馈';
          const existing = kwMap.get(`neg:${kwText}`);
          if (existing) {
            existing.hitCount += 1;
            if (!existing.relatedQuestionIds.includes(ev.questionId)) {
              existing.relatedQuestionIds.push(ev.questionId);
            }
          } else {
            kwMap.set(`neg:${kwText}`, {
              keyword: kwText,
              polarity: '负面',
              hitCount: 1,
              sentimentType: typeLabel,
              relatedQuestionIds: [ev.questionId],
              sampleAnswerId: ev.id,
            });
          }
        });
      }
    });

    return Array.from(kwMap.values()).sort((a, b) => b.hitCount - a.hitCount);
  }, [isFiltered, sliceHasData, mentionedFilteredEvidences, batch.sentimentKeywords, sentimentFilter]);

  // STRICT filtered fact-check evidences (only isMentioned === 1 where factStatus !== null)
  const filteredFactCheckEvidences = useMemo(
    () => filteredEvidences.filter((ev) => ev.isMentioned === 1 && ev.factStatus !== null),
    [filteredEvidences],
  );

  // STRICT filtered competitor metrics
  const filteredCompetitorMetrics = useMemo<CompetitorMetricItem[]>(() => {
    if (!isFiltered) return batch.competitorMetrics;
    if (!sliceHasData) return [];

    return batch.competitorMetrics.map((c) => {
      if (!c.isSelf) return c;
      return {
        ...c,
        mentionRate: displayKpis.mentionRate,
        recommendRate: displayKpis.recommendRate,
        sov: displayKpis.sov,
        avgRank: displayKpis.avgRank ?? 0,
        officialCitationRate: displayKpis.officialCitationRate,
      };
    });
  }, [isFiltered, sliceHasData, batch.competitorMetrics, displayKpis]);

  const radarAxes = useMemo(
    () => [
      { label: '品牌提及率', value: displayKpis.mentionRate, display: `${displayKpis.mentionRate}%` },
      { label: '品牌推荐率', value: displayKpis.recommendRate, display: `${displayKpis.recommendRate}%` },
      { label: '相对声量 SOV', value: displayKpis.sov, display: `${displayKpis.sov}%` },
      {
        label: '官网引用率',
        value: displayKpis.officialCitationRate,
        display: `${displayKpis.officialCitationRate}%`,
      },
      { label: 'Top3 排位', value: displayKpis.top3Rate, display: `${displayKpis.top3Rate}%` },
      {
        label:
          displayKpis.avgSentimentScore !== null
            ? '舆情打分'
            : displayKpis.factAccuracyRate !== null
            ? '事实正确率'
            : '回答有效率',
        value:
          displayKpis.avgSentimentScore ??
          displayKpis.factAccuracyRate ??
          displayKpis.validAnswerRate,
        display:
          displayKpis.avgSentimentScore !== null
            ? `${displayKpis.avgSentimentScore}分`
            : `${displayKpis.factAccuracyRate ?? displayKpis.validAnswerRate}%`,
      },
    ],
    [displayKpis],
  );

  const competitorInsights = useMemo(() => {
    if (!filteredCompetitorMetrics.length) return null;
    const self = filteredCompetitorMetrics.find((c) => c.isSelf);
    const others = filteredCompetitorMetrics.filter((c) => !c.isSelf);
    if (!self || !others.length) return null;
    const leader = [...others].sort((a, b) => b.mentionRate - a.mentionRate)[0];
    const avgCompMention = Math.round(
      others.reduce((s, c) => s + c.mentionRate, 0) / others.length,
    );
    const avgCompCitation = Math.round(
      others.reduce((s, c) => s + c.officialCitationRate, 0) / others.length,
    );
    const rankSorted = [...filteredCompetitorMetrics].sort((a, b) => b.sov - a.sov);
    const sovRank = rankSorted.findIndex((c) => c.isSelf) + 1;
    const scopePrefix = isFiltered ? `在「${activeSliceTitle}」切片下，` : '';

    const strengths: string[] = [
      `${scopePrefix}${self.name} 获得 ${self.sov}% 相对声量（SOV），在 ${filteredCompetitorMetrics.length} 个监测品牌中位列第 ${sovRank} 位。`,
      self.mentionRate >= avgCompMention
        ? `当前切片品牌提及率（${self.mentionRate}%）高于竞品均值（${avgCompMention}%），已建立稳定的核心曝光基础。`
        : self.avgRank > 0
        ? `当前切片平均推荐位次为 #${self.avgRank}，推荐率达 ${self.recommendRate}%，在细分场景具备明确切入点。`
        : `当前切片下尚未进入核心推荐榜单，可优先围绕高热场景建立首批对比评测内容。`,
    ];

    const gaps: string[] = [
      leader && leader.mentionRate > self.mentionRate
        ? `距离头部竞品 ${leader.name}（批次提及率 ${leader.mentionRate}%、SOV ${leader.sov}%）尚有 ${(leader.mentionRate - self.mentionRate).toFixed(1)} 个百分点曝光差距。`
        : `当前切片曝光已领跑竞品均值，需持续巩固外部高权重行业媒体背书防止反超。`,
      self.officialCitationRate < avgCompCitation
        ? `官网直接引用率（${self.officialCitationRate}%）低于竞品均值（${avgCompCitation}%），亟需针对本切片提问强化官网结构化问答与参数页。`
        : `官网直接引用率达 ${self.officialCitationRate}%，建议继续向高权重第三方行业媒体与评测目录拓展引用来源。`,
    ];

    return { strengths, gaps };
  }, [filteredCompetitorMetrics, isFiltered, activeSliceTitle]);

  // Comprehensive multi-dimensional conclusions & recommendations strictly scoped to ALL linked keywords, questions, personas, sources & sentiment
  const sliceDynamicNarrative = useMemo(() => {
    if (!isFiltered || !sliceHasData) return null;

    const n = filteredEvidences.length;
    const posCount = mentionedFilteredEvidences.filter((e) => e.sentiment === 1).length;
    const negCount = mentionedFilteredEvidences.filter((e) => e.sentiment === -1).length;
    const neutralRecList = mentionedFilteredEvidences.filter((e) => e.recommendTendency === 0);
    const factErrList = mentionedFilteredEvidences.filter((e) => e.factStatus === -1);
    const unmentionedList = filteredEvidences.filter((e) => e.isMentioned === 0);
    const unCitedList = filteredEvidences.filter((e) => e.isOfficialCited === 0);
    const topDomains = filteredSourceDomains.slice(0, 3);
    const topDomain = topDomains[0];

    const linkedKwPreview =
      sliceLinkedKeywords.length > 0
        ? `${sliceLinkedKeywords.slice(0, 4).join('、')}${
            sliceLinkedKeywords.length > 4 ? ` 等 ${sliceLinkedKeywords.length} 个核心关键词` : ''
          }`
        : '当前关联监测词';
    const linkedPlatformNames = filteredPlatformMetrics.map((p) => p.platformLabel).join('、') || activePlatformLabel;
    const linkedPersonaNames = filteredPersonaMetrics.map((p) => p.persona);
    const sortedPersonas = [...filteredPersonaMetrics].sort(
      (a, b) => b.recommendRate - a.recommendRate || b.mentionRate - a.mentionRate,
    );
    const bestPersona = sortedPersonas[0];
    const weakestPersona = sortedPersonas[sortedPersonas.length - 1];

    const selfComp = filteredCompetitorMetrics.find((c) => c.isSelf);
    const topRival = filteredCompetitorMetrics
      .filter((c) => !c.isSelf)
      .sort((a, b) => b.mentionRate - a.mentionRate)[0];

    const posKwSample = filteredSentimentKeywords
      .filter((k) => k.polarity === '正面')
      .slice(0, 3)
      .map((k) => k.keyword)
      .join('、');
    const negKwSample = filteredSentimentKeywords
      .filter((k) => k.polarity === '负面')
      .slice(0, 3)
      .map((k) => k.keyword)
      .join('、');

    // Rich, comprehensive multi-paragraph executive summary covering Platform × Keywords × Questions × Personas × Competitors
    const summaryLines: string[] = [
      `1. 联动监测全景：在「${activeSliceTitle}」范围下，本报告已完整联动 ${linkedPlatformNames} 下的 ${sliceLinkedQuestions.length} 道监测问题、${sliceLinkedKeywords.length} 个关联关键词（${linkedKwPreview}）及 ${linkedPersonaNames.length} 类采购角色（${linkedPersonaNames.join('、') || '暂无'}），对应采样规模 ${displayKpis.sampleCount} 次（原始回答明细 ${n} 条）。`,
      `2. 核心指标与竞品站位：${batch.brandName} 综合品牌提及率达 ${displayKpis.mentionRate}%、AI 推荐率 ${displayKpis.recommendRate}%、Top3 占比 ${displayKpis.top3Rate}%、官网直接引用率 ${displayKpis.officialCitationRate}%，平均推荐位次 ${displayKpis.avgRank !== null ? `#${displayKpis.avgRank}` : '暂无明确位次'}${
        selfComp && topRival
          ? `；相对声量（SOV）为 ${selfComp.sov}%，与头部竞品 ${topRival.name}（批次提及率 ${topRival.mentionRate}%）对比处于${
              selfComp.mentionRate >= topRival.mentionRate ? '领跑态势' : '追赶窗口期'
            }。`
          : '。'
      }`,
      bestPersona
        ? weakestPersona && weakestPersona.persona !== bestPersona.persona
          ? `3. 人设与问题分化：在已关联的 ${linkedPersonaNames.length} 类买家人设中，「${bestPersona.persona}」表现最优（提及 ${bestPersona.mentionRate}% / 推荐 ${bestPersona.recommendRate}%），而「${weakestPersona.persona}」为当前薄弱环节（提及 ${weakestPersona.mentionRate}% / 推荐 ${weakestPersona.recommendRate}%），不同采购角色与问题场景之间存在明显转化落差。`
          : `3. 人设与场景表现：当前范围内主要聚焦「${bestPersona.persona}」决策场景（关联 ${bestPersona.questionCount} 题），品牌提及率 ${bestPersona.mentionRate}%、推荐率 ${bestPersona.recommendRate}%${
              displayKpis.avgSentimentScore !== null ? `，舆情打分均值 ${displayKpis.avgSentimentScore} 分` : ''
            }。`
        : '',
    ].filter(Boolean);

    // Comprehensive 4-dimension root-cause attribution
    const attributionLines: string[] = [];

    // 1) Keyword & question exposure gaps
    if (unmentionedList.length > 0) {
      const sampleEv = unmentionedList[0];
      const sampleQ = questionByIdMap.get(sampleEv.questionId);
      const sampleKws = sampleQ?.keywords.slice(0, 2).join(' / ');
      attributionLines.push(
        `① 关键词与问题盲区：在关联的 ${n} 条回答明细中，有 ${unmentionedList.length} 条未提及本品（isMentioned=0），集中在「${sampleEv.persona}」关注的「${sampleKws || sampleEv.questionText}」等提问方向，反映对应细分词与业务场景下公开对比依据及本地化背书不足。`,
      );
    } else if (neutralRecList.length > 0) {
      const sampleEv = neutralRecList[0];
      const sampleQ = questionByIdMap.get(sampleEv.questionId);
      attributionLines.push(
        `① 提及转推荐瓶颈：本范围内品牌均获提及，但有 ${neutralRecList.length} 条回答推荐倾向停留在中性（recommendTendency=0，如「${sampleEv.persona}」涉及「${sampleQ?.keywords[0] ?? '核心选型'}」的问题），核心原因为缺少可量化交付 SLA、认证或 TCO 对比证据。`,
      );
    } else {
      attributionLines.push(
        `① 关键词与问题覆盖稳健：当前范围内关联的 ${sliceLinkedQuestions.length} 道问题与 ${sliceLinkedKeywords.length} 个关键词均已实现有效提及与正向推荐，核心选型入口覆盖完整。`,
      );
    }

    // 2) Source authority & official citation
    if (topDomains.length > 0) {
      const domainListStr = topDomains.map((d) => `${d.domain}（${d.citationCount}次）`).join('、');
      attributionLines.push(
        unCitedList.length > 0 && displayKpis.officialCitationRate < 55
          ? `② 信源结构与官网权威度：当前官网直接引用率偏低（${displayKpis.officialCitationRate}%），AI 回答主要依赖 ${domainListStr} 等外部信源构建认知，官网产品参数页与 FAQ 结构化引用承接不足。`
          : `② 信源结构稳固：官网直接引用率达 ${displayKpis.officialCitationRate}%，并与 ${domainListStr} 等高频信源共同构成支撑，建议持续同步最新版本参数与案例。`,
      );
    }

    // 3) Sentiment & fact verification
    if (factErrList.length > 0) {
      attributionLines.push(
        `③ 舆情与事实风险：检出 ${factErrList.length} 条事实核验异常（${factErrList[0].factSubStatus ?? 'conflict/outdated'}：${factErrList[0].factReason ?? '存在与官方最新口径不符的信息'}），${
          negKwSample ? `同时命中负面语义词「${negKwSample}」` : '直接拉低推荐置信度'
        }，需列为首轮纠偏重点。`,
      );
    } else if (mentionedFilteredEvidences.length > 0) {
      attributionLines.push(
        `③ 舆情口碑与事实核验：已提及样本中正面 ${posCount} 条、负面 ${negCount} 条，平均 sentimentScore 为 ${displayKpis.avgSentimentScore ?? '—'} 分${
          posKwSample ? `（正向标签聚焦「${posKwSample}」` : ''
        }${negKwSample ? `，负面关注点集中在「${negKwSample}」` : ''}${
          posKwSample || negKwSample ? '）' : ''
        }，暂未发现事实冲突错误。`,
      );
    }

    const overviewNote = `在「${activeSliceTitle}」范围下，关联 ${sliceLinkedQuestions.length} 道监测问题、${sliceLinkedKeywords.length} 个关键词及 ${linkedPersonaNames.length} 类买家人设：综合提及率 ${displayKpis.mentionRate}%、推荐率 ${displayKpis.recommendRate}%、Top3 占比 ${displayKpis.top3Rate}%、官网引用率 ${displayKpis.officialCitationRate}%。如需查看整批全量基准结论，可点击顶部「重置筛选」。`;

    const platformPersonaNote = `当前范围联动覆盖 ${linkedPlatformNames} 与 ${filteredPersonaMetrics.length} 类采购角色（涉及 ${sliceLinkedQuestions.length} 题 / ${sliceLinkedKeywords.length} 个核心关键词）：${
      filteredPersonaMetrics.length > 0
        ? filteredPersonaMetrics
            .map(
              (p) =>
                `${p.persona}（${p.questionCount}题 · 提及 ${p.mentionRate}% / 推荐 ${p.recommendRate}%${
                  p.avgRank !== null ? ` / 均位 #${p.avgRank}` : ''
                }）`,
            )
            .join('；')
        : '暂无匹配人设样本'
    }。`;

    const sentimentNote =
      mentionedFilteredEvidences.length === 0
        ? `当前筛选范围下所关联的回答均未提及本品（isMentioned=0），按算法字段口径 sentiment / sentimentScore / positiveKeywords / negativeKeywords / pos_type / neg_type / factStatus 均为 NULL。`
        : `当前范围已提及样本 ${mentionedFilteredEvidences.length} 条（关联 ${sliceLinkedQuestions.length} 题 / ${linkedPersonaNames.length} 类人设），其中正面 ${posCount} 条、负面 ${negCount} 条，平均 sentimentScore 为 ${displayKpis.avgSentimentScore ?? '—'} 分${
            posKwSample ? `，高频正向语义词为「${posKwSample}」` : ''
          }${negKwSample ? `，负面关注词为「${negKwSample}」` : ''}；${
            factErrList.length > 0
              ? `存在 ${factErrList.length} 条 factStatus=-1 事实异常（${factErrList[0].factSubStatus}），建议立即排入纠偏优先级。`
              : '暂未发现 factStatus=-1 事实错误。'
          }`;

    const nextActions: Array<{ priority: string; title: string; body: string }> = [];
    if (factErrList.length > 0) {
      const errQ = questionByIdMap.get(factErrList[0].questionId);
      nextActions.push({
        priority: 'P0 · 紧急纠偏',
        title: `修复「${activeSliceTitle}」下「${factErrList[0].persona}」相关事实偏差（${factErrList[0].factSubStatus}）`,
        body: `围绕关联关键词（${errQ?.keywords.slice(0, 2).join('、') || linkedKwPreview}）及 factReason 定位问题（${factErrList[0].factReason ?? '第三方信息过时'}），优先更新官网权威参数页并向对应第三方站点提交勘误稿件。`,
      });
    }
    if (unmentionedList.length > 0 || displayKpis.mentionRate < 60) {
      const targetEv = unmentionedList[0] ?? filteredEvidences[0];
      const targetQ = questionByIdMap.get(targetEv.questionId);
      nextActions.push({
        priority: 'P0 · 曝光补缺',
        title: `补齐「${activeSliceTitle}」下「${targetEv.persona}」核心问题可见性缺口`,
        body: `针对未提及（isMentioned=0）或排位靠后的关联关键词（${targetQ?.keywords.join('、') || linkedKwPreview}）与提问场景，在官网及行业高权重媒体补充实测对比表格、认证资质与本地化服务方案。`,
      });
    }
    if (displayKpis.officialCitationRate < 60) {
      nextActions.push({
        priority: 'P1 · 信源提权',
        title: `提升「${activeSliceTitle}」官网直接引用率与结构化信源占比`,
        body: `当前关联问题官网引用率为 ${displayKpis.officialCitationRate}%（高频外部信源：${topDomains.map((d) => d.domain).join('、') || '行业目录'}），建议在官网核心产品页部署 FAQ Schema、技术白皮书与交付 SLA 说明。`,
      });
    }
    if (negCount > 0) {
      nextActions.push({
        priority: 'P1 · 舆情优化',
        title: `化解「${activeSliceTitle}」负面语义扣分项`,
        body: `聚焦 negativeKeywords（${negKwSample || '交付与服务边界'}），每消除 1 个负面关键词可提升 sentimentScore 12 分，建议补充透明客户案例、交期承诺与合规认证依据。`,
      });
    }
    if (nextActions.length < 2) {
      nextActions.push({
        priority: 'P2 · 优势巩固',
        title: `巩固「${activeSliceTitle}」核心关键词与领先人设推荐位次`,
        body: `当前范围内关联的 ${sliceLinkedQuestions.length} 题整体表现稳健（提及 ${displayKpis.mentionRate}% / 推荐 ${displayKpis.recommendRate}%），建议持续跟踪 ${topDomain ? topDomain.domain : '核心高权信源'} 引用变化并防止竞品反超。`,
      });
    }

    return {
      summary: summaryLines.join('\n'),
      attribution: attributionLines.join('\n'),
      overviewNote,
      platformPersonaNote,
      sentimentNote,
      nextActions,
      linkedQuestionCount: sliceLinkedQuestions.length,
      linkedKeywords: sliceLinkedKeywords,
      linkedPersonas: linkedPersonaNames,
      linkedPlatforms: filteredPlatformMetrics.map((p) => p.platformLabel),
    };
  }, [
    isFiltered,
    sliceHasData,
    filteredEvidences,
    mentionedFilteredEvidences,
    filteredSourceDomains,
    filteredPlatformMetrics,
    filteredPersonaMetrics,
    filteredCompetitorMetrics,
    filteredSentimentKeywords,
    sliceLinkedQuestions,
    sliceLinkedKeywords,
    questionByIdMap,
    activePlatformLabel,
    activeSliceTitle,
    displayKpis,
    batch.brandName,
  ]);

  // Effective structured optimization focus items (editable override on snapshot -> batch default -> parsed fallback)
  const baseOptimizationFocusItems = useMemo<OptimizationFocusItem[]>(() => {
    if (snapshot.optimizationFocusItems && snapshot.optimizationFocusItems.length > 0) {
      return snapshot.optimizationFocusItems;
    }
    if (batch.optimizationFocusItems && batch.optimizationFocusItems.length > 0) {
      return batch.optimizationFocusItems;
    }
    const parsed = parseActionItems(snapshot.serviceDelivery.optimizationRecommendations);
    return parsed.map((p, idx) => ({
      id: `opt-fallback-${idx + 1}`,
      code: `GS-00${idx + 1}`,
      priority: idx === 0 ? 'P0' : idx === 1 ? 'P1' : 'P2',
      domainLabel: '品牌表现',
      problemStatement: p.title,
      agentMethod: p.body,
    }));
  }, [
    snapshot.optimizationFocusItems,
    batch.optimizationFocusItems,
    snapshot.serviceDelivery.optimizationRecommendations,
  ]);

  // STRICT filtered optimization focus cards when platformFilter or keywordFilter is active
  const visibleOptimizationFocusItems = useMemo<OptimizationFocusItem[]>(() => {
    if (!isFiltered) return baseOptimizationFocusItems;
    if (!sliceHasData) return [];

    const linkedPersonaSet = new Set(filteredEvidences.map((ev) => ev.persona));
    const kwLower = keywordFilter.toLowerCase();

    const matched = baseOptimizationFocusItems.filter((item) => {
      if (platformFilter !== 'ALL' && item.platform && item.platform !== platformFilter) {
        return false;
      }
      if (platformFilter !== 'ALL' && !item.platform) {
        return false;
      }
      if (keywordFilter !== 'ALL') {
        const personaLinked = item.persona ? linkedPersonaSet.has(item.persona) : false;
        const textLinked =
          item.problemStatement.toLowerCase().includes(kwLower) ||
          item.agentMethod.toLowerCase().includes(kwLower);
        if (!personaLinked && !textLinked) return false;
      }
      return true;
    });
    if (matched.length > 0) return matched;

    // Derive strictly from this slice's real filteredEvidences if no pre-authored focus card matched the exact combo
    if (!sliceDynamicNarrative) return [];
    const defaultPersona =
      filteredPersonaMetrics.length === 1 ? filteredPersonaMetrics[0].persona : undefined;
    return sliceDynamicNarrative.nextActions.map((act, idx) => ({
      id: `opt-slice-${idx + 1}`,
      code: `GS-00${idx + 1}`,
      priority: act.priority.startsWith('P0') ? 'P0' : act.priority.startsWith('P1') ? 'P1' : 'P2',
      domainLabel: act.priority.includes('纠偏')
        ? '舆情纠偏'
        : act.priority.includes('信源')
        ? '信源建设'
        : '品牌表现',
      platform: platformFilter !== 'ALL' ? (platformFilter as OptimizationFocusItem['platform']) : undefined,
      persona: defaultPersona,
      problemStatement: act.title,
      agentMethod: act.body,
    }));
  }, [
    isFiltered,
    sliceHasData,
    baseOptimizationFocusItems,
    platformFilter,
    keywordFilter,
    filteredEvidences,
    filteredPersonaMetrics,
    sliceDynamicNarrative,
  ]);

  // Comprehensive synthesis stats derived strictly from visibleOptimizationFocusItems (zero fabrication)
  const focusSummary = useMemo(() => {
    const total = visibleOptimizationFocusItems.length;
    const p0Items = visibleOptimizationFocusItems.filter((i) => i.priority === 'P0');
    const p1Items = visibleOptimizationFocusItems.filter((i) => i.priority === 'P1');
    const p2Items = visibleOptimizationFocusItems.filter((i) => i.priority === 'P2');

    const domainCountMap = new Map<string, number>();
    const platformSet = new Set<string>();
    const personaSet = new Set<string>();
    visibleOptimizationFocusItems.forEach((item) => {
      const domain = item.domainLabel?.trim() || '品牌表现';
      domainCountMap.set(domain, (domainCountMap.get(domain) ?? 0) + 1);
      if (item.platform) {
        const label = platformFilterOptions.find((p) => p.id === item.platform)?.label ?? item.platform;
        platformSet.add(label);
      }
      if (item.persona) {
        personaSet.add(item.persona);
      }
    });

    const domainBreakdown = Array.from(domainCountMap.entries())
      .map(([domain, count]) => ({
        domain,
        count,
        pct: total > 0 ? Math.round((count / total) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    const platforms = Array.from(platformSet);
    const personas = Array.from(personaSet);
    const topDomain = domainBreakdown[0];

    const p0Pct = total > 0 ? Math.round((p0Items.length / total) * 100) : 0;
    const p1Pct = total > 0 ? Math.round((p1Items.length / total) * 100) : 0;
    const p2Pct = total > 0 ? Math.max(0, 100 - p0Pct - p1Pct) : 0;

    const synthesisText =
      total === 0
        ? ''
        : `本期共梳理 ${total} 项可执行优化重点，其中核心集中在「${topDomain?.domain ?? '品牌表现'}」（${topDomain?.count ?? 0} 项，占比 ${topDomain?.pct ?? 0}%）${
            domainBreakdown[1] ? `及「${domainBreakdown[1].domain}」（${domainBreakdown[1].count} 项）` : ''
          }。${
            platforms.length > 0 ? `重点覆盖 ${platforms.join('、')} 引擎` : '覆盖当前采样范围内的主要海外 AI 引擎'
          }${
            personas.length > 0 ? `与 ${personas.slice(0, 3).join('、')}${personas.length > 3 ? ` 等 ${personas.length} 类采购角色` : ''}` : ''
          }。建议按「先完成 ${p0Items.length} 项 P0 止血修复 → 再推进 ${p1Items.length} 项 P1 核心短板攻坚 → 最后落地 ${p2Items.length} 项 P2 长效权威巩固」的三阶段节奏有序执行。`;

    return {
      total,
      p0Count: p0Items.length,
      p1Count: p1Items.length,
      p2Count: p2Items.length,
      p0Pct,
      p1Pct,
      p2Pct,
      domainBreakdown,
      platforms,
      personas,
      synthesisText,
    };
  }, [visibleOptimizationFocusItems, platformFilterOptions]);

  const displayedFocusItems = useMemo(() => {
    return visibleOptimizationFocusItems.filter((item) => {
      if (focusPriorityFilter !== 'ALL' && item.priority !== focusPriorityFilter) return false;
      const domain = item.domainLabel?.trim() || '品牌表现';
      if (focusDomainFilter !== 'ALL' && domain !== focusDomainFilter) return false;
      return true;
    });
  }, [visibleOptimizationFocusItems, focusPriorityFilter, focusDomainFilter]);

  const nextPhaseMilestones = useMemo(() => {
    const raw = (snapshot.serviceDelivery.nextPhasePlan || '').trim();
    if (!raw) return [];
    const parts = raw
      .split(/[；;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return parts.map((text, idx) => {
      const colonIdx = text.search(/[:：]/);
      if (colonIdx > 0 && colonIdx <= 24) {
        return {
          step: String(idx + 1).padStart(2, '0'),
          title: text.slice(0, colonIdx).trim(),
          detail: text.slice(colonIdx + 1).trim(),
        };
      }
      return {
        step: String(idx + 1).padStart(2, '0'),
        title: `阶段节点 ${idx + 1}`,
        detail: text,
      };
    });
  }, [snapshot.serviceDelivery.nextPhasePlan]);

  // Unified Question -> Evidences grouping for Module 6 (eliminates duplicate question/evidence tables)
  const unifiedQuestionGroups = useMemo(() => {
    if (isFiltered && !sliceHasData) return [];
    const qLower = questionSearch.trim().toLowerCase();
    const matchedEvByQ = new Map<string, RawAnswerEvidence[]>();
    filteredEvidences.forEach((ev) => {
      const list = matchedEvByQ.get(ev.questionId) ?? [];
      list.push(ev);
      matchedEvByQ.set(ev.questionId, list);
    });

    const groups = filteredQuestions
      .map((q) => ({
        question: q,
        evidences: (matchedEvByQ.get(q.id) ?? []).filter((ev) => {
          if (!qLower) return true;
          return (
            q.text.toLowerCase().includes(qLower) ||
            q.keywords.some((kw) => kw.toLowerCase().includes(qLower)) ||
            q.persona.toLowerCase().includes(qLower) ||
            ev.answerExcerpt.toLowerCase().includes(qLower) ||
            ev.platformLabel.toLowerCase().includes(qLower)
          );
        }),
      }))
      .filter((g) => (isFiltered ? g.evidences.length > 0 : true));

    return groups;
  }, [isFiltered, sliceHasData, filteredQuestions, filteredEvidences, questionSearch]);

  const openEvidenceById = (id: string) => {
    const found =
      filteredEvidences.find((e) => e.id === id) ??
      batch.evidences.find((e) => e.id === id) ??
      null;
    setSelectedEvidence(found);
  };

  const handleUpdateFocusCard = (
    id: string,
    patch: Partial<OptimizationFocusItem>,
  ) => {
    if (!onUpdateOptimizationFocusItems) return;
    const next = baseOptimizationFocusItems.map((item) =>
      item.id === id ? { ...item, ...patch } : item,
    );
    onUpdateOptimizationFocusItems(next);
  };

  const handleDeleteFocusCard = (id: string) => {
    if (!onUpdateOptimizationFocusItems) return;
    onUpdateOptimizationFocusItems(baseOptimizationFocusItems.filter((i) => i.id !== id));
  };

  const handleAddFocusCard = () => {
    if (!onUpdateOptimizationFocusItems) return;
    const nextIdx = baseOptimizationFocusItems.length + 1;
    const newItem: OptimizationFocusItem = {
      id: `opt-custom-${Date.now()}`,
      code: `GS-${String(nextIdx).padStart(3, '0')}`,
      priority: 'P1',
      domainLabel: '品牌表现',
      problemStatement: `买家人设在对应采购阶段通过目标 AI 引擎检索 ${batch.brandName} 时，公开结构化依据覆盖不足，影响进入推荐短名单。`,
      agentMethod: '在官网对应产品/服务专题页结构化补齐关键指标、资质证明与 FAQ 问答条目，并联动高权重外部行业媒体沉淀可引用信源。',
    };
    onUpdateOptimizationFocusItems([...baseOptimizationFocusItems, newItem]);
  };

  const availablePersonas = useMemo(
    () => batch.personaMetrics.filter((p) => p.questionCount > 0),
    [batch.personaMetrics],
  );

  return (
    <div className="space-y-7">
      {/* ====================================================================
          GLOBAL FILTER RAIL (Strict Cross-Module Slicing)
      ==================================================================== */}
      <section className="no-print bg-white border border-[#E2E8F0] rounded-[16px] px-6 py-3.5 shadow-[0_6px_22px_rgba(15,23,42,0.04)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 min-w-0">
          <div className="inline-flex items-center gap-1.5 shrink-0">
            <h2 className="text-base font-bold text-[#0B1732] tracking-tight">数据筛选</h2>
            <span className="relative inline-flex items-center group/filtertip">
              <button
                type="button"
                aria-label="查看数据筛选口径说明"
                className="inline-flex items-center justify-center w-5 h-5 rounded-full text-slate-400 hover:text-[#1D56D8] hover:bg-[#EDF3FF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D56D8]/40 transition-colors cursor-help"
              >
                <AlertCircle className="w-3.5 h-3.5" />
              </button>
              <div
                role="tooltip"
                className="pointer-events-none opacity-0 invisible group-hover/filtertip:opacity-100 group-hover/filtertip:visible group-focus-within/filtertip:opacity-100 group-focus-within/filtertip:visible transition-all duration-150 absolute left-0 top-full mt-2.5 z-40 w-[310px] sm:w-[370px] rounded-xl bg-[#0B1732] text-white p-4 shadow-[0_14px_34px_rgba(11,23,50,0.28)] border border-white/10 text-left"
              >
                <div className="absolute -top-1.5 left-2 w-3 h-3 rotate-45 bg-[#0B1732] border-l border-t border-white/10" />
                <div className="text-xs font-bold text-[#8AA7EE] mb-1.5">数据筛选说明</div>
                <p className="text-xs text-[#DCE6FF] leading-6 font-normal">
                  支持按目标 AI 平台与核心关键词对全报告进行联动筛选。切换条件后，报告内的诊断总结、核心指标、买家人设分布、信源引用、舆情表现及优化建议均将基于该范围下所有关联的关键词、问题与人设实时联动更新；若当前条件下暂无对应监测记录，相关模块将如实呈现为空状态，不以全量数据替代。
                </p>
              </div>
            </span>
          </div>
          <span className="text-slate-300 hidden sm:inline" aria-hidden="true">|</span>
          <span className="text-xs text-slate-500 min-w-0">
            当前范围：
            <strong className={`font-semibold ${sliceHasData ? 'text-[#1D56D8]' : 'text-[#D35B67]'}`}>
              {displayKpis.sliceLabel}
            </strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 text-sm">
          <div className="flex items-center gap-2 border border-[#C9D4E5] rounded-[10px] px-3 py-2 bg-[#FBFCFF]">
            <label htmlFor="geo-platform-filter" className="text-xs text-slate-500 whitespace-nowrap">
              AI 引擎
            </label>
            <select
              id="geo-platform-filter"
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value)}
              className="bg-transparent text-sm font-bold text-[#0B1732] focus:outline-none cursor-pointer"
            >
              <option value="ALL">全部引擎（本批已采 {batch.platformMetrics.length} 个）</option>
              {platformFilterOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                  {p.collected ? `（${p.sampleCount}次）` : '（本批未采集）'}
                </option>
              ))}
            </select>
          </div>

          {availableKeywords.length > 0 && (
            <div className="flex items-center gap-2 border border-[#C9D4E5] rounded-[10px] px-3 py-2 bg-[#FBFCFF] max-w-xs sm:max-w-sm">
              <label htmlFor="geo-keyword-filter" className="text-xs text-slate-500 whitespace-nowrap">
                关键词
              </label>
              <select
                id="geo-keyword-filter"
                value={keywordFilter}
                onChange={(e) => setKeywordFilter(e.target.value)}
                className="bg-transparent text-sm font-bold text-[#0B1732] focus:outline-none cursor-pointer truncate max-w-[220px]"
              >
                <option value="ALL">全部关键词（共 {availableKeywords.length} 个）</option>
                {availableKeywords.map((kw) => (
                  <option key={kw.keyword} value={kw.keyword}>
                    {kw.keyword}（{kw.questionCount}题）
                  </option>
                ))}
              </select>
            </div>
          )}

          {isFiltered && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1D56D8] hover:bg-blue-50 border border-blue-200 rounded-[10px] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              重置筛选
            </button>
          )}
        </div>
      </section>

      {/* ====================================================================
          TOP EXECUTIVE SECTION: 诊断总结（结论先行）
      ==================================================================== */}
      {(isEnabled('delivery.ops_conclusion') || isEnabled('delivery.work_and_plan')) && (
        <ModuleShell
          id="domain-service_delivery"
          theme="blue"
          moduleTag={isFiltered ? `核心摘要 · ${activeSliceTitle} 专项切片` : '核心摘要 · 结论先行'}
          title={isFiltered ? `${activeSliceTitle} · 诊断总结` : '诊断总结与核心归因'}
          rightSlot={
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
              {!isFiltered && snapshot.confirmedBy && (
                <span className="inline-flex items-center gap-1.5 text-[#14966E] font-semibold">
                  <CheckCircle2 className="w-4 h-4" />
                  经 {snapshot.confirmedBy} 确认结论
                </span>
              )}
              <a
                href="#domain-next_steps"
                className="no-print inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#1D56D8] bg-[#EFF6FF] hover:bg-blue-100 border border-[#C7DCFF] rounded-lg"
              >
                <span>直达文末优化重点</span>
                <ArrowDownRight className="w-3.5 h-3.5" />
              </a>
            </div>
          }
        >

          {!sliceHasData ? (
            <SliceEmptyState
              sliceTitle={activeSliceTitle}
              sectionLabel="诊断总结与归因"
              onReset={resetFilters}
            />
          ) : isFiltered && sliceDynamicNarrative ? (
            <div className="space-y-4">
              {/* Linked Scope Overview Strip: shows all linked platforms, keywords, questions & buyer personas */}
              <div className="rounded-xl border border-[#E2E8F0] bg-[#FAFBFD] px-5 py-3.5 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-slate-400 block mb-0.5">联动关联关键词（{sliceDynamicNarrative.linkedKeywords.length} 个）</span>
                  <span className="font-semibold text-[#0F172A] leading-relaxed">
                    {sliceDynamicNarrative.linkedKeywords.slice(0, 5).join(' · ')}
                    {sliceDynamicNarrative.linkedKeywords.length > 5 ? ` 等 ${sliceDynamicNarrative.linkedKeywords.length} 个` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">联动买家人设（{sliceDynamicNarrative.linkedPersonas.length} 类）</span>
                  <span className="font-semibold text-[#0F172A] leading-relaxed">
                    {sliceDynamicNarrative.linkedPersonas.join(' · ') || '暂无'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">联动监测问题与平台</span>
                  <span className="font-semibold text-[#0F172A] font-mono tabular-nums">
                    {sliceDynamicNarrative.linkedQuestionCount} 道问题 · {sliceDynamicNarrative.linkedPlatforms.join(' / ')}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <article className="p-5 rounded-xl bg-[#F4F8FF] border border-[#D4E2FF] space-y-2.5">
                  <div className="text-sm font-bold text-[#0B1732]">核心结论策略（全维度联动汇总）</div>
                  <p className="text-sm text-[#1E2E4A] leading-7 whitespace-pre-wrap">
                    {sliceDynamicNarrative.summary}
                  </p>
                </article>
                <article className="p-5 rounded-xl bg-[#F8FAFC] border border-[#DFE6F0] space-y-2.5">
                  <div className="text-sm font-bold text-[#0B1732]">核心问题诊断与归因（关键词 / 人设 / 信源 / 舆情）</div>
                  <p className="text-sm text-[#243553] leading-7 whitespace-pre-wrap">
                    {sliceDynamicNarrative.attribution}
                  </p>
                </article>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <article className="p-5 rounded-xl bg-[#F4F8FF] border border-[#D4E2FF] space-y-2.5">
                <div className="text-sm font-bold text-[#0B1732]">核心结论策略</div>
                {isOpsEditable ? (
                  <textarea
                    rows={4}
                    value={snapshot.serviceDelivery.executiveSummary}
                    onChange={(e) => onUpdateServiceDelivery?.('executiveSummary', e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D56D8] leading-relaxed"
                  />
                ) : (
                  <p className="text-sm text-[#1E2E4A] leading-7 whitespace-pre-wrap">
                    {snapshot.serviceDelivery.executiveSummary}
                  </p>
                )}
              </article>

              <article className="p-5 rounded-xl bg-[#F8FAFC] border border-[#DFE6F0] space-y-2.5">
                <div className="text-sm font-bold text-[#0B1732]">核心问题诊断与归因</div>
                {isOpsEditable ? (
                  <textarea
                    rows={4}
                    value={snapshot.serviceDelivery.keyAttribution}
                    onChange={(e) => onUpdateServiceDelivery?.('keyAttribution', e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D56D8] leading-relaxed"
                  />
                ) : (
                  <p className="text-sm text-[#243553] leading-7 whitespace-pre-wrap">
                    {snapshot.serviceDelivery.keyAttribution}
                  </p>
                )}
              </article>
            </div>
          )}
        </ModuleShell>
      )}

      {/* ====================================================================
          模块 1 · 数据总览（监测概况 + 8 色系 KPI 卡片 + 指标口径）
      ==================================================================== */}
      {(isEnabled('overview.scope') ||
        isEnabled('overview.quality') ||
        isEnabled('brand.core_metrics') ||
        isEnabled('brand.period_trend')) && (
        <ModuleShell
          id="domain-brand_performance"
          headingId="domain-overview"
          theme="indigo"
          moduleTag="模块 1"
          title="数据总览"
          subtitle="核心可见性指标、排位分布与真实算法字段口径的统一呈现。"
        >

          {(isEnabled('overview.scope') || isEnabled('overview.quality')) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-white border border-[#DFE6F0] rounded-xl px-5 py-4">
                <div className="text-xs text-slate-500">监测品牌与切片范围</div>
                <div className="mt-1.5 text-lg font-bold text-[#0B1732] truncate">{batch.brandName}</div>
                <p className="mt-1 text-xs text-slate-500 truncate">
                  {batch.market} / {batch.language} · {isFiltered ? `命中 ${filteredQuestions.length} 题` : `共 ${batch.questionCount} 道业务提问`}
                </p>
              </div>
              <div className="bg-white border border-[#DFE6F0] rounded-xl px-5 py-4">
                <div className="text-xs text-slate-500">当前筛选 AI 引擎</div>
                <div className="mt-1.5 text-lg font-bold text-[#0B1732] font-mono tabular-nums truncate">
                  {platformFilter === 'ALL'
                    ? `${filteredPlatformMetrics.length} 个平台`
                    : activePlatformLabel}
                </div>
                <p className="mt-1 text-xs text-slate-500 truncate">
                  {filteredPlatformMetrics.length > 0
                    ? filteredPlatformMetrics.map((p) => p.platformLabel).join(' · ')
                    : '该引擎在本批次无采集记录'}
                </p>
              </div>
              <div className="bg-white border border-[#DFE6F0] rounded-xl px-5 py-4">
                <div className="text-xs text-slate-500">采样规格与可信度</div>
                <div className="mt-1.5 text-lg font-bold text-[#1D56D8] font-mono tabular-nums">
                  {batch.samplingRuns} 次/题 · {batch.credibilityTier}
                </div>
                <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                  {isFiltered
                    ? `原始明细命中 ${filteredEvidences.length} 条`
                    : `有效率 ${batch.validAnswerRate}% · 缓存 ${batch.cacheHitCalls} 次`}
                </p>
              </div>
              <div className="bg-white border border-[#DFE6F0] rounded-xl px-5 py-4">
                <div className="text-xs text-slate-500">单一数据源与版本</div>
                <div className="mt-1.5 text-lg font-bold text-[#0B1732] font-mono tabular-nums truncate">
                  {batch.dataVersion}
                </div>
                <p className="mt-1 text-xs text-slate-500 truncate">
                  {batch.sourceType === 'AGENT_REUSE'
                    ? `复用 Agent（${batch.agentCycleLabel ?? '正式周期'}）`
                    : '内部 Token 新采集（独立版本）'}
                </p>
              </div>
            </div>
          )}

          {!sliceHasData ? (
            <SliceEmptyState
              sliceTitle={activeSliceTitle}
              sectionLabel="品牌核心指标与分布图表"
              onReset={resetFilters}
            />
          ) : (
            <>
              {isEnabled('brand.core_metrics') && (
                <>
                  {/* 8 Pastel-Tinted KPI Cards (4x2 Grid matching reference template) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                      {
                        label: 'AI 回答总数',
                        value: `${displayKpis.sampleCount} 次`,
                        sub: isFiltered
                          ? `当前切片明细 ${filteredEvidences.length} 条`
                          : `采集次数 · 有效率 ${displayKpis.validAnswerRate}%`,
                        hint: '本批次当前筛选切片下采集到的有效 AI 回答总数',
                        bg: 'bg-[#EBF3FF]',
                        valueColor: 'text-[#1D56D8]',
                        ringColor: 'border-[#1D56D8]/12',
                        iconBg: 'bg-white/80 text-[#1D56D8]',
                        infoColor: 'text-[#1D56D8]/70',
                        Icon: MessageSquareText,
                      },
                      {
                        label: '品牌提及率',
                        value: `${displayKpis.mentionRate}%`,
                        sub: 'isMentioned=1 回答占比',
                        hint: 'AI 回答正文中明确提及目标品牌（isMentioned=1）的比例',
                        bg: 'bg-[#E4F8F2]',
                        valueColor: 'text-[#0D9488]',
                        ringColor: 'border-[#0D9488]/12',
                        iconBg: 'bg-white/80 text-[#0D9488]',
                        infoColor: 'text-[#0D9488]/70',
                        Icon: Eye,
                      },
                      {
                        label: '品牌推荐率',
                        value: `${displayKpis.recommendRate}%`,
                        sub: 'recommendTendency=1 占比',
                        hint: '在可判定推荐倾向分母（isInRecommendDenominator=1）中获推荐的比例',
                        bg: 'bg-[#F3EBFF]',
                        valueColor: 'text-[#7C3AED]',
                        ringColor: 'border-[#7C3AED]/12',
                        iconBg: 'bg-white/80 text-[#7C3AED]',
                        infoColor: 'text-[#7C3AED]/70',
                        Icon: ThumbsUp,
                      },
                      {
                        label: '官网直接引用率',
                        value: `${displayKpis.officialCitationRate}%`,
                        sub: 'isOfficialCited=1 占比',
                        hint: 'AI 可展示引用链接直接指向品牌官方域名的比例',
                        bg: 'bg-[#FEF4E1]',
                        valueColor: 'text-[#D97706]',
                        ringColor: 'border-[#D97706]/12',
                        iconBg: 'bg-white/80 text-[#D97706]',
                        infoColor: 'text-[#D97706]/70',
                        Icon: Globe,
                      },
                      {
                        label: 'Top1 占比',
                        value: `${displayKpis.top1Rate}%`,
                        sub: 'brands 首位出现 (top1=1)',
                        hint: '本品在 brands（首次出现顺序）位列第 1 位的回答占比',
                        bg: 'bg-[#FDECE7]',
                        valueColor: 'text-[#E05232]',
                        ringColor: 'border-[#E05232]/12',
                        iconBg: 'bg-white/80 text-[#E05232]',
                        infoColor: 'text-[#E05232]/70',
                        Icon: Award,
                      },
                      {
                        label: 'Top3 占比',
                        value: `${displayKpis.top3Rate}%`,
                        sub: 'brands 前 3 位 (top3=1)',
                        hint: '本品在 brands（首次出现顺序）位列前 3 位的回答占比',
                        bg: 'bg-[#E6F8EE]',
                        valueColor: 'text-[#16A34A]',
                        ringColor: 'border-[#16A34A]/12',
                        iconBg: 'bg-white/80 text-[#16A34A]',
                        infoColor: 'text-[#16A34A]/70',
                        Icon: Trophy,
                      },
                      {
                        label: 'Top5 占比',
                        value: `${displayKpis.top5Rate}%`,
                        sub: 'brands 前 5 位 (top5=1)',
                        hint: '本品在 brands（首次出现顺序）位列前 5 位的回答占比',
                        bg: 'bg-[#ECF2FF]',
                        valueColor: 'text-[#3B5BDB]',
                        ringColor: 'border-[#3B5BDB]/12',
                        iconBg: 'bg-white/80 text-[#3B5BDB]',
                        infoColor: 'text-[#3B5BDB]/70',
                        Icon: Star,
                      },
                      {
                        label: '平均位次',
                        value: displayKpis.avgRank !== null ? displayKpis.avgRank.toFixed(1) : '无位次',
                        sub: `brandRank · SOV ${displayKpis.sov}%${
                          displayKpis.avgSentimentScore !== null
                            ? ` · 舆情 ${displayKpis.avgSentimentScore}分`
                            : ''
                        }`,
                        hint: '存在明确排名（hasRank=1）回答的平均位次，越小越靠前',
                        bg: 'bg-[#FCEAF3]',
                        valueColor: 'text-[#C02674]',
                        ringColor: 'border-[#C02674]/12',
                        iconBg: 'bg-white/80 text-[#C02674]',
                        infoColor: 'text-[#C02674]/70',
                        Icon: Gauge,
                      },
                    ].map((card) => {
                      const CardIcon = card.Icon;
                      return (
                        <div
                          key={card.label}
                          title={card.hint}
                          className={`relative overflow-hidden ${card.bg} rounded-[16px] p-5 transition-transform duration-150 hover:-translate-y-0.5`}
                        >
                          <div
                            aria-hidden="true"
                            className={`pointer-events-none absolute -right-8 -bottom-10 w-28 h-28 rounded-full border ${card.ringColor}`}
                          />
                          <div className="relative z-10 flex items-center gap-2">
                            <span
                              className={`w-7 h-7 rounded-lg ${card.iconBg} inline-flex items-center justify-center shrink-0 shadow-[0_1px_2px_rgba(15,23,42,0.06)]`}
                            >
                              <CardIcon className="w-3.5 h-3.5" />
                            </span>
                            <span className="text-[13px] font-semibold text-slate-700 truncate">
                              {card.label}
                            </span>
                            <Info className={`w-3.5 h-3.5 shrink-0 ${card.infoColor}`} />
                          </div>
                          <div
                            className={`relative z-10 mt-3.5 text-[32px] sm:text-[34px] font-bold font-mono tabular-nums tracking-tight leading-none ${card.valueColor}`}
                          >
                            {card.value}
                          </div>
                          <p className="relative z-10 mt-2.5 text-xs text-slate-500 truncate">
                            {card.sub}
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  {/* Metric Definition Card directly beneath 4x2 KPIs (matching reference template) */}
                  <div className="bg-white border border-[#DFE6F0] rounded-[16px] shadow-[0_6px_20px_rgba(20,43,87,0.04)] overflow-hidden">
                    <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold text-[#0F172A]">指标口径</h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          本报告统一使用以下 GEO Agent 算法真实字段计算逻辑
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowMetricDefs((v) => !v)}
                        className="no-print inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#F1EEFF] hover:bg-[#E7E2FF] text-[#5B5CE6] text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <span>计算口径</span>
                        {showMetricDefs ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                    {showMetricDefs && (
                      <div className="overflow-x-auto border-t border-slate-100">
                        <table className="w-full text-left border-collapse text-sm">
                          <thead>
                            <tr className="border-b border-slate-100 bg-[#F8FAFC] text-xs font-semibold text-slate-500">
                              <th className="py-3 px-6">指标</th>
                              <th className="py-3 px-6">定义</th>
                              <th className="py-3 px-6">计算方式</th>
                              <th className="py-3 px-6">数据来源</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {AGENT_METRIC_DEFINITIONS.map((def) => (
                              <tr key={def.name} className="hover:bg-slate-50/60">
                                <td className="py-3.5 px-6 font-bold text-[#0F172A] whitespace-nowrap">
                                  {def.name}
                                </td>
                                <td className="py-3.5 px-6 text-slate-600">{def.definition}</td>
                                <td className="py-3.5 px-6 font-mono text-xs text-slate-700">
                                  {def.formula}
                                </td>
                                <td className="py-3.5 px-6 text-slate-500">{def.source}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* 2-Column Viz Grid: 6-Axis Radar + Rank Tier Donut */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="bg-white border border-[#E6ECF5] rounded-[14px] p-6 space-y-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold text-[#0B1732]">核心指标分布</h3>
                          <p className="text-xs text-slate-500 mt-1">
                            {isFiltered
                              ? `当前切片（${activeSliceTitle}）六维指标映射`
                              : '提及率、推荐率、SOV、官网引用、Top3 排位与舆情打分六维映射'}
                          </p>
                        </div>
                        <span className="text-xs text-slate-400 shrink-0">六维雷达图</span>
                      </div>
                      <BrandRadarChart axes={radarAxes} />
                    </div>

                    <div className="bg-white border border-[#E6ECF5] rounded-[14px] p-6 flex flex-col justify-between space-y-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold text-[#0B1732]">Top 排名分布 (top1 / top3 / top5)</h3>
                          <p className="text-xs text-slate-500 mt-1">
                            {isFiltered
                              ? `当前切片（${activeSliceTitle}）在 brands 首次出现顺位分布`
                              : '按本品在 brands（按首次出现位置升序）中的顺位分为四个互斥区间'}
                          </p>
                        </div>
                        <span className="text-xs text-slate-400 shrink-0">互斥环形图</span>
                      </div>
                      <RankDistributionDonut
                        top1Rate={sliceRankRates.top1Rate}
                        top3Rate={sliceRankRates.top3Rate}
                        top5Rate={sliceRankRates.top5Rate}
                        totalCalls={sliceRankRates.totalCalls}
                      />
                    </div>
                  </div>
                </>
              )}

              {/* Historical Trend Chart */}
              {isEnabled('brand.period_trend') && (
                <div className="bg-white border border-[#E6ECF5] rounded-[14px] p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-[#0B1732]">历史可比周期变化趋势</h3>
                      <p className="text-xs text-slate-500 mt-1">
                        {isFiltered
                          ? '历史可比折线仅按整批次全平台口径沉淀，当前切片模式下不拆分虚拟单引擎趋势'
                          : '同题库、同海外平台口径连续多周期走势（单次快照严格不生成虚拟趋势线）'}
                      </p>
                    </div>
                    <span className="text-xs font-mono text-slate-500">
                      {!isFiltered && batch.hasHistoricalComparable
                        ? `${batch.historicalTrend.length} 个连续周期`
                        : isFiltered
                        ? '整批趋势（切片已隐藏）'
                        : '单次快照'}
                    </span>
                  </div>
                  {isFiltered ? (
                    <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-sm text-slate-500 flex flex-wrap items-center justify-between gap-2">
                      <span>当前处于「{activeSliceTitle}」专项切片，历史多周期折线图仅在全量口径下展示。</span>
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="text-xs font-semibold text-[#1D56D8] hover:underline cursor-pointer"
                      >
                        重置筛选查看趋势
                      </button>
                    </div>
                  ) : batch.hasHistoricalComparable && batch.historicalTrend.length >= 2 ? (
                    <HistoricalTrendChart points={batch.historicalTrend} />
                  ) : (
                    <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-sm text-slate-500">
                      当前报告基于单次或首次独立采集批次（{batch.id}），暂无历史同口径可比周期，按数据诚实原则不生成周期变化折线图。
                    </div>
                  )}
                </div>
              )}

              {(snapshot.domainConclusions.brand_performance || isOpsEditable || sliceDynamicNarrative) && (
                <div className="bg-[#F8FAFF] border border-[#D4E2FF] rounded-[14px] p-5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#0B1732]">
                      {isFiltered ? `数据总览 · ${activeSliceTitle} 切片研判` : '数据总览 · 运营研判'}
                    </span>
                    <span className="text-slate-500">{isFiltered ? '实时切片结论' : tierMeta.label}</span>
                  </div>
                  {isFiltered && sliceDynamicNarrative ? (
                    <p className="text-sm text-[#243553] leading-relaxed">
                      {sliceDynamicNarrative.overviewNote}
                    </p>
                  ) : isOpsEditable ? (
                    <textarea
                      rows={2}
                      value={snapshot.domainConclusions.brand_performance ?? ''}
                      onChange={(e) => onUpdateDomainConclusion?.('brand_performance', e.target.value)}
                      className="w-full px-3.5 py-2 text-sm text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D56D8] leading-relaxed"
                    />
                  ) : (
                    <p className="text-sm text-[#243553] leading-relaxed">
                      {snapshot.domainConclusions.brand_performance}
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </ModuleShell>
      )}

      {/* ====================================================================
          模块 2 · 不同 AI 引擎与买家人设分析
      ==================================================================== */}
      {(isEnabled('platform.breakdown') || isEnabled('persona.matrix')) && (
        <ModuleShell
          id="domain-platform_persona"
          theme="royal"
          moduleTag="模块 2"
          title="不同 AI 引擎与六类买家人设分析"
          subtitle="按海外 AI 平台与六类通用采购角色拆解提及、推荐、位次及官网引用差异（不拆网页/移动端）。"
        >

          {!sliceHasData ? (
            <SliceEmptyState
              sliceTitle={activeSliceTitle}
              sectionLabel="平台表现与六类买家人设"
              onReset={resetFilters}
            />
          ) : (
            <>
              {isEnabled('platform.breakdown') && (
                <>
                  <div className="space-y-4">
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-lg bg-[#EDF3FF] text-[#1D56D8] font-mono text-xs font-bold inline-flex items-center justify-center shrink-0">
                        01
                      </span>
                      <div>
                        <h3 className="text-base font-bold text-[#0B1732]">平台表现概览</h3>
                        <p className="text-xs text-slate-500">
                          {isFiltered
                            ? `当前已按「${activeSliceTitle}」严格筛选，仅展示有命中样本的 AI 引擎。`
                            : '按海外 AI 引擎逐一查看采样样本量与核心指标，点击任意卡片可联动全局切片。'}
                        </p>
                      </div>
                    </div>

                    <div
                      className={`grid grid-cols-1 gap-4 ${
                        filteredPlatformMetrics.length === 1
                          ? 'sm:grid-cols-1 max-w-md'
                          : filteredPlatformMetrics.length === 2
                          ? 'sm:grid-cols-2'
                          : 'sm:grid-cols-2 xl:grid-cols-4'
                      }`}
                    >
                      {filteredPlatformMetrics.map((p, idx) => {
                        const active = platformFilter === p.platform;
                        const conv =
                          p.mentionRate > 0 ? Math.round((p.recommendRate / p.mentionRate) * 100) : 0;
                        return (
                          <div
                            key={p.platform}
                            onClick={() =>
                              setPlatformFilter((prev) => (prev === p.platform ? 'ALL' : p.platform))
                            }
                            className={`bg-white border border-t-4 ${
                              PLATFORM_TOP_ACCENTS[idx % PLATFORM_TOP_ACCENTS.length]
                            } rounded-[14px] p-5 transition-all cursor-pointer ${
                              active ? 'border-[#1D56D8] ring-2 ring-blue-100' : 'border-[#E6ECF5] hover:border-slate-300 hover:shadow-sm'
                            }`}
                          >
                            <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-slate-100">
                              <div>
                                <div className="text-[11px] font-semibold text-slate-400">海外 AI 平台</div>
                                <h4 className="text-lg font-bold text-[#0B1732] mt-0.5">{p.platformLabel}</h4>
                              </div>
                              <div className="font-mono tabular-nums text-right">
                                <span className="text-xl font-bold text-[#0B1732]">{p.sampleCount}</span>
                                <span className="text-xs text-slate-400 ml-0.5">次</span>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3 pt-3.5 text-xs">
                              <div>
                                <span className="text-slate-500 block">品牌提及率</span>
                                <strong className="text-base font-bold font-mono tabular-nums text-[#1D56D8]">
                                  {p.mentionRate}%
                                </strong>
                              </div>
                              <div>
                                <span className="text-slate-500 block">品牌推荐率</span>
                                <strong className="text-base font-bold font-mono tabular-nums text-[#14966E]">
                                  {p.recommendRate}%
                                </strong>
                              </div>
                              <div>
                                <span className="text-slate-500 block">官网引用率</span>
                                <strong className="text-sm font-bold font-mono tabular-nums text-[#0B1732]">
                                  {p.officialCitationRate}%
                                </strong>
                              </div>
                              <div>
                                <span className="text-slate-500 block">均位 / 转化</span>
                                <strong className="text-sm font-bold font-mono tabular-nums text-[#0B1732]">
                                  {p.avgRank !== null ? `#${p.avgRank}` : '—'} · {conv}%
                                </strong>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-lg bg-[#EDF3FF] text-[#1D56D8] font-mono text-xs font-bold inline-flex items-center justify-center shrink-0">
                        02
                      </span>
                      <div>
                        <h3 className="text-base font-bold text-[#0B1732]">平台表现可视化对比</h3>
                        <p className="text-xs text-slate-500">
                          横向对比已筛选引擎的提及率、推荐率与官网直接引用率，快速定位平台短板。
                        </p>
                      </div>
                    </div>

                    <div className="bg-white border border-[#E6ECF5] rounded-[14px] p-6">
                      <PlatformGroupedBarChart
                        platforms={filteredPlatformMetrics}
                        activePlatform={platformFilter}
                        onSelectPlatform={(pid) =>
                          setPlatformFilter((prev) => (prev === pid ? 'ALL' : pid))
                        }
                      />
                    </div>
                  </div>
                </>
              )}

              {isEnabled('persona.matrix') && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-lg bg-[#EDF3FF] text-[#1D56D8] font-mono text-xs font-bold inline-flex items-center justify-center shrink-0">
                      03
                    </span>
                    <div>
                      <h3 className="text-base font-bold text-[#0B1732]">买家人设与采购阶段转化</h3>
                      <p className="text-xs text-slate-500">
                        {isFiltered
                          ? `仅展示在「${activeSliceTitle}」下存在有效样本的采购阶段与买家人设。`
                          : '按技术、采购、生产、运营、财务、企业管理者拆解各采购阶段曝光与推荐转化。'}
                      </p>
                    </div>
                  </div>

                  <div className="bg-white border border-[#E6ECF5] rounded-[14px] p-6 space-y-6">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                      {purchaseStageBreakdown.map((st, idx) => (
                        <div
                          key={st.stage}
                          className="p-4 rounded-xl border border-[#DFE6F0] bg-[#FAFBFD] space-y-2"
                        >
                          <div className="flex items-center justify-between text-xs text-slate-500">
                            <span className="font-semibold text-slate-700">阶段 0{idx + 1} · {st.stage}</span>
                            <span className="font-mono">{st.count} 类角色</span>
                          </div>
                          {st.mentionRate !== null ? (
                            <>
                              <div className="flex items-baseline justify-between font-mono tabular-nums">
                                <span className="text-xl font-bold text-[#0B1732]">{st.mentionRate}%</span>
                                <span className="text-xs font-semibold text-[#14966E]">推荐 {st.recommendRate}%</span>
                              </div>
                              <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-[#1D56D8] rounded-full"
                                  style={{ width: `${st.mentionRate}%` }}
                                />
                              </div>
                            </>
                          ) : (
                            <div className="text-xs text-slate-400 pt-1">当前切片无对应样本</div>
                          )}
                        </div>
                      ))}
                    </div>

                    {filteredPersonaMetrics.length > 0 ? (
                      <PersonaComparisonChart personas={filteredPersonaMetrics} />
                    ) : (
                      <div className="p-6 text-center text-sm text-slate-400 border border-dashed border-slate-200 rounded-xl">
                        当前筛选条件下无对应买家人设数据。
                      </div>
                    )}
                  </div>
                </div>
              )}

              {(snapshot.domainConclusions.platform_persona || isOpsEditable || sliceDynamicNarrative) && (
                <div className="bg-[#F8FAFF] border border-[#D4E2FF] rounded-[14px] p-5 space-y-2">
                  <div className="text-xs font-bold text-[#0B1732]">
                    {isFiltered ? `平台与人设 · ${activeSliceTitle} 专项归因` : '平台与人设 · 差异归因总结'}
                  </div>
                  {isFiltered && sliceDynamicNarrative ? (
                    <p className="text-sm text-[#243553] leading-relaxed">
                      {sliceDynamicNarrative.platformPersonaNote}
                    </p>
                  ) : isOpsEditable ? (
                    <textarea
                      rows={2}
                      value={snapshot.domainConclusions.platform_persona ?? ''}
                      onChange={(e) => onUpdateDomainConclusion?.('platform_persona', e.target.value)}
                      className="w-full px-3.5 py-2 text-sm text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D56D8] leading-relaxed"
                    />
                  ) : (
                    <p className="text-sm text-[#243553] leading-relaxed">
                      {snapshot.domainConclusions.platform_persona}
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </ModuleShell>
      )}

      {/* ====================================================================
          模块 3 · 竞品分析
      ==================================================================== */}
      {isEnabled('competitors.benchmark') && (
        <ModuleShell
          id="domain-competitors"
          theme="violet"
          moduleTag="模块 3"
          title="竞品分析"
          subtitle={
            isFiltered
              ? `当前本品指标已联动切换至「${activeSliceTitle}」实测值，与同批次竞品均值对标。`
              : '同批问题下本品与核心海外竞品的提及率、推荐率、声量份额（SOV）及官网权威度对标。'
          }
        >

          {!sliceHasData ? (
            <SliceEmptyState
              sliceTitle={activeSliceTitle}
              sectionLabel="竞品对标与优劣势洞察"
              onReset={resetFilters}
            />
          ) : (
            <>
              <div className="bg-white border border-[#E6ECF5] rounded-[14px] overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[#0B1732]">品牌核心指标完整对比</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {isFiltered
                        ? `本品采用「${activeSliceTitle}」切片指标，竞品行为同批次基准参考`
                        : '同时间窗、同题库口径直接对标'}
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-[#F8FAFF] text-xs font-semibold text-slate-500">
                        <th className="py-3 px-5">监测品牌</th>
                        <th className="py-3 px-5 text-right">品牌提及率</th>
                        <th className="py-3 px-5 text-right">品牌推荐率</th>
                        <th className="py-3 px-5 text-right">声量占比 SOV</th>
                        <th className="py-3 px-5 text-right">平均位次</th>
                        <th className="py-3 px-5 text-right">官网引用率</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredCompetitorMetrics.map((c) => (
                        <tr key={c.name} className={c.isSelf ? 'bg-[#EFF6FF]/70' : 'hover:bg-slate-50'}>
                          <td className="py-3.5 px-5 font-bold text-[#0B1732]">
                            {c.name}
                            {c.isSelf && (
                              <span className="ml-2 text-xs font-semibold text-[#1D56D8]">
                                {isFiltered ? `（本品 · ${activeSliceTitle}）` : '（本品）'}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono tabular-nums text-slate-800">
                            {c.mentionRate}%
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono tabular-nums text-slate-800">
                            {c.recommendRate}%
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono tabular-nums font-bold text-[#1D56D8]">
                            {c.sov}%
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono tabular-nums text-slate-700">
                            {c.avgRank > 0 ? `#${c.avgRank}` : '无位次'}
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono tabular-nums text-slate-700">
                            {c.officialCitationRate}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white border border-[#E6ECF5] rounded-[14px] p-6 space-y-4">
                <div>
                  <h3 className="text-base font-bold text-[#0B1732]">竞品散点象限与声量结构分析</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    横轴为品牌提及率，纵轴为官网直接引用率，气泡面积代表相对声量（SOV）
                  </p>
                </div>
                <CompetitorScatterChart competitors={filteredCompetitorMetrics} />
              </div>

              {competitorInsights && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-white border border-[#E6ECF5] rounded-[14px] p-5 space-y-3">
                    <h3 className="text-sm font-bold text-[#14966E]">竞品对比洞察 · 相对优势</h3>
                    <ul className="space-y-2 text-sm text-slate-700 leading-relaxed list-disc pl-5">
                      {competitorInsights.strengths.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="bg-white border border-[#E6ECF5] rounded-[14px] p-5 space-y-3">
                    <h3 className="text-sm font-bold text-[#DD8A28]">竞品对比洞察 · 当前提升空间</h3>
                    <ul className="space-y-2 text-sm text-slate-700 leading-relaxed list-disc pl-5">
                      {competitorInsights.gaps.map((g) => (
                        <li key={g}>{g}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </>
          )}
        </ModuleShell>
      )}

      {/* ====================================================================
          模块 4 · 信源分析（完全对标图2：绿顶单容器 + 顶部 3 卡片 + 态势图 + 域名表）
      ==================================================================== */}
      {isEnabled('sources.domain_ranking') && (
        <ModuleShell
          id="domain-sources_evidence"
          theme="emerald"
          moduleTag="模块 4"
          title="信源分析"
          subtitle={
            isFiltered
              ? `仅统计「${activeSliceTitle}」可展示引用（isCitable=1）中的实际命中域名。`
              : '基于 AI 回答可展示引用（isCitable=1）及官网引用（isOfficialCited）字段统计。'
          }
        >
          {!sliceHasData || filteredSourceDomains.length === 0 ? (
            <SliceEmptyState
              sliceTitle={activeSliceTitle}
              sectionLabel="引用信源域名"
              onReset={resetFilters}
            />
          ) : (() => {
            const totalDomains = filteredSourceDomains.length;
            const brandExposedDomains = filteredSourceDomains.filter((d) => d.brandShare > 0).length;
            const domainCoveragePct =
              totalDomains > 0 ? ((brandExposedDomains / totalDomains) * 100).toFixed(1) : '0.0';
            const totalCitations = filteredSourceDomains.reduce((s, d) => s + d.citationCount, 0);
            const officialCitations = filteredSourceDomains
              .filter((d) => d.category === '品牌官网')
              .reduce((s, d) => s + d.citationCount, 0);
            const brandWeightedCitations = Math.round(
              filteredSourceDomains.reduce((s, d) => s + (d.citationCount * d.brandShare) / 100, 0),
            );
            const citationSharePct =
              totalCitations > 0
                ? ((brandWeightedCitations / totalCitations) * 100).toFixed(1)
                : '0.0';

            return (
              <div className="space-y-5">
                {/* Top 3 Summary Cards matching user template image 2 */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="rounded-[14px] border border-[#E6ECF5] bg-white p-5 flex flex-col justify-between">
                    <div className="text-sm font-bold text-[#1D56D8] mb-3">信源域名</div>
                    <div className="divide-y divide-slate-100 text-sm">
                      <div className="py-2.5 flex items-center justify-between">
                        <span className="text-slate-500">采集信源域名数</span>
                        <strong className="text-xl font-bold font-mono tabular-nums text-[#0F172A]">
                          {totalDomains}
                        </strong>
                      </div>
                      <div className="py-2.5 flex items-center justify-between">
                        <span className="text-slate-500">本品露出域名数</span>
                        <strong className="text-xl font-bold font-mono tabular-nums text-[#0F172A]">
                          {brandExposedDomains}
                        </strong>
                      </div>
                      <div className="pt-2.5 flex items-center justify-between">
                        <span className="text-slate-500">域名露出占比</span>
                        <strong className="text-xl font-bold font-mono tabular-nums text-[#0F172A]">
                          {domainCoveragePct}%
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-[14px] border border-[#E6ECF5] bg-white p-5 flex flex-col justify-between">
                    <div className="text-sm font-bold text-[#0D9488] mb-3">引用频次</div>
                    <div className="divide-y divide-slate-100 text-sm">
                      <div className="py-2.5 flex items-center justify-between">
                        <span className="text-slate-500">总引用记录数</span>
                        <strong className="text-xl font-bold font-mono tabular-nums text-[#0F172A]">
                          {totalCitations}
                        </strong>
                      </div>
                      <div className="py-2.5 flex items-center justify-between">
                        <span className="text-slate-500">本品相关引用 / 官网</span>
                        <strong className="text-xl font-bold font-mono tabular-nums text-[#0F172A]">
                          {brandWeightedCitations}{' '}
                          <span className="text-xs font-normal text-slate-400">
                            (官网 {officialCitations})
                          </span>
                        </strong>
                      </div>
                      <div className="pt-2.5 flex items-center justify-between">
                        <span className="text-slate-500">本品引用占比</span>
                        <strong className="text-xl font-bold font-mono tabular-nums text-[#0F172A]">
                          {citationSharePct}%
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-[14px] border border-[#E6ECF5] bg-white p-5">
                    <div className="text-sm font-bold text-[#5B5CE6] mb-3">TOP5 信源域名</div>
                    <div className="space-y-2">
                      {filteredSourceDomains.slice(0, 5).map((d, idx) => (
                        <div
                          key={d.domain}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F5F7FF] border border-[#E8EEFC] text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="font-mono font-bold text-[#5B5CE6] shrink-0">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span className="font-mono font-semibold text-[#0F172A] truncate">
                              {d.domain}
                            </span>
                          </div>
                          <span className="font-mono font-semibold text-[#3B5BDB] shrink-0">
                            {d.citationCount} 次
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Source Competition Chart Card */}
                <div className="rounded-[14px] border border-[#E6ECF5] bg-white p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-[#0F172A]">信源竞争态势与域名明细</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        本品与竞品在不同信源分类及高频域名中的引用占比对比
                      </p>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-[#EDF3FF] text-[#1D56D8] text-xs font-semibold">
                      竞品信源
                    </span>
                  </div>

                  <SourceDistributionChart domains={filteredSourceDomains} />

                  <div className="overflow-x-auto border-t border-slate-100 pt-4">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 bg-[#F8FAFF] text-xs font-semibold text-slate-500">
                          <th className="py-3 px-4">引用域名与分类</th>
                          <th className="py-3 px-4">代表性引用页面与触发问题</th>
                          <th className="py-3 px-4 text-right">引用频次</th>
                          <th className="py-3 px-4 text-right">本品 / 竞品占比</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredSourceDomains.map((d) => (
                          <tr key={d.domain} className="hover:bg-slate-50">
                            <td className="py-3.5 px-4 align-top">
                              <div className="font-mono font-bold text-[#0B1732]">{d.domain}</div>
                              <div className="text-xs text-slate-500 mt-0.5">{d.category}</div>
                            </td>
                            <td className="py-3.5 px-4 align-top max-w-md">
                              <div className="font-mono text-xs text-[#1D56D8] truncate">{d.samplePageUrl}</div>
                              <div className="text-xs text-slate-500 mt-1 truncate">
                                触发问题：{d.sampleQuestionText}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 align-top text-right font-mono tabular-nums font-bold text-[#0B1732]">
                              {d.citationCount}
                            </td>
                            <td className="py-3.5 px-4 align-top text-right font-mono tabular-nums">
                              <span className="text-[#1D56D8] font-bold">{d.brandShare}%</span> /{' '}
                              <span className="text-[#DD8A28] font-semibold">{d.competitorShare}%</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}
        </ModuleShell>
      )}

      {/* ====================================================================
          模块 5 · 舆情表现与事实核验（严格基于真实算法字段）
      ==================================================================== */}
      {(isEnabled('sentiment.keywords_evidence') || isEnabled('sentiment.fact_vs_opinion')) && (
        <ModuleShell
          id="domain-sentiment"
          theme="amber"
          moduleTag="模块 5"
          title="舆情表现与事实核验"
          rightSlot={
            <div className="no-print inline-flex items-center border border-[#DFE6F0] rounded-lg p-1 bg-white text-xs">
                {(['ALL', '正面', '负面'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setSentimentFilter(tab)}
                    className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                      sentimentFilter === tab
                        ? 'bg-[#0B1732] text-white font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab === 'ALL' ? '全部极性' : `${tab}关键词`}
                  </button>
                ))}
              </div>
            }
        >

          {!sliceHasData ? (
            <SliceEmptyState
              sliceTitle={activeSliceTitle}
              sectionLabel="舆情表现与事实核验"
              onReset={resetFilters}
            />
          ) : mentionedFilteredEvidences.length === 0 ? (
            <SliceEmptyState
              sliceTitle={activeSliceTitle}
              sectionLabel="舆情表现与事实核验"
              reason="当前筛选条件下所有回答均未提及本品（isMentioned=0），按算法字段规则 sentiment / sentimentScore / positiveKeywords / negativeKeywords / pos_type / neg_type / factStatus / factSubStatus 均为 NULL，无舆情与事实核验结果。"
              onReset={resetFilters}
            />
          ) : (
            <>
              <div className="bg-white border border-[#E6ECF5] rounded-[14px] p-6 space-y-6">
                {isEnabled('sentiment.keywords_evidence') && (
                  <>
                    <SentimentVisualSuite
                      evidences={filteredEvidences}
                      keywords={filteredSentimentKeywords}
                      factAccuracyRate={displayKpis.factAccuracyRate}
                      tier={report.tier}
                      onClickKeyword={openEvidenceById}
                    />

                    <div className="overflow-x-auto border-t border-slate-100 pt-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <h3 className="text-base font-bold text-[#0B1732]">
                          语义关键词与归类明细（positiveKeywords / negativeKeywords）
                        </h3>
                        <span className="text-xs text-slate-500">点击右侧可逐条回查原始 AI 回答与 factReason</span>
                      </div>
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 bg-[#F8FAFF] text-xs font-semibold text-slate-500">
                            <th className="py-3 px-4">命中语义关键词</th>
                            <th className="py-3 px-4">极性</th>
                            <th className="py-3 px-4">舆情类型归类 (pos_type / neg_type)</th>
                            <th className="py-3 px-4 text-right">命中频次</th>
                            <th className="py-3 px-4 text-right">回答核查</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredSentimentKeywords.map((kw) => (
                            <tr key={`${kw.polarity}-${kw.keyword}`} className="hover:bg-slate-50">
                              <td className="py-3 px-4 font-semibold text-[#0B1732]">{kw.keyword}</td>
                              <td className="py-3 px-4">
                                <span
                                  className={
                                    kw.polarity === '正面'
                                      ? 'text-[#14966E] font-semibold'
                                      : 'text-[#D35B67] font-semibold'
                                  }
                                >
                                  {kw.polarity}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-slate-700">{kw.sentimentType}</td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-[#0B1732]">
                                {kw.hitCount} 次
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => openEvidenceById(kw.sampleAnswerId)}
                                  className="text-[#1D56D8] hover:underline font-semibold text-xs cursor-pointer"
                                >
                                  核查原文
                                </button>
                              </td>
                            </tr>
                          ))}
                          {filteredSentimentKeywords.length === 0 && (
                            <tr>
                              <td colSpan={5} className="py-6 text-center text-slate-400">
                                当前筛选条件（{activeSliceTitle}）下无匹配正/负面语义关键词。
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}

                {isEnabled('sentiment.fact_vs_opinion') && report.tier !== 'CLIENT_BASIC' && (
                  <div className="pt-4 border-t border-slate-100 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-[#0B1732]">
                        {report.tier === 'SALES_MID'
                          ? '品牌事实核验记录（未接入知识库，按 factSubStatus 标为 unverified / subjective_opinion）'
                          : '品牌事实核验明细（factStatus × factSubStatus × factReason）'}
                      </h3>
                      <span className="text-xs text-slate-500">仅统计已提及样本（isMentioned=1）</span>
                    </div>
                    {filteredFactCheckEvidences.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {filteredFactCheckEvidences.map((ev) => (
                          <div
                            key={ev.id}
                            className="p-4 rounded-xl border border-[#DFE6F0] bg-[#FAFBFD] space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-[#0B1732] truncate">
                                {ev.platformLabel} · {ev.persona} · 打分 {ev.sentimentScore ?? '—'}
                              </span>
                              <span
                                className={`font-semibold shrink-0 font-mono ${
                                  ev.factStatus === 1
                                    ? 'text-[#14966E]'
                                    : ev.factStatus === -1
                                    ? 'text-[#D35B67]'
                                    : 'text-[#DD8A28]'
                                }`}
                              >
                                {formatFactStatus(ev.factStatus)}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <span className="font-mono text-[#1D56D8] font-medium">
                                {ev.factSubStatus ? FACT_SUB_LABEL[ev.factSubStatus] : 'NULL'}
                              </span>
                              <span>·</span>
                              <span className="truncate">{ev.questionText}</span>
                            </div>
                            <p className="text-sm text-slate-700 leading-relaxed">
                              {ev.factReason ?? ev.answerExcerpt}
                            </p>
                            <button
                              type="button"
                              onClick={() => setSelectedEvidence(ev)}
                              className="text-xs text-[#1D56D8] hover:underline font-semibold cursor-pointer"
                            >
                              查看对应原始 AI 回答
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-6 text-center text-sm text-slate-400 border border-dashed border-slate-200 rounded-xl">
                        当前筛选条件下无对应事实核验记录。
                      </div>
                    )}
                  </div>
                )}
              </div>

              {(snapshot.domainConclusions.sentiment || isOpsEditable || sliceDynamicNarrative) && (
                <div className="bg-[#F8FAFF] border border-[#D4E2FF] rounded-[14px] p-5 space-y-2">
                  <div className="text-xs font-bold text-[#0B1732]">
                    {isFiltered ? `舆情表现 · ${activeSliceTitle} 切片研判` : '舆情表现 · 运营研判'}
                  </div>
                  {isFiltered && sliceDynamicNarrative ? (
                    <p className="text-sm text-[#243553] leading-relaxed">
                      {sliceDynamicNarrative.sentimentNote}
                    </p>
                  ) : isOpsEditable ? (
                    <textarea
                      rows={2}
                      value={snapshot.domainConclusions.sentiment ?? ''}
                      onChange={(e) => onUpdateDomainConclusion?.('sentiment', e.target.value)}
                      className="w-full px-3.5 py-2 text-sm text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D56D8] leading-relaxed"
                    />
                  ) : (
                    <p className="text-sm text-[#243553] leading-relaxed">
                      {snapshot.domainConclusions.sentiment}
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </ModuleShell>
      )}

      {/* ====================================================================
          模块 6 · 问题与 AI 回答明细（合并单一视图 · 去除无依据的热度字段）
      ==================================================================== */}
      {(isEnabled('questions.heat_overview') || isEnabled('questions.answer_details')) && (
        <ModuleShell
          id="domain-questions_keywords"
          theme="sky"
          moduleTag="模块 6"
          title="问题与 AI 回答明细"
          rightSlot={
            <div className="no-print relative w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={questionSearch}
                onChange={(e) => setQuestionSearch(e.target.value)}
                placeholder="搜索监测问题、关键词或买家人设..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#DFE6F0] rounded-lg focus:outline-none focus:border-[#5B5CE6]"
              />
            </div>
          }
        >

          {!sliceHasData ? (
            <SliceEmptyState
              sliceTitle={activeSliceTitle}
              sectionLabel="监测问题与 AI 回答明细"
              onReset={resetFilters}
            />
          ) : (
            <div className="bg-white border border-[#E6ECF5] rounded-[14px] overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#0F172A]">
                    监测提问与对应 AI 引擎原始回答
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    每道提问直接关联对应 AI 平台的原始回答与只读算法字段，点击单条回答右侧可展开完整算法字段抽屉
                  </p>
                </div>
                <span className="font-mono tabular-nums text-xs text-slate-500">
                  {unifiedQuestionGroups.length} 道提问 · {filteredEvidences.length} 条原始回答
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {unifiedQuestionGroups.map(({ question: q, evidences }, qIdx) => (
                  <div key={q.id} className="p-6 space-y-4">
                    {/* Question Header */}
                    <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-[#5B5CE6] bg-[#F1EEFF] px-2 py-0.5 rounded">
                            Q{String(qIdx + 1).padStart(2, '0')}
                          </span>
                          <span className="font-semibold text-slate-700">{q.questionType}</span>
                          <span className="text-slate-300">·</span>
                          <span className="font-semibold text-[#0F172A]">{q.persona}</span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-500">{q.purchaseStage}</span>
                        </div>
                        <h4 className="text-[15px] font-bold text-[#0F172A] leading-relaxed">
                          {q.text}
                        </h4>
                        <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span>意图：{q.intent}</span>
                          <span className="text-slate-300">|</span>
                          <span>核心关注：{q.primaryFocus}</span>
                          <span className="text-slate-300">|</span>
                          <span className="font-mono text-slate-600">
                            关键词：{q.keywords.join(' · ')}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Nested AI Answers for this Question */}
                    {evidences.length > 0 ? (
                      <div className="space-y-3 pl-0 sm:pl-4 border-l-0 sm:border-l-2 sm:border-[#E7E9F8]">
                        {evidences.map((ev) => (
                          <div
                            key={ev.id}
                            className="p-4 sm:p-5 rounded-xl border border-[#E2E8F0] bg-[#FAFBFD] hover:bg-white transition-colors flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4"
                          >
                            <div className="space-y-2 flex-1 min-w-0">
                              <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 font-mono">
                                <span className="font-sans font-bold text-[#1D56D8]">
                                  {ev.platformLabel}
                                </span>
                                <span>·</span>
                                <span>{ev.collectedAt}</span>
                                <span>·</span>
                                <span
                                  className={
                                    ev.fromCache
                                      ? 'text-[#0D9488] font-sans font-medium'
                                      : 'text-slate-500 font-sans'
                                  }
                                >
                                  {ev.fromCache ? '命中 7 天缓存' : '当批实采'}
                                </span>
                                {ev.citedDomains.length > 0 && (
                                  <>
                                    <span>·</span>
                                    <span className="text-slate-500 truncate max-w-xs">
                                      信源：{ev.citedDomains.join(', ')}
                                    </span>
                                  </>
                                )}
                              </div>

                              <p className="text-sm text-slate-700 leading-relaxed">
                                {ev.answerExcerpt}
                              </p>

                              <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
                                <span
                                  className={
                                    ev.isMentioned === 1
                                      ? 'text-[#1D56D8] font-semibold'
                                      : 'text-slate-400'
                                  }
                                >
                                  提及：{ev.isMentioned === 1 ? `是（${ev.mentionCount}次）` : '否 (0)'}
                                </span>
                                <span>·</span>
                                <span
                                  className={
                                    ev.recommendTendency === 1
                                      ? 'text-[#0D9488] font-semibold'
                                      : 'text-slate-500'
                                  }
                                >
                                  推荐倾向：{formatRecommendTendency(ev.recommendTendency)}
                                </span>
                                <span>·</span>
                                <span className="font-mono font-semibold text-slate-800">
                                  位次：
                                  {ev.hasRank === 1 && ev.brandRank !== null
                                    ? `#${ev.brandRank}/${ev.rankTotal ?? '-'}`
                                    : '无'}
                                </span>
                                <span>·</span>
                                <span>官网引用：{ev.isOfficialCited === 1 ? '是 (1)' : '否 (0)'}</span>
                                <span>·</span>
                                <span className="font-mono text-slate-700">
                                  舆情打分：
                                  {ev.sentimentScore !== null ? `${ev.sentimentScore}分` : 'NULL'}
                                </span>
                                {report.tier !== 'CLIENT_BASIC' && (
                                  <>
                                    <span>·</span>
                                    <span className="font-mono text-slate-600">
                                      事实标签：{ev.factSubStatus ?? 'NULL'}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => setSelectedEvidence(ev)}
                              className="no-print shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#5B5CE6] bg-white hover:bg-[#F1EEFF] border border-[#D8D6FE] rounded-lg cursor-pointer"
                            >
                              <FileSearch className="w-3.5 h-3.5" />
                              查看完整算法字段
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-400 pl-0 sm:pl-4">
                        当前切片下该提问暂无展开的原始回答明细。
                      </div>
                    )}
                  </div>
                ))}

                {unifiedQuestionGroups.length === 0 && (
                  <div className="py-10 text-center text-sm text-slate-400">
                    当前筛选或搜索条件下无匹配监测问题与回答明细。
                  </div>
                )}
              </div>
            </div>
          )}
        </ModuleShell>
      )}

      {/* ====================================================================
          模块 7 · 本期优化重点与下一步建议（综合策略总览 + 分布可视化 + P0/P1/P2 行动卡片 + 排期节点）
      ==================================================================== */}
      <ModuleShell
        id="domain-next_steps"
        theme="indigo"
        moduleTag="模块 7"
        title={isFiltered ? `${activeSliceTitle} · 本期优化重点与下一步建议` : '本期优化重点与下一步建议'}
        subtitle="基于本批真实采集缺口沉淀的综合策略统筹、优先级结构与 Agent 建议落地方法。"
        rightSlot={
          <div className="flex flex-wrap items-center gap-2.5">
            {!isFiltered && snapshot.confirmedBy && (
              <span className="text-xs font-semibold text-[#0D9488] whitespace-nowrap">
                已由 {snapshot.confirmedBy} 审定
              </span>
            )}
            <span className="font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
              共 {visibleOptimizationFocusItems.length} 项重点建议
            </span>
            {!isFiltered && isOpsEditable && onUpdateOptimizationFocusItems && (
              <button
                type="button"
                onClick={handleAddFocusCard}
                className="no-print inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#5B5CE6] bg-[#F1EEFF] hover:bg-[#E7E2FF] rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                新增优化重点
              </button>
            )}
            {isFiltered && (
              <button
                type="button"
                onClick={resetFilters}
                className="no-print inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1D56D8] bg-white hover:bg-blue-50 border border-blue-200 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                查看全量优化重点
              </button>
            )}
          </div>
        }
      >
        {!sliceHasData || visibleOptimizationFocusItems.length === 0 ? (
          <SliceEmptyState
            sliceTitle={activeSliceTitle}
            sectionLabel="本期优化重点"
            onReset={resetFilters}
          />
        ) : (
          <div className="space-y-7">
            {/* 01 综合优化总览与分布 */}
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-[#F1EEFF] text-[#5B5CE6] font-mono text-xs font-bold inline-flex items-center justify-center shrink-0">
                  01
                </span>
                <div>
                  <h3 className="text-base font-bold text-[#0F172A]">综合优化总览与推进策略</h3>
                  <p className="text-xs text-slate-500">
                    汇总本期全部优化建议的优先级结构、核心维度分布与分阶段推进节奏（点击阶段或维度可联动筛选明细）。
                  </p>
                </div>
              </div>

              {/* 4 Pastel Summary KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                <div className="relative overflow-hidden rounded-[16px] p-5 bg-gradient-to-br from-[#F3F0FF] to-[#E9E4FF] border border-[#DFD8FE]">
                  <div className="pointer-events-none absolute -bottom-7 -right-7 w-24 h-24 rounded-full border border-[#5B5CE6]/15" />
                  <div className="text-xs font-semibold text-[#475569]">优化建议总数</div>
                  <div className="mt-2.5 flex items-baseline gap-1.5 font-mono tabular-nums">
                    <span className="text-3xl font-bold text-[#5B5CE6]">{focusSummary.total}</span>
                    <span className="text-xs font-semibold text-[#5B5CE6]/80">项</span>
                  </div>
                  <div className="mt-1.5 text-xs text-slate-600 font-mono tabular-nums">
                    P0 {focusSummary.p0Count} · P1 {focusSummary.p1Count} · P2 {focusSummary.p2Count}
                  </div>
                </div>

                <div className="relative overflow-hidden rounded-[16px] p-5 bg-gradient-to-br from-[#FFF1F2] to-[#FFE4E8] border border-[#FECDD3]">
                  <div className="pointer-events-none absolute -bottom-7 -right-7 w-24 h-24 rounded-full border border-[#D93F4C]/15" />
                  <div className="text-xs font-semibold text-[#475569]">P0 优先修复占比</div>
                  <div className="mt-2.5 flex items-baseline gap-2 font-mono tabular-nums">
                    <span className="text-3xl font-bold text-[#D93F4C]">{focusSummary.p0Pct}%</span>
                    <span className="text-xs font-semibold text-[#D93F4C]/80">
                      ({focusSummary.p0Count} / {focusSummary.total})
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs text-slate-600">
                    {focusSummary.p0Count > 0 ? '建议首轮优先止血与补齐关键依据' : '当前切片暂无 P0 紧急缺陷'}
                  </div>
                </div>

                <div className="relative overflow-hidden rounded-[16px] p-5 bg-gradient-to-br from-[#EDF5FF] to-[#E1ECFF] border border-[#D0E2FF]">
                  <div className="pointer-events-none absolute -bottom-7 -right-7 w-24 h-24 rounded-full border border-[#1D56D8]/15" />
                  <div className="text-xs font-semibold text-[#475569]">涉及核心优化维度</div>
                  <div className="mt-2.5 flex items-baseline gap-1.5 font-mono tabular-nums">
                    <span className="text-3xl font-bold text-[#1D56D8]">
                      {focusSummary.domainBreakdown.length}
                    </span>
                    <span className="text-xs font-semibold text-[#1D56D8]/80">类维度</span>
                  </div>
                  <div className="mt-1.5 text-xs text-slate-600 truncate">
                    {focusSummary.domainBreakdown
                      .slice(0, 3)
                      .map((d) => d.domain)
                      .join(' · ')}
                  </div>
                </div>

                <div className="relative overflow-hidden rounded-[16px] p-5 bg-gradient-to-br from-[#ECFDF6] to-[#DCFCEB] border border-[#C6F4DF]">
                  <div className="pointer-events-none absolute -bottom-7 -right-7 w-24 h-24 rounded-full border border-[#0E8F6B]/15" />
                  <div className="text-xs font-semibold text-[#475569]">覆盖 AI 引擎与采购角色</div>
                  <div className="mt-2.5 flex items-baseline gap-1.5 font-mono tabular-nums">
                    <span className="text-2xl font-bold text-[#0E8F6B]">
                      {focusSummary.platforms.length > 0 ? focusSummary.platforms.length : batch.platformMetrics.length} 引擎
                    </span>
                    <span className="text-slate-400 text-sm">/</span>
                    <span className="text-2xl font-bold text-[#0E8F6B]">
                      {focusSummary.personas.length > 0 ? focusSummary.personas.length : availablePersonas.length} 人设
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs text-slate-600 truncate">
                    {focusSummary.platforms.length > 0
                      ? focusSummary.platforms.join(' · ')
                      : activeSliceTitle}
                  </div>
                </div>
              </div>

              {/* 2-Column Executive Synthesis & Distribution Panel */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                {/* Left: Comprehensive Strategy Synthesis + 3-Stage Clickable Progression */}
                <div className="lg:col-span-7 rounded-[14px] border border-[#E6ECF5] bg-[#FAFBFD] p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-[#0F172A]">综合策略统筹</h4>
                      <span className="text-xs text-slate-500">基于当前 {focusSummary.total} 项建议自动聚合</span>
                    </div>
                    <p className="text-sm text-[#243553] leading-7">{focusSummary.synthesisText}</p>
                  </div>

                  {/* 3-Stage Progression Roadmap Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    {[
                      {
                        key: 'P0' as const,
                        stage: '阶段 01',
                        title: 'P0 止血修复',
                        count: focusSummary.p0Count,
                        desc: '优先消除高危缺口与事实偏差',
                        topBorder: 'border-t-[#E11D48]',
                        textAccent: 'text-[#D93F4C]',
                        activeRing: 'border-[#E11D48] bg-[#FFF8F8]',
                      },
                      {
                        key: 'P1' as const,
                        stage: '阶段 02',
                        title: 'P1 短板攻坚',
                        count: focusSummary.p1Count,
                        desc: '补齐重点人设与引擎结构化依据',
                        topBorder: 'border-t-[#D97706]',
                        textAccent: 'text-[#D97706]',
                        activeRing: 'border-[#D97706] bg-[#FFFDF5]',
                      },
                      {
                        key: 'P2' as const,
                        stage: '阶段 03',
                        title: 'P2 长效巩固',
                        count: focusSummary.p2Count,
                        desc: '沉淀第三方权威信源与位次护城河',
                        topBorder: 'border-t-[#2563EB]',
                        textAccent: 'text-[#1D56D8]',
                        activeRing: 'border-[#2563EB] bg-[#F5F9FF]',
                      },
                    ].map((st) => {
                      const active = focusPriorityFilter === st.key;
                      return (
                        <button
                          key={st.key}
                          type="button"
                          onClick={() =>
                            setFocusPriorityFilter((prev) => (prev === st.key ? 'ALL' : st.key))
                          }
                          className={`text-left rounded-xl border border-t-[3px] ${st.topBorder} p-3.5 transition-colors cursor-pointer ${
                            active
                              ? st.activeRing
                              : 'border-[#E6ECF5] bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-semibold text-slate-400">
                              {st.stage}
                            </span>
                            <span className={`font-mono tabular-nums text-xs font-bold ${st.textAccent}`}>
                              {st.count} 项
                            </span>
                          </div>
                          <div className="mt-1 text-sm font-bold text-[#0F172A]">{st.title}</div>
                          <p className="mt-1 text-xs text-slate-500 leading-relaxed">{st.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right: Priority Ratio Stacked Bar & Domain Distribution Bars */}
                <div className="lg:col-span-5 rounded-[14px] border border-[#E6ECF5] bg-white p-5 flex flex-col justify-between gap-5">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#0F172A] text-sm">优先级结构分布</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        共 {focusSummary.total} 项
                      </span>
                    </div>
                    <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden flex">
                      {focusSummary.p0Pct > 0 && (
                        <div
                          style={{ width: `${focusSummary.p0Pct}%` }}
                          className="h-full bg-[#E11D48] transition-all"
                          title={`P0：${focusSummary.p0Count} 项 (${focusSummary.p0Pct}%)`}
                        />
                      )}
                      {focusSummary.p1Pct > 0 && (
                        <div
                          style={{ width: `${focusSummary.p1Pct}%` }}
                          className="h-full bg-[#F59E0B] transition-all"
                          title={`P1：${focusSummary.p1Count} 项 (${focusSummary.p1Pct}%)`}
                        />
                      )}
                      {focusSummary.p2Pct > 0 && (
                        <div
                          style={{ width: `${focusSummary.p2Pct}%` }}
                          className="h-full bg-[#3B82F6] transition-all"
                          title={`P2：${focusSummary.p2Count} 项 (${focusSummary.p2Pct}%)`}
                        />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 font-mono tabular-nums">
                      <span className="text-[#D93F4C] font-semibold">
                        P0 优先 {focusSummary.p0Count} ({focusSummary.p0Pct}%)
                      </span>
                      <span className="text-[#D97706] font-semibold">
                        P1 重点 {focusSummary.p1Count} ({focusSummary.p1Pct}%)
                      </span>
                      <span className="text-[#1D56D8] font-semibold">
                        P2 巩固 {focusSummary.p2Count} ({focusSummary.p2Pct}%)
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-3 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-[#0F172A]">优化维度分布</span>
                      {focusDomainFilter !== 'ALL' && (
                        <button
                          type="button"
                          onClick={() => setFocusDomainFilter('ALL')}
                          className="no-print text-xs font-semibold text-[#5B5CE6] hover:underline cursor-pointer"
                        >
                          清除维度筛选
                        </button>
                      )}
                    </div>
                    <div className="space-y-2.5">
                      {focusSummary.domainBreakdown.map((d, idx) => {
                        const active = focusDomainFilter === d.domain;
                        const barColors = [
                          'bg-[#5B5CE6]',
                          'bg-[#1D56D8]',
                          'bg-[#0D9488]',
                          'bg-[#D97706]',
                          'bg-[#D93F4C]',
                        ];
                        return (
                          <button
                            key={d.domain}
                            type="button"
                            onClick={() =>
                              setFocusDomainFilter((prev) => (prev === d.domain ? 'ALL' : d.domain))
                            }
                            className={`w-full text-left rounded-lg px-2.5 py-1.5 transition-colors cursor-pointer ${
                              active ? 'bg-[#F1EEFF]' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span
                                className={`font-semibold ${
                                  active ? 'text-[#5B5CE6]' : 'text-[#0F172A]'
                                }`}
                              >
                                {d.domain}
                              </span>
                              <span className="font-mono tabular-nums text-slate-500">
                                {d.count} 项 · {d.pct}%
                              </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                              <div
                                style={{ width: `${Math.max(8, d.pct)}%` }}
                                className={`h-full rounded-full ${barColors[idx % barColors.length]}`}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 02 本期优化重点明细 + 交互筛选栏 */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-lg bg-[#F1EEFF] text-[#5B5CE6] font-mono text-xs font-bold inline-flex items-center justify-center shrink-0">
                    02
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-[#0F172A]">本期优化重点明细</h3>
                    <p className="text-xs text-slate-500">
                      按 P0 / P1 / P2 优先级定位具体采购角色、业务阶段与 AI 引擎缺口，并给出 Agent 可执行落地方法。
                    </p>
                  </div>
                </div>

                {/* Segmented Priority & Domain Filters */}
                <div className="no-print flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center p-1 rounded-lg bg-[#F4F6FA] border border-[#E6ECF5] text-xs">
                    {(
                      [
                        { id: 'ALL', label: `全部 (${focusSummary.total})` },
                        { id: 'P0', label: `P0 (${focusSummary.p0Count})` },
                        { id: 'P1', label: `P1 (${focusSummary.p1Count})` },
                        { id: 'P2', label: `P2 (${focusSummary.p2Count})` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFocusPriorityFilter(tab.id)}
                        className={`px-2.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          focusPriorityFilter === tab.id
                            ? 'bg-white text-[#0F172A] font-semibold shadow-xs'
                            : 'text-slate-600 hover:text-[#0F172A]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {focusSummary.domainBreakdown.length > 1 && (
                    <select
                      aria-label="按优化维度筛选"
                      value={focusDomainFilter}
                      onChange={(e) => setFocusDomainFilter(e.target.value)}
                      className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#5B5CE6] cursor-pointer"
                    >
                      <option value="ALL">全部维度</option>
                      {focusSummary.domainBreakdown.map((d) => (
                        <option key={d.domain} value={d.domain}>
                          {d.domain} ({d.count})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {displayedFocusItems.length === 0 ? (
                <div className="rounded-[14px] border border-dashed border-[#CBD5E1] bg-[#FAFBFD] p-8 text-center space-y-2.5">
                  <p className="text-sm font-semibold text-[#0F172A]">
                    当前优先级与维度组合下暂无匹配优化建议
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setFocusPriorityFilter('ALL');
                      setFocusDomainFilter('ALL');
                    }}
                    className="no-print inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#5B5CE6] bg-[#F1EEFF] hover:bg-[#E7E2FF] rounded-lg cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    重置明细筛选
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {displayedFocusItems.map((item) => {
                    const prioMeta =
                      item.priority === 'P0'
                        ? {
                            badge: 'bg-[#FEECEC] text-[#D93F4C]',
                            label: 'P0 优先修复',
                            topBar: 'border-t-[#E11D48]',
                            headerBg: 'bg-[#FFF9F9]',
                          }
                        : item.priority === 'P1'
                        ? {
                            badge: 'bg-[#FEF3DF] text-[#D97706]',
                            label: 'P1 重点提升',
                            topBar: 'border-t-[#D97706]',
                            headerBg: 'bg-[#FFFDF6]',
                          }
                        : {
                            badge: 'bg-[#EAF2FF] text-[#1D56D8]',
                            label: 'P2 长效巩固',
                            topBar: 'border-t-[#2563EB]',
                            headerBg: 'bg-[#F8FBFF]',
                          };
                    const platformLabel = item.platform
                      ? platformFilterOptions.find((p) => p.id === item.platform)?.label ?? item.platform
                      : null;

                    return (
                      <article
                        key={item.id}
                        className={`rounded-[14px] border border-[#E2E8F0] border-t-[3px] ${prioMeta.topBar} bg-white overflow-hidden hover:border-[#CBD5E1] transition-colors`}
                      >
                        {/* Tinted Card Header Strip: Priority + Code + Target Metadata | Domain Label */}
                        <div
                          className={`px-5 sm:px-6 py-3 border-b border-slate-100 ${prioMeta.headerBg} flex flex-wrap items-center justify-between gap-2`}
                        >
                          <div className="flex flex-wrap items-center gap-3">
                            {isOpsEditable && !isFiltered ? (
                              <select
                                value={item.priority}
                                onChange={(e) =>
                                  handleUpdateFocusCard(item.id, {
                                    priority: e.target.value as OptimizationFocusItem['priority'],
                                  })
                                }
                                className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer focus:outline-none ${prioMeta.badge}`}
                              >
                                <option value="P0">P0</option>
                                <option value="P1">P1</option>
                                <option value="P2">P2</option>
                              </select>
                            ) : (
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold whitespace-nowrap ${prioMeta.badge}`}
                              >
                                {prioMeta.label}
                              </span>
                            )}
                            <span className="font-mono text-sm font-semibold text-[#0F172A]">
                              {item.code}
                            </span>
                            {(platformLabel || item.persona) && (
                              <span className="text-xs text-slate-500">
                                {[item.persona, platformLabel].filter(Boolean).join(' · ')}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-3">
                            {isOpsEditable && !isFiltered ? (
                              <>
                                <input
                                  type="text"
                                  value={item.domainLabel}
                                  onChange={(e) =>
                                    handleUpdateFocusCard(item.id, { domainLabel: e.target.value })
                                  }
                                  className="w-24 text-right text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded px-2 py-1 focus:outline-none focus:border-[#5B5CE6]"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleDeleteFocusCard(item.id)}
                                  className="no-print text-slate-400 hover:text-rose-600 cursor-pointer"
                                  title="删除该条优化重点"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <span className="text-xs font-semibold text-slate-500">
                                {item.domainLabel}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Card Body: Problem Diagnosis + Agent Action Method Panel */}
                        <div className="p-5 sm:px-6 sm:py-5 space-y-4">
                          {isOpsEditable && !isFiltered ? (
                            <textarea
                              rows={2}
                              value={item.problemStatement}
                              onChange={(e) =>
                                handleUpdateFocusCard(item.id, { problemStatement: e.target.value })
                              }
                              className="w-full px-3.5 py-2.5 text-[15px] font-bold text-[#0F172A] bg-[#FAFBFD] border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#5B5CE6] leading-relaxed"
                            />
                          ) : (
                            <h4 className="text-[16px] sm:text-[17px] font-bold text-[#0F172A] leading-relaxed">
                              {item.problemStatement}
                            </h4>
                          )}

                          {/* Agent Action Execution Box */}
                          <div className="rounded-xl bg-[#F7F9FF] border border-[#E2EAFA] px-4 py-3.5 space-y-1.5">
                            <div className="text-xs font-bold text-[#1D56D8]">
                              Agent 建议执行方法
                            </div>
                            {isOpsEditable && !isFiltered ? (
                              <textarea
                                rows={2}
                                value={item.agentMethod}
                                onChange={(e) =>
                                  handleUpdateFocusCard(item.id, { agentMethod: e.target.value })
                                }
                                className="w-full px-3 py-2 text-sm text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#5B5CE6] leading-relaxed"
                              />
                            ) : (
                              <p className="text-sm text-[#243553] leading-7">{item.agentMethod}</p>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 03 下一阶段推进排期与验收节点（仅非切片下的 OPS_DEEP / SALES_MID） */}
            {!isFiltered && report.tier !== 'CLIENT_BASIC' && (
              <div className="pt-5 border-t border-slate-100 space-y-4">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-lg bg-[#EDF3FF] text-[#1D56D8] font-mono text-xs font-bold inline-flex items-center justify-center shrink-0">
                    03
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-[#0F172A]">下一阶段推进排期与验收节点</h3>
                    <p className="text-xs text-slate-500">
                      结合上述优化重点明确下周期交付里程碑与复测验收口径。
                    </p>
                  </div>
                </div>

                {isOpsEditable ? (
                  <div className="p-5 rounded-[14px] border border-[#D4E2FF] bg-[#F7FAFF] space-y-2">
                    <div className="text-xs font-semibold text-[#1D56D8]">
                      编辑排期节点（使用中文分号「；」分隔多个阶段，展示端将自动生成分步里程碑卡片）
                    </div>
                    <textarea
                      rows={3}
                      value={snapshot.serviceDelivery.nextPhasePlan}
                      onChange={(e) => onUpdateServiceDelivery?.('nextPhasePlan', e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#5B5CE6] leading-relaxed"
                    />
                  </div>
                ) : nextPhaseMilestones.length >= 2 ? (
                  <div
                    className={`grid grid-cols-1 gap-3.5 ${
                      nextPhaseMilestones.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'
                    }`}
                  >
                    {nextPhaseMilestones.map((ms) => (
                      <div
                        key={ms.step}
                        className="rounded-[14px] border border-[#D8E5FF] bg-gradient-to-b from-[#F7FAFF] to-white p-5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-[#1D56D8]">
                            STEP {ms.step}
                          </span>
                          <span className="text-xs font-semibold text-[#0F172A]">{ms.title}</span>
                        </div>
                        <p className="text-sm text-[#243553] leading-relaxed">{ms.detail}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-5 rounded-[14px] border border-[#D4E2FF] bg-[#F4F8FF]">
                    <p className="text-sm text-[#1E2E4A] leading-7 whitespace-pre-wrap">
                      {snapshot.serviceDelivery.nextPhasePlan}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </ModuleShell>

      {/* ====================================================================
          Raw AI Answer Evidence Slide-Over Drawer (Full Exact Algorithm Fields)
      ==================================================================== */}
      {selectedEvidence && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/50 flex justify-end">
          <div className="bg-white w-full max-w-xl h-full flex flex-col border-l border-slate-200 shadow-2xl">
            <div className="px-6 py-4 bg-[#0B1732] text-white flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-blue-300 font-mono">
                  原始回答算法字段溯源 · {selectedEvidence.id}
                </div>
                <h3 className="text-base font-bold mt-0.5">
                  {selectedEvidence.platformLabel} · {selectedEvidence.persona}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvidence(null)}
                className="p-1.5 text-slate-300 hover:text-white rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-sm flex-1">
              <div>
                <div className="text-xs text-slate-400">监测提问</div>
                <div className="mt-1 text-base font-bold text-[#0B1732] leading-relaxed">
                  {selectedEvidence.questionText}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-400">isMentioned</div>
                  <div className="font-bold text-[#0B1732] mt-1">
                    {selectedEvidence.isMentioned === 1
                      ? `1（${selectedEvidence.mentionCount}次）`
                      : '0（未提及）'}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-400">recommendTendency</div>
                  <div className="font-bold text-[#0B1732] mt-1">
                    {formatRecommendTendency(selectedEvidence.recommendTendency)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-400">brandRank / Total</div>
                  <div className="font-mono font-bold text-[#0B1732] mt-1">
                    {selectedEvidence.hasRank === 1 && selectedEvidence.brandRank !== null
                      ? `#${selectedEvidence.brandRank} / ${selectedEvidence.rankTotal ?? '-'}`
                      : 'null'}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-400">isOfficialCited</div>
                  <div className="font-bold text-[#0B1732] mt-1">
                    {selectedEvidence.isOfficialCited === 1 ? '1（已引用）' : '0（未引用）'}
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#F8FAFF] border border-[#DFE6F0] space-y-2">
                <div className="text-xs text-slate-500 font-semibold">AI 原始回答摘录</div>
                <p className="text-sm text-slate-800 leading-7 whitespace-pre-wrap">
                  {selectedEvidence.answerExcerpt}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-slate-500 font-semibold">首次出现品牌序列 (brands)</div>
                  <div className="font-mono text-[#0B1732]">
                    {selectedEvidence.brands.length ? selectedEvidence.brands.join(' → ') : '[]'}
                  </div>
                  <div className="text-slate-500 font-mono">
                    top1={selectedEvidence.top1} · top3={selectedEvidence.top3} · top5={selectedEvidence.top5}
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-slate-500 font-semibold">引用信源域名 (isCitable={selectedEvidence.isCitable})</div>
                  <div className="font-mono text-[#1D56D8] break-all">
                    {selectedEvidence.citedDomains.join(' · ')}
                  </div>
                </div>
              </div>

              {selectedEvidence.recommendReason && (
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-xs text-slate-500 font-semibold">推荐倾向说明 (recommendReason)</div>
                  <p className="text-sm text-slate-800 leading-relaxed">{selectedEvidence.recommendReason}</p>
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 space-y-2.5">
                <div className="text-xs text-slate-500 font-semibold">
                  算法舆情与事实核验输出（未提及置 NULL）
                </div>
                <div className="text-sm text-slate-800 flex flex-wrap gap-x-4 gap-y-1">
                  <span>
                    sentiment：<strong className="font-bold">{formatSentiment(selectedEvidence.sentiment)}</strong>
                  </span>
                  <span>
                    sentimentScore：
                    <strong className="font-mono font-bold">
                      {selectedEvidence.sentimentScore !== null ? `${selectedEvidence.sentimentScore} 分` : 'NULL'}
                    </strong>
                  </span>
                </div>
                <div className="text-xs text-slate-700 space-y-1">
                  <div>
                    <span className="font-mono text-[#14966E] font-semibold">positiveKeywords:</span>{' '}
                    {selectedEvidence.positiveKeywords?.length
                      ? selectedEvidence.positiveKeywords.join('、')
                      : selectedEvidence.positiveKeywords === null
                      ? 'NULL'
                      : '[]'}
                  </div>
                  <div>
                    <span className="font-mono text-[#D35B67] font-semibold">negativeKeywords:</span>{' '}
                    {selectedEvidence.negativeKeywords?.length
                      ? selectedEvidence.negativeKeywords.join('、')
                      : selectedEvidence.negativeKeywords === null
                      ? 'NULL'
                      : '[]'}
                  </div>
                  <div>
                    <span className="font-mono text-slate-600 font-semibold">pos_type / neg_type:</span>{' '}
                    {selectedEvidence.pos_type ? JSON.stringify(selectedEvidence.pos_type) : 'NULL'} /{' '}
                    {selectedEvidence.neg_type ? JSON.stringify(selectedEvidence.neg_type) : 'NULL'}
                  </div>
                </div>
                {report.tier !== 'CLIENT_BASIC' && (
                  <div className="text-sm text-slate-700 pt-2 border-t border-slate-100 space-y-1">
                    <div>
                      factStatus：<strong className="font-bold">{formatFactStatus(selectedEvidence.factStatus)}</strong> ·
                      factSubStatus：
                      <strong className="font-mono text-[#1D56D8]">
                        {selectedEvidence.factSubStatus ? FACT_SUB_LABEL[selectedEvidence.factSubStatus] : 'NULL'}
                      </strong>
                    </div>
                    {selectedEvidence.factReason && (
                      <p className="text-xs text-slate-600 leading-relaxed">
                        factReason：{selectedEvidence.factReason}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 text-xs text-slate-400 font-mono">
                采集时间：{selectedEvidence.collectedAt} · 采集途径：
                {selectedEvidence.fromCache ? '命中 7 天匿名缓存' : '当批次实采'} · 数据版本：{batch.dataVersion}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
