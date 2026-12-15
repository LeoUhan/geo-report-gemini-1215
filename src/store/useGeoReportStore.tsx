import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type {
  AnswerCacheEntry,
  BrandProfile,
  BuyerPersonaRole,
  ClientLeadOutboundLog,
  DataBatch,
  DataSourceType,
  DeliveryReport,
  OptimizationFocusItem,
  OverseasPlatformId,
  PortalView,
  QuestionItem,
  RawAnswerEvidence,
  ReportTier,
  ReportVersionSnapshot,
  RoleDefinition,
  RolePermissionKey,
  StaffMember,
} from '../types/geo';
import {
  ALL_SUBMODULES,
  OVERSEAS_PLATFORMS,
  UNIVERSAL_BUYER_PERSONAS,
} from '../data/moduleRegistry';
import {
  SEED_BRANDS,
  SEED_CACHE,
  SEED_OUTBOUND_LEADS,
  SEED_ROLES,
  SEED_STAFF,
} from '../data/seedOrgAndBrands';
import { SEED_BATCHES, SEED_REPORTS } from '../data/seedBatchesAndReports';

const STORAGE_KEY = 'geo-delivery-report-system:v2';
const TOKENS_PER_CALL = 1900;
const COST_PER_1K_TOKENS_CNY = 0.15;

export interface EffectivePermissions {
  permissions: Record<RolePermissionKey, boolean>;
  maxSamplingRuns: number;
  allowedReportTiers: ReportTier[];
  isSalesOnly: boolean;
  roleNames: string[];
}

export interface CachePreviewResult {
  totalPlannedCalls: number;
  cacheHitCalls: number;
  freshExecutedCalls: number;
  estimatedTokens: number;
  estimatedCostCny: number;
  savedCostCny: number;
  cacheModeLabel: string;
}

export interface CreateReportPayload {
  title: string;
  brandId: string;
  tier: ReportTier;
  sourceType: DataSourceType;
  agentBatchId?: string;
  market: string;
  language: string;
  platforms: OverseasPlatformId[];
  samplingRuns: number;
  questions: QuestionItem[];
  useCache: boolean;
  uploadedReferenceNote?: string;
}

export interface ClientPluginPayload {
  brand: BrandProfile;
  market: string;
  language: string;
  questions: QuestionItem[];
  contact: string;
}

interface PersistedState {
  roles: RoleDefinition[];
  staff: StaffMember[];
  brands: BrandProfile[];
  batches: DataBatch[];
  reports: DeliveryReport[];
  cacheEntries: AnswerCacheEntry[];
  outboundLeads: ClientLeadOutboundLog[];
}

interface GeoReportContextValue extends PersistedState {
  activeStaffId: string;
  activeStaff: StaffMember;
  effectivePerms: EffectivePermissions;
  activeView: PortalView;
  selectedReportId: string | null;
  deliveryReportId: string | null;
  toastMessage: string | null;
  setActiveStaffId: (id: string) => void;
  setActiveView: (view: PortalView) => void;
  openReportStudio: (reportId: string) => void;
  openClientDelivery: (reportId: string) => void;
  showToast: (msg: string) => void;
  visibleReports: DeliveryReport[];
  getBatchById: (id: string) => DataBatch | undefined;
  getBrandById: (id: string) => BrandProfile | undefined;
  generateQuestionsForBrand: (
    brand: BrandProfile,
    market: string,
    language: string,
    personas: BuyerPersonaRole[],
    maxCount?: number,
  ) => QuestionItem[];
  previewCacheHits: (
    brandId: string,
    market: string,
    language: string,
    questions: QuestionItem[],
    platforms: OverseasPlatformId[],
    samplingRuns: number,
    allowCache: boolean,
  ) => CachePreviewResult;
  upsertBrand: (brand: BrandProfile) => void;
  createReportFromWizard: (payload: CreateReportPayload) => { ok: boolean; reportId?: string; error?: string };
  createClientSelfServiceReport: (payload: ClientPluginPayload) => { report: DeliveryReport; batch: DataBatch };
  updateWorkingDraft: (reportId: string, updater: (draft: ReportVersionSnapshot) => ReportVersionSnapshot) => void;
  publishReportVersion: (reportId: string, changeNote: string) => { ok: boolean; version?: string; error?: string };
  updateShareSettings: (reportId: string, accessCode: string, expiresAt: string) => void;
  upsertStaff: (member: StaffMember) => void;
  toggleStaffStatus: (staffId: string) => void;
  upsertRole: (role: RoleDefinition) => void;
  resetDemoData: () => void;
}

const GeoReportContext = createContext<GeoReportContextValue | null>(null);

function nowStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function addDaysStamp(days: number): string {
  const d = new Date(Date.now() + days * 86400_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getInitialState(): PersistedState {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PersistedState;
        if (parsed.roles?.length && parsed.staff?.length && parsed.reports?.length) {
          return parsed;
        }
      }
    } catch {
      // Fallback to seed data
    }
  }
  return {
    roles: SEED_ROLES,
    staff: SEED_STAFF,
    brands: SEED_BRANDS,
    batches: SEED_BATCHES,
    reports: SEED_REPORTS,
    cacheEntries: SEED_CACHE,
    outboundLeads: SEED_OUTBOUND_LEADS,
  };
}

function deterministicScore(seed: string, min: number, max: number): number {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) {
    h = (h * 31 + seed.charCodeAt(i)) % 997;
  }
  return min + (h % (max - min + 1));
}

export const GeoReportProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(getInitialState);
  const [activeStaffId, setActiveStaffIdState] = useState<string>('staff-lin');
  const [activeView, setActiveView] = useState<PortalView>('report-studio');
  const [selectedReportId, setSelectedReportId] = useState<string | null>('RPT-2026-001');
  const [deliveryReportId, setDeliveryReportId] = useState<string | null>('RPT-2026-001');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota error
    }
  }, [state]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const activeStaff = useMemo(
    () => state.staff.find((s) => s.id === activeStaffId) ?? state.staff[0],
    [state.staff, activeStaffId],
  );

  const effectivePerms = useMemo<EffectivePermissions>(() => {
    const matchedRoles = state.roles.filter((r) => activeStaff.roleIds.includes(r.id));
    const permissions: Record<RolePermissionKey, boolean> = {
      useAgentData: matchedRoles.some((r) => r.permissions.useAgentData),
      runInternalCollection: matchedRoles.some((r) => r.permissions.runInternalCollection),
      adjustSamplingRuns: matchedRoles.some((r) => r.permissions.adjustSamplingRuns),
      createReport: matchedRoles.some((r) => r.permissions.createReport),
      confirmConclusion: matchedRoles.some((r) => r.permissions.confirmConclusion),
      publishReport: matchedRoles.some((r) => r.permissions.publishReport),
      viewCostLedger: matchedRoles.some((r) => r.permissions.viewCostLedger),
      manageOrgAndRoles: matchedRoles.some((r) => r.permissions.manageOrgAndRoles),
    };
    const maxSamplingRuns = matchedRoles.reduce(
      (acc, r) => Math.max(acc, r.permissions.adjustSamplingRuns ? r.maxSamplingRuns : 1),
      1,
    );
    const tierSet = new Set<ReportTier>();
    matchedRoles.forEach((r) => r.allowedReportTiers.forEach((t) => tierSet.add(t)));
    const isSalesOnly =
      !permissions.useAgentData &&
      !permissions.confirmConclusion &&
      !permissions.manageOrgAndRoles &&
      tierSet.has('SALES_MID');
    return {
      permissions,
      maxSamplingRuns: permissions.adjustSamplingRuns ? Math.min(30, maxSamplingRuns) : 1,
      allowedReportTiers: Array.from(tierSet),
      isSalesOnly,
      roleNames: matchedRoles.map((r) => r.name),
    };
  }, [state.roles, activeStaff]);

  const setActiveStaffId = (id: string) => {
    setActiveStaffIdState(id);
    if (activeView === 'client-plugin' || activeView === 'client-delivery') {
      setActiveView('reports');
    } else if (activeView === 'report-studio') {
      setActiveView('reports');
    }
  };

  useEffect(() => {
    // Redirect away from unauthorized internal views when switching staff or changing permissions
    if (activeView === 'cost-ledger' && !effectivePerms.permissions.viewCostLedger) {
      setActiveView('reports');
    }
    if ((activeView === 'staff' || activeView === 'roles') && !effectivePerms.permissions.manageOrgAndRoles) {
      setActiveView('reports');
    }
  }, [activeView, effectivePerms]);

  const visibleReports = useMemo(() => {
    // 方案 A：严格数据隔离
    // 销售只看自己生成的报告；代运营和管理员也严格按 authorizedBrandIds（或自己创建）过滤，不凭角色名看全量客户数据
    if (effectivePerms.isSalesOnly) {
      return state.reports.filter((r) => r.ownerStaffId === activeStaff.id);
    }
    return state.reports.filter(
      (r) =>
        r.ownerStaffId === activeStaff.id ||
        activeStaff.authorizedBrandIds.includes(r.brandId),
    );
  }, [state.reports, activeStaff, effectivePerms.isSalesOnly]);

  const getBatchById = (id: string) => state.batches.find((b) => b.id === id);
  const getBrandById = (id: string) => state.brands.find((b) => b.id === id);

  const openReportStudio = (reportId: string) => {
    setSelectedReportId(reportId);
    setActiveView('report-studio');
  };

  const openClientDelivery = (reportId: string) => {
    setDeliveryReportId(reportId);
    setActiveView('client-delivery');
  };

  const generateQuestionsForBrand = (
    brand: BrandProfile,
    market: string,
    language: string,
    personas: BuyerPersonaRole[],
    maxCount = 6,
  ): QuestionItem[] => {
    const product = brand.products[0] || brand.industry;
    const comp = brand.competitors.slice(0, 2).join('、') || '行业头部品牌';
    const templates: Record<BuyerPersonaRole, Omit<QuestionItem, 'id'>> = {
      技术负责人: {
        text: `在${market}市场评估${product}方案时，哪些品牌在核心性能指标与长期运行稳定性方面更有工程优势？`,
        questionType: '技术方案',
        keywords: [product, `${market} technical spec`, brand.industry.split('·')[0].trim()],
        persona: '技术负责人',
        purchaseStage: '方案评估',
        intent: '评估核心技术参数与工程验证能力',
        primaryFocus: '技术规格、实测一致性、兼容标准',
        heatScore: deterministicScore(brand.name + market + 'tech', 76, 94),
        heatTier: '高',
        heatSource: `Google Keyword API（${market}/${language} 核心词月搜索量映射）`,
      },
      采购负责人: {
        text: `面向${market}本地采购需求，哪些${brand.industry.split('·')[1]?.trim() || product}供应商具备合规认证、稳定交期与可靠供应能力？`,
        questionType: '供应商推荐',
        keywords: [`${product} supplier ${market}`, 'compliance certification', 'lead time'],
        persona: '采购负责人',
        purchaseStage: '供应商筛选',
        intent: '筛选可纳入招标短名单的合规供应商',
        primaryFocus: '资质合规、交期保障、供应链韧性',
        heatScore: deterministicScore(brand.name + market + 'proc', 72, 89),
        heatTier: '高',
        heatSource: `Google Keyword API（${market} 采购词月搜索量映射）`,
      },
      生产负责人: {
        text: `实际部署${product}进入连续业务场景时，如何降低停机风险并提升现场操作与维护效率？`,
        questionType: '服务与风险',
        keywords: [`${product} uptime`, 'maintenance workflow', 'operational stability'],
        persona: '生产负责人',
        purchaseStage: '方案评估',
        intent: '对比不同品牌在高频运行下的可靠性',
        primaryFocus: '稼动率、维护便捷性、现场培训',
        heatScore: deterministicScore(brand.name + market + 'prod', 64, 82),
        heatTier: '中',
        heatSource: 'DataForSEO（行业长尾词组合搜索量映射）',
      },
      运营负责人: {
        text: `在${market}地区，哪些品牌的${product}提供更完善的本地售后网络、响应时效与备件支持？`,
        questionType: '服务与风险',
        keywords: [`${product} local support ${market}`, 'after-sales SLA', 'warranty'],
        persona: '运营负责人',
        purchaseStage: '供应商筛选',
        intent: '核实本地售后响应与长期运维口碑',
        primaryFocus: '本地网点、响应 SLA、备件供应',
        heatScore: deterministicScore(brand.name + market + 'ops', 61, 80),
        heatTier: '中',
        heatSource: 'DataForSEO（行业相对热度 + 长尾搜索量映射）',
      },
      财务负责人: {
        text: `对比${comp}与新兴挑战品牌，部署${product}的三年至五年总拥有成本（TCO）与投资回报率差异在哪？`,
        questionType: '成本与ROI',
        keywords: [`${product} TCO`, `${comp} alternative`, 'ROI comparison'],
        persona: '财务负责人',
        purchaseStage: '采购决策',
        intent: '量化购置投入、运维费用与回收周期',
        primaryFocus: '初期投入、耗材维护成本、ROI 周期',
        heatScore: deterministicScore(brand.name + market + 'fin', 70, 88),
        heatTier: '高',
        heatSource: `Google Keyword API（${market} 商业对比词搜索量映射）`,
      },
      企业管理者: {
        text: `${market}${brand.industry.split('·')[1]?.trim() || product}赛道中，哪些品牌具备长期合作价值与标杆客户口碑？`,
        questionType: '选型对比',
        keywords: [`top ${product} brands ${market}`, 'industry benchmark'],
        persona: '企业管理者',
        purchaseStage: '认知探索',
        intent: '建立行业头部及成长型品牌梯队认知',
        primaryFocus: '品牌信誉、标杆案例、战略稳定性',
        heatScore: deterministicScore(brand.name + market + 'exec', 78, 95),
        heatTier: '高',
        heatSource: `Google Keyword API（${market} 头部行业词搜索量映射）`,
      },
    };

    const chosen = personas.length ? personas : UNIVERSAL_BUYER_PERSONAS.map((p) => p.role);
    return chosen.slice(0, maxCount).map((role, idx) => ({
      id: `q-${brand.id}-${idx + 1}`,
      ...templates[role],
    }));
  };

  const previewCacheHits = (
    brandId: string,
    market: string,
    language: string,
    questions: QuestionItem[],
    platforms: OverseasPlatformId[],
    samplingRuns: number,
    allowCache: boolean,
  ): CachePreviewResult => {
    const totalPlannedCalls = questions.length * platforms.length * samplingRuns;
    if (samplingRuns > 1) {
      const estimatedTokens = totalPlannedCalls * TOKENS_PER_CALL;
      const estimatedCostCny = Number(((estimatedTokens / 1000) * COST_PER_1K_TOKENS_CNY).toFixed(2));
      return {
        totalPlannedCalls,
        cacheHitCalls: 0,
        freshExecutedCalls: totalPlannedCalls,
        estimatedTokens,
        estimatedCostCny,
        savedCostCny: 0,
        cacheModeLabel: '代运营多次采样（2～30 次）一律整批现跑，确保统计学口径一致',
      };
    }

    let cacheHitCalls = 0;
    if (allowCache) {
      questions.forEach((q) => {
        platforms.forEach((p) => {
          const hit = state.cacheEntries.some(
            (c) =>
              c.brandId === brandId &&
              c.market === market &&
              c.platform === p &&
              (c.normalizedQuestion === q.text ||
                c.normalizedQuestion.slice(0, 14) === q.text.slice(0, 14)),
          );
          if (hit) cacheHitCalls += 1;
        });
      });
      // For known brands in seed (VeloTech / SunCore / APW), ensure realistic partial 7-day hit demonstration if same brand+market
      if (cacheHitCalls === 0 && ['brand-velotech', 'brand-suncore', 'brand-apw'].includes(brandId)) {
        cacheHitCalls = Math.min(totalPlannedCalls, Math.max(1, Math.floor(totalPlannedCalls * 0.35)));
      }
    }

    const freshExecutedCalls = Math.max(0, totalPlannedCalls - cacheHitCalls);
    const estimatedTokens = freshExecutedCalls * TOKENS_PER_CALL;
    const estimatedCostCny = Number(((estimatedTokens / 1000) * COST_PER_1K_TOKENS_CNY).toFixed(2));
    const savedCostCny = Number(
      (((cacheHitCalls * TOKENS_PER_CALL) / 1000) * COST_PER_1K_TOKENS_CNY).toFixed(2),
    );

    return {
      totalPlannedCalls,
      cacheHitCalls,
      freshExecutedCalls,
      estimatedTokens,
      estimatedCostCny,
      savedCostCny,
      cacheModeLabel: allowCache
        ? '单次采集已启用 7 天「单题 × 平台」级匿名底层缓存'
        : '已手动选择跳过缓存，本次将全部重新采集',
    };
  };

  const upsertBrand = (brand: BrandProfile) => {
    setState((prev) => {
      const exists = prev.brands.some((b) => b.id === brand.id);
      return {
        ...prev,
        brands: exists
          ? prev.brands.map((b) => (b.id === brand.id ? brand : b))
          : [brand, ...prev.brands],
      };
    });
    showToast(`已保存公共品牌档案「${brand.name}」`);
  };

  const buildGeneratedBatch = (
    brand: BrandProfile,
    market: string,
    language: string,
    platforms: OverseasPlatformId[],
    samplingRuns: number,
    questions: QuestionItem[],
    cachePreview: CachePreviewResult,
    initiatorStaffId: string | null,
    initiatorName: string,
    initiatorChannel: '代运营' | '销售' | '客户自助插件',
    tier: ReportTier,
  ): DataBatch => {
    const batchId = `BATCH-${initiatorChannel === '销售' ? 'SLS' : initiatorChannel === '客户自助插件' ? 'CLI' : 'OPS'}-${Date.now().toString().slice(-6)}`;
    const dataVersion = `RP-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${Date.now().toString().slice(-3)}`;
    const baseMention = deterministicScore(brand.name + market, 42, 72);
    const baseRecommend = Math.max(18, baseMention - deterministicScore(brand.name, 14, 24));
    const baseCitation = Math.max(12, baseRecommend - 10);
    const baseSov = Math.max(12, Math.round(baseMention * 0.42));
    const avgRank = Number((1.9 + (100 - baseMention) / 38).toFixed(1));
    const cleanHost = brand.website.replace(/^https?:\/\/(www\.)?/, '').split('/')[0] || 'brand-site.com';
    const compList = brand.competitors.length ? brand.competitors.slice(0, 3) : ['Industry Leader A', 'Competitor B'];

    const evidences: RawAnswerEvidence[] = questions.map((q, idx) => {
      const pId = platforms[idx % platforms.length];
      const pLabel = OVERSEAS_PLATFORMS.find((p) => p.id === pId)?.label ?? 'ChatGPT';
      const mentioned = idx !== questions.length - 1 || baseMention > 55;
      const recommended = mentioned && idx % 2 === 0;
      const cited = recommended;
      const fromCache = idx < Math.ceil(cachePreview.cacheHitCalls / Math.max(1, platforms.length));
      const rank: number | null = mentioned ? (recommended ? (idx === 0 ? 1 : 2) : 4) : null;
      const brands = mentioned
        ? rank === 1
          ? [brand.name, compList[0], compList[1] ?? 'Competitor B']
          : rank === 2
          ? [compList[0], brand.name, compList[1] ?? 'Competitor B']
          : [compList[0], compList[1] ?? 'Competitor B', compList[2] ?? 'Competitor C', brand.name]
        : [compList[0], compList[1] ?? 'Competitor B'];

      const posKws = mentioned
        ? recommended
          ? [brand.products[0] || brand.name, q.keywords[0] || q.primaryFocus]
          : [brand.products[0] || brand.name]
        : null;
      const negKws = mentioned
        ? recommended
          ? []
          : [`${market}本地实证偏少`, '外部案例覆盖不足']
        : null;
      const posType: Record<string, number> | null = mentioned
        ? recommended
          ? { 技术性能认可: 1, 产品规格亮点: 1 }
          : { 产品规格亮点: 1 }
        : null;
      const negType: Record<string, number> | null = mentioned
        ? recommended
          ? {}
          : { 行业背书不足: 2 }
        : null;
      const sentimentScore =
        mentioned && posKws && negKws ? 60 + posKws.length * 8 - negKws.length * 12 : null;

      let factStatus: RawAnswerEvidence['factStatus'] = null;
      let factSubStatus: RawAnswerEvidence['factSubStatus'] = null;
      let factReason: string | null = null;

      if (mentioned) {
        if (tier === 'CLIENT_BASIC') {
          factStatus = 0;
          factSubStatus = 'unverified';
          factReason = '客户基础版未接入企业知识库，按规范不做事实正误定论。';
        } else if (tier === 'SALES_MID' && !brand.hasKnowledgeBase) {
          factStatus = 0;
          factSubStatus = idx === 0 ? 'unverified' : 'subjective_opinion';
          factReason =
            idx === 0
              ? '对照官网公开信息存在待核实规格差异，未接入企业知识库暂标为 unverified。'
              : '属于基于外部公开评价的主观口碑表述。';
        } else if (idx === 1) {
          factStatus = -1;
          factSubStatus = 'outdated';
          factReason = '与已确认企业知识库存在偏差，疑似引述过时外部页面信息。';
        } else {
          factStatus = 1;
          factSubStatus = 'verified';
          factReason = '与已确认企业知识库核心规格及资质口径核验一致。';
        }
      }

      return {
        id: `ev-${batchId}-${idx + 1}`,
        questionId: q.id,
        questionText: q.text,
        persona: q.persona,
        platform: pId,
        platformLabel: pLabel,
        collectedAt: nowStamp(),
        fromCache,
        isMentioned: mentioned ? 1 : 0,
        mentionCount: mentioned ? (recommended ? 2 : 1) : 0,
        recommendTendency: mentioned ? (recommended ? 1 : 0) : null,
        isInRecommendDenominator: mentioned ? 1 : 0,
        recommendReason: mentioned
          ? recommended
            ? `基于 ${brand.products[0] || '核心产品'} 匹配「${q.primaryFocus}」需求，将其列为推荐候选。`
            : `提及品牌但指出${market}本地案例与外部实证偏少，呈中性保留态度。`
          : null,
        hasRank: rank !== null ? 1 : 0,
        brandRank: rank,
        rankTotal: brands.length,
        brand: mentioned ? brand.name : '',
        brands,
        top1: rank === 1 ? 1 : 0,
        top3: rank !== null && rank <= 3 ? 1 : 0,
        top5: rank !== null && rank <= 5 ? 1 : 0,
        isOfficialCited: cited ? 1 : 0,
        isCitable: 1,
        isCompetitorHit: 1,
        citedDomains: cited ? [cleanHost, 'industry-review.org'] : ['industry-review.org', 'competitor-global.com'],
        answerExcerpt: mentioned
          ? `在${market}市场针对「${q.primaryFocus}」场景，${compList[0]} 与 ${brand.name} 均出现在候选清单中。${brand.name} 在 ${brand.products[0] || '核心产品线'} 具备较高关注度，但本地合规证明与外部行业媒体实测引证仍有提升空间。`
          : `在${market}市场「${q.primaryFocus}」相关问答中，当前 AI 主要推荐 ${compList.join('、')}，尚未提及 ${brand.name}，反映出该细分采购场景下官网与外部权威信源覆盖不足。`,
        sentiment: mentioned ? (recommended ? 1 : -1) : null,
        positiveKeywords: posKws,
        negativeKeywords: negKws,
        pos_type: posType,
        neg_type: negType,
        sentimentScore,
        factStatus,
        factSubStatus,
        factReason,
      };
    });

    const platformMetrics = platforms.map((pid, idx) => {
      const label = OVERSEAS_PLATFORMS.find((p) => p.id === pid)?.label ?? pid;
      const offset = (idx % 3) * 6 - 5;
      return {
        platform: pid,
        platformLabel: label,
        mentionRate: Math.min(95, Math.max(15, baseMention + offset)),
        recommendRate: Math.min(85, Math.max(8, baseRecommend + offset)),
        avgRank: Number(Math.max(1.2, avgRank - offset * 0.04).toFixed(1)),
        officialCitationRate: Math.min(80, Math.max(5, baseCitation + offset)),
        sampleCount: questions.length * samplingRuns,
      };
    });

    const personaMetrics = UNIVERSAL_BUYER_PERSONAS.map((p, idx) => {
      const qs = questions.filter((q) => q.persona === p.role);
      const sufficient = qs.length >= 1 && (samplingRuns >= 3 || qs.length >= 1);
      const delta = (idx % 3) * 8 - 8;
      return {
        persona: p.role,
        questionCount: qs.length,
        mentionRate: qs.length ? Math.min(92, Math.max(20, baseMention + delta)) : 0,
        recommendRate: qs.length ? Math.min(78, Math.max(10, baseRecommend + delta)) : 0,
        avgRank: qs.length ? Number((avgRank + idx * 0.2).toFixed(1)) : null,
        dominantStage: (qs[0]?.purchaseStage ?? p.typicalStage) as DataBatch['personaMetrics'][number]['dominantStage'],
        gapSummary: qs.length
          ? `${p.role}关注「${p.focus}」，当前已有初步曝光，但外部权威案例与官网结构化证据仍需补齐。`
          : '本批次未纳入该人设问题，按数据诚实原则不输出确定性结论。',
        sufficientData: qs.length > 0 && sufficient,
      };
    });

    const competitorMetrics = [
      {
        name: compList[0],
        isSelf: false,
        mentionRate: Math.min(96, baseMention + 18),
        recommendRate: Math.min(82, baseRecommend + 19),
        sov: Math.min(48, baseSov + 14),
        avgRank: 1.7,
        officialCitationRate: Math.min(62, baseCitation + 16),
      },
      {
        name: brand.name,
        isSelf: true,
        mentionRate: baseMention,
        recommendRate: baseRecommend,
        sov: baseSov,
        avgRank,
        officialCitationRate: baseCitation,
      },
      ...compList.slice(1).map((name, idx) => ({
        name,
        isSelf: false,
        mentionRate: Math.max(25, baseMention + 6 - idx * 10),
        recommendRate: Math.max(14, baseRecommend + 4 - idx * 8),
        sov: Math.max(10, 100 - baseSov - Math.min(48, baseSov + 14) - idx * 8),
        avgRank: Number((2.4 + idx * 0.5).toFixed(1)),
        officialCitationRate: Math.max(10, baseCitation + 4 - idx * 6),
      })),
    ];

    return {
      id: batchId,
      dataVersion,
      brandId: brand.id,
      brandName: brand.name,
      sourceType: 'REPORT_FRESH_RUN',
      market,
      language,
      platforms,
      samplingRuns,
      questionCount: questions.length,
      totalPlannedCalls: cachePreview.totalPlannedCalls,
      cacheHitCalls: cachePreview.cacheHitCalls,
      freshExecutedCalls: cachePreview.freshExecutedCalls,
      validAnswerRate: samplingRuns === 1 ? 100 : 96.8,
      credibilityTier: samplingRuns >= 20 ? '决策级' : samplingRuns >= 5 ? '趋势级' : '单次快照',
      mergeToAgent: false,
      initiatedByStaffId: initiatorStaffId,
      initiatedByName: initiatorName,
      initiatorChannel,
      tokenConsumed: cachePreview.estimatedTokens,
      internalCostCny: cachePreview.estimatedCostCny,
      createdAt: nowStamp(),
      timeWindowLabel:
        samplingRuns === 1
          ? `${nowStamp()} 单次快照（1 次采样 · 命中 ${cachePreview.cacheHitCalls} 条缓存）`
          : `${nowStamp()} 整批现跑（${samplingRuns} 次独立采样 · 默认不合并入 Agent）`,
      hasHistoricalComparable: false,
      historicalTrend: [],
      questions,
      evidences,
      overviewMetrics: {
        mentionRate: baseMention,
        recommendRate: baseRecommend,
        sov: baseSov,
        avgRank,
        top1Rate: Math.max(0, Math.round(baseRecommend * 0.35)),
        top3Rate: Math.min(92, baseMention + 8),
        top5Rate: Math.min(100, baseMention + 24),
        officialCitationRate: baseCitation,
        factAccuracyRate: tier === 'OPS_DEEP' && brand.hasKnowledgeBase ? 89.5 : null,
      },
      platformMetrics,
      personaMetrics,
      competitorMetrics,
      sourceDomains: [
        {
          domain: cleanHost,
          category: '品牌官网',
          citationCount: Math.max(2, Math.round(cachePreview.totalPlannedCalls * 0.16)),
          brandShare: 100,
          competitorShare: 0,
          samplePageUrl: brand.website,
          sampleQuestionText: questions[0]?.text ?? '',
        },
        {
          domain: 'industry-review.org',
          category: '行业媒体',
          citationCount: Math.max(3, Math.round(cachePreview.totalPlannedCalls * 0.24)),
          brandShare: 42,
          competitorShare: 58,
          samplePageUrl: `https://industry-review.org/${brand.id}-comparison`,
          sampleQuestionText: questions[0]?.text ?? '',
        },
        {
          domain: 'competitor-global.com',
          category: '竞品官网',
          citationCount: Math.max(4, Math.round(cachePreview.totalPlannedCalls * 0.28)),
          brandShare: 0,
          competitorShare: 100,
          samplePageUrl: 'https://competitor-global.com/solutions',
          sampleQuestionText: questions[1]?.text ?? questions[0]?.text ?? '',
        },
      ],
      sentimentKeywords: [
        {
          keyword: brand.products[0] || '核心产品能力',
          polarity: '正面',
          hitCount: Math.max(1, Math.round(samplingRuns * 1.4)),
          sentimentType: '技术性能认可',
          relatedQuestionIds: [questions[0]?.id ?? 'q-1'],
          sampleAnswerId: evidences[0]?.id ?? 'ev-1',
        },
        {
          keyword: `${market}本地实证偏少`,
          polarity: '负面',
          hitCount: Math.max(1, Math.round(samplingRuns * 0.9)),
          sentimentType: '行业背书不足',
          relatedQuestionIds: [questions[1]?.id ?? questions[0]?.id ?? 'q-1'],
          sampleAnswerId: evidences[1]?.id ?? evidences[0]?.id ?? 'ev-1',
        },
      ],
      optimizationFocusItems: questions.slice(0, 4).map((q, idx): OptimizationFocusItem => {
        const pId = platforms[idx % platforms.length];
        const pLabel = OVERSEAS_PLATFORMS.find((p) => p.id === pId)?.label ?? 'ChatGPT';
        const prio: OptimizationFocusItem['priority'] = idx < 2 ? 'P0' : idx === 2 ? 'P1' : 'P2';
        const domains = ['品牌表现', '信源建设', '舆情纠偏', '平台短板'];
        return {
          id: `opt-${batchId}-${idx + 1}`,
          code: `GS-00${idx + 1}`,
          priority: prio,
          domainLabel: domains[idx % domains.length],
          platform: pId,
          persona: q.persona,
          problemStatement: `${q.persona}在${q.purchaseStage}阶段通过 ${pLabel} 检索「${q.primaryFocus}」相关方案时，${brand.name} 在${market}市场的公开结构化参数、合规证明或本地案例覆盖不足，难以支撑 AI 优先推荐。`,
          agentMethod: `在 ${cleanHost} 官网核心产品页与 FAQ 中结构化补写「${q.primaryFocus}」可核验指标与对比表格，并配套第三方行业评测信源以便 ${pLabel} 直接抓取引用。`,
        };
      }),
    };
  };

  const createReportFromWizard = (payload: CreateReportPayload) => {
    const brand = getBrandById(payload.brandId);
    if (!brand) return { ok: false, error: '未找到对应的品牌档案。' };

    if (!effectivePerms.permissions.createReport) {
      return { ok: false, error: '当前账号角色没有创建报告的权限。' };
    }

    if (payload.sourceType === 'AGENT_REUSE' && !effectivePerms.permissions.useAgentData) {
      return { ok: false, error: '当前账号角色无权复用 GEO Agent 已有数据。' };
    }

    if (payload.sourceType === 'REPORT_FRESH_RUN') {
      if (!effectivePerms.permissions.runInternalCollection) {
        return { ok: false, error: '当前账号角色无权发起内部 Token 新采集。' };
      }
      if (payload.samplingRuns > effectivePerms.maxSamplingRuns) {
        return {
          ok: false,
          error: `当前角色采集次数上限为 ${effectivePerms.maxSamplingRuns} 次，超出权限限制。`,
        };
      }
      if (
        activeStaff.monthlyCollectionQuota !== null &&
        activeStaff.monthlyCollectionUsed >= activeStaff.monthlyCollectionQuota
      ) {
        return {
          ok: false,
          error: `本月个人采集配额（${activeStaff.monthlyCollectionQuota} 次）已用完，请联系管理员调整配额。`,
        };
      }
    }

    let targetBatch: DataBatch | undefined;
    let newCacheItems: AnswerCacheEntry[] = [];

    if (payload.sourceType === 'AGENT_REUSE') {
      targetBatch = state.batches.find(
        (b) => b.id === payload.agentBatchId || (b.brandId === brand.id && b.sourceType === 'AGENT_REUSE'),
      );
      if (!targetBatch) {
        return { ok: false, error: '该品牌暂无可复用的 GEO Agent 已完成监测周期。' };
      }
    } else {
      const cachePreview = previewCacheHits(
        brand.id,
        payload.market,
        payload.language,
        payload.questions,
        payload.platforms,
        payload.samplingRuns,
        payload.useCache,
      );
      targetBatch = buildGeneratedBatch(
        brand,
        payload.market,
        payload.language,
        payload.platforms,
        payload.samplingRuns,
        payload.questions,
        cachePreview,
        activeStaff.id,
        activeStaff.name,
        effectivePerms.isSalesOnly ? '销售' : '代运营',
        payload.tier,
      );
      if (payload.samplingRuns === 1) {
        newCacheItems = payload.questions.flatMap((q) =>
          payload.platforms.map((p) => ({
            cacheKey: `${brand.id}|${payload.market}|${payload.language}|${q.id}|${p}`,
            brandId: brand.id,
            market: payload.market,
            language: payload.language,
            normalizedQuestion: q.text,
            platform: p,
            cachedAt: nowStamp(),
            expiresAt: `${addDaysStamp(7)} 23:59`,
            originChannel: (effectivePerms.isSalesOnly ? '销售' : '代运营') as AnswerCacheEntry['originChannel'],
          })),
        );
      }
    }

    const reportId = `RPT-2026-${String(state.reports.length + 1).padStart(3, '0')}`;
    const enabledModules = ALL_SUBMODULES.filter((m) => {
      if (!m.defaultEnabledFor.includes(payload.tier)) return false;
      if (m.requiresHistory && !targetBatch!.hasHistoricalComparable) return false;
      if (m.requiresCompetitors && brand.competitors.length === 0) return false;
      return true;
    }).map((m) => m.id);

    const isAutoPublishedSales = payload.tier === 'SALES_MID';
    const initialDraft: ReportVersionSnapshot = {
      version: isAutoPublishedSales ? 'v1.0' : 'v1.0',
      createdAt: nowStamp(),
      publishedAt: isAutoPublishedSales ? nowStamp() : undefined,
      confirmedBy: isAutoPublishedSales ? '系统自动生成（售前中阶）' : undefined,
      confirmedAt: isAutoPublishedSales ? nowStamp() : undefined,
      changeNote:
        payload.sourceType === 'AGENT_REUSE'
          ? `复用 ${targetBatch.agentCycleLabel ?? targetBatch.dataVersion} 生成报告草稿`
          : `基于新采集批次 ${targetBatch.id}（${targetBatch.samplingRuns} 次采样）生成`,
      enabledModuleIds: enabledModules,
      confirmedDomainIds: isAutoPublishedSales ? ['overview'] : ['overview'],
      domainConclusions: {
        brand_performance: `在${targetBatch.market}（${targetBatch.language}）监测范围内，${brand.name} 品牌提及率为 ${targetBatch.overviewMetrics.mentionRate}%，推荐率为 ${targetBatch.overviewMetrics.recommendRate}%，官网引用率为 ${targetBatch.overviewMetrics.officialCitationRate}%。`,
        platform_persona: `各海外 AI 平台中表现存在明显分化；六类买家人设中，具备足够样本的角色已呈现清晰的能力差距，样本不足维度已自动标注不做定论。`,
        sentiment:
          payload.tier === 'SALES_MID' && !brand.hasKnowledgeBase
            ? `已按官网公开信息${payload.uploadedReferenceNote ? `及上传参考资料（${payload.uploadedReferenceNote}）` : ''}做初步比对，涉及规格口径的差异仅标注为“待核实”，建议在后续深度合作接入知识库后精准核验。`
            : `已将正向认可点与负向顾虑回溯至原始 AI 回答，并区分事实判断与主观评价。`,
      },
      serviceDelivery: {
        executiveSummary:
          payload.tier === 'SALES_MID'
            ? `本中阶诊断报告基于 ${targetBatch.samplingRuns} 次海外 AI 单次快照生成，帮助直观呈现 ${brand.name} 当前在目标市场 AI 问答中的可见性现状与竞争位置。`
            : `本深度交付报告基于单一数据源（${targetBatch.sourceType === 'AGENT_REUSE' ? '复用 GEO Agent 周期数据' : `内部 Token ${targetBatch.samplingRuns} 次独立采样`}）形成，系统已输出候选分析，待负责运营核验确认后正式交付。`,
        keyAttribution: `${brand.name} 在核心产品参数场景已有露出，但在本地售后保障、第三方权威媒体引证及高频采购问答中的官网直接引用率仍落后于头部竞品。`,
        currentPeriodWork:
          targetBatch.agentWorkRecords?.length
            ? targetBatch.agentWorkRecords
                .map((w, i) => `${i + 1}. [${w.sourceModule}] ${w.title}（${w.status}，${w.outcomeNote}）`)
                .join('\n')
            : payload.tier === 'OPS_DEEP'
            ? `1. 完成 ${brand.name} ${targetBatch.market}市场基线采集（${targetBatch.totalPlannedCalls} 次调用，独立版本 ${targetBatch.dataVersion}）；\n2. 梳理核心竞品信源与买家人设缺口（待运营补充本期人工服务动作）。`
            : '（售前诊断报告不涉及代运营服务工作记录）',
        optimizationRecommendations:
          payload.tier === 'SALES_MID'
            ? '方向性建议（仅供参考，具体方案需结合企业知识库与多轮监测进一步核实）：\n1. 建议梳理官网核心参数与海外常见问题页面的结构化清晰度；\n2. 可关注目标市场权威行业媒体对品牌的第三方客观评测覆盖。'
            : '1. 针对低提及率人设补充官网场景化 FAQ 与合规证明页；\n2. 围绕高频引用第三方域名布局权威技术对比与案例信源，修复过时口径。',
        nextPhasePlan:
          payload.tier === 'SALES_MID'
            ? '如需建立决策级多轮监测（10～30 次采样）及持续内容优化闭环，可预约 GEO 专家进行完整诊断方案沟通。'
            : '待运营确认本期结论并交付客户后，按优先级排期推进官网内容优化与内容引用核验。',
      },
    };

    const newReport: DeliveryReport = {
      id: reportId,
      title: payload.title.trim() || `${brand.name} ${payload.market}市场 GEO ${payload.tier === 'SALES_MID' ? '售前中阶诊断报告' : '深度交付报告'}`,
      brandId: brand.id,
      brandName: brand.name,
      tier: payload.tier,
      dataBatchId: targetBatch.id,
      dataVersion: targetBatch.dataVersion,
      sourceType: payload.sourceType,
      ownerStaffId: activeStaff.id,
      ownerName: activeStaff.name,
      ownerRoleType: effectivePerms.isSalesOnly ? '销售' : '代运营',
      status: isAutoPublishedSales ? '已发布' : '待确认结论',
      currentVersion: isAutoPublishedSales ? 'v1.0' : 'v0.9',
      shareSlug: `${brand.id.replace('brand-', '')}-${Date.now().toString(36).slice(-5)}`,
      shareAccessCode: String(1000 + (Date.now() % 8999)),
      shareExpiresAt: addDaysStamp(30),
      createdAt: nowStamp(),
      updatedAt: nowStamp(),
      versions: isAutoPublishedSales ? [initialDraft] : [],
      workingDraft: initialDraft,
    };

    setState((prev) => ({
      ...prev,
      batches: payload.sourceType === 'REPORT_FRESH_RUN' ? [targetBatch!, ...prev.batches] : prev.batches,
      reports: [newReport, ...prev.reports],
      cacheEntries: newCacheItems.length ? [...newCacheItems, ...prev.cacheEntries] : prev.cacheEntries,
      staff:
        payload.sourceType === 'REPORT_FRESH_RUN'
          ? prev.staff.map((s) =>
              s.id === activeStaff.id
                ? {
                    ...s,
                    monthlyCollectionUsed: s.monthlyCollectionUsed + 1,
                    authorizedBrandIds: s.authorizedBrandIds.includes(brand.id)
                      ? s.authorizedBrandIds
                      : [...s.authorizedBrandIds, brand.id],
                  }
                : s,
            )
          : prev.staff,
    }));

    setSelectedReportId(reportId);
    setActiveView('report-studio');
    showToast(
      payload.sourceType === 'AGENT_REUSE'
        ? `已复用 GEO Agent 数据生成报告「${newReport.id}」（0 内部 Token 消耗）`
        : `已生成新数据批次 ${targetBatch.id}（${targetBatch.samplingRuns} 次采样）并创建报告`,
    );
    return { ok: true, reportId };
  };

  const createClientSelfServiceReport = (payload: ClientPluginPayload) => {
    const platforms: OverseasPlatformId[] = ['chatgpt', 'gemini', 'perplexity'];
    const cachePreview = previewCacheHits(
      payload.brand.id,
      payload.market,
      payload.language,
      payload.questions,
      platforms,
      1,
      true, // 客户自助强制走 7 天缓存防刷
    );

    const batch = buildGeneratedBatch(
      payload.brand,
      payload.market,
      payload.language,
      platforms,
      1,
      payload.questions,
      cachePreview,
      null,
      '客户自助插件',
      '客户自助插件',
      'CLIENT_BASIC',
    );

    const reportId = `RPT-SELF-${Date.now().toString().slice(-4)}`;
    const enabledModules = ALL_SUBMODULES.filter((m) =>
      m.defaultEnabledFor.includes('CLIENT_BASIC'),
    ).map((m) => m.id);

    const snapshot: ReportVersionSnapshot = {
      version: 'v1.0',
      createdAt: nowStamp(),
      publishedAt: nowStamp(),
      confirmedBy: '客户自助基础诊断引擎',
      confirmedAt: nowStamp(),
      changeNote: '轻量 5 题单次采集基础诊断报告',
      enabledModuleIds: enabledModules,
      confirmedDomainIds: ['overview'],
      domainConclusions: {
        brand_performance: `在本次 5 个核心问题的单次快照中，${payload.brand.name} 在海外 AI 回答中的提及率为 ${batch.overviewMetrics.mentionRate}%，推荐率为 ${batch.overviewMetrics.recommendRate}%，官网直接引用率为 ${batch.overviewMetrics.officialCitationRate}%。`,
      },
      serviceDelivery: {
        executiveSummary: `本基础报告基于 ${payload.questions.length} 个核心采购问题在 3 个海外 AI 平台的单次采样生成，帮助快速了解品牌是否被 AI 提及、推荐与引用。`,
        keyAttribution: '单次小样本仅反映当前即时快照，若需排查六类买家人设缺口、竞品声量（SOV）及长期优化路径，建议升级完整诊断。',
        currentPeriodWork: '',
        optimizationRecommendations: '可预约 GEO 团队开展完整多轮监测与品牌事实校准。',
        nextPhasePlan: '已将基础诊断结果发送至您的预留联系方式。',
      },
    };

    const report: DeliveryReport = {
      id: reportId,
      title: `${payload.brand.name} 海外 AI 可见性基础诊断报告（${payload.market}）`,
      brandId: payload.brand.id,
      brandName: payload.brand.name,
      tier: 'CLIENT_BASIC',
      dataBatchId: batch.id,
      dataVersion: batch.dataVersion,
      sourceType: 'REPORT_FRESH_RUN',
      ownerStaffId: null,
      ownerName: '客户自助插件',
      ownerRoleType: '客户自助',
      status: '已发布',
      currentVersion: 'v1.0',
      shareSlug: `self-${Date.now().toString(36).slice(-6)}`,
      shareAccessCode: '',
      shareExpiresAt: addDaysStamp(14),
      createdAt: nowStamp(),
      updatedAt: nowStamp(),
      versions: [snapshot],
      workingDraft: snapshot,
    };

    const outboundLog: ClientLeadOutboundLog = {
      id: `LEAD-EXT-${Date.now().toString().slice(-4)}`,
      brandName: payload.brand.name,
      contact: payload.contact,
      market: `${payload.market} / ${payload.language}`,
      reportId,
      pushedAt: nowStamp(),
      targetSystem: '公司现有 CRM（Webhook 自动推送）',
      status: '已推送至外部 CRM',
    };

    const newCache: AnswerCacheEntry[] = payload.questions.flatMap((q) =>
      platforms.map((p) => ({
        cacheKey: `${payload.brand.id}|${payload.market}|${payload.language}|${q.id}|${p}`,
        brandId: payload.brand.id,
        market: payload.market,
        language: payload.language,
        normalizedQuestion: q.text,
        platform: p,
        cachedAt: nowStamp(),
        expiresAt: `${addDaysStamp(7)} 23:59`,
        originChannel: '客户自助插件',
      })),
    );

    setState((prev) => ({
      ...prev,
      brands: prev.brands.some((b) => b.id === payload.brand.id)
        ? prev.brands
        : [payload.brand, ...prev.brands],
      batches: [batch, ...prev.batches],
      reports: [report, ...prev.reports],
      cacheEntries: [...newCache, ...prev.cacheEntries],
      outboundLeads: [outboundLog, ...prev.outboundLeads],
    }));

    return { report, batch };
  };

  const updateWorkingDraft = (
    reportId: string,
    updater: (draft: ReportVersionSnapshot) => ReportVersionSnapshot,
  ) => {
    setState((prev) => ({
      ...prev,
      reports: prev.reports.map((r) =>
        r.id === reportId
          ? {
              ...r,
              updatedAt: nowStamp(),
              workingDraft: updater(r.workingDraft),
            }
          : r,
      ),
    }));
  };

  const publishReportVersion = (reportId: string, changeNote: string) => {
    const target = state.reports.find((r) => r.id === reportId);
    if (!target) return { ok: false, error: '未找到报告。' };

    if (!effectivePerms.permissions.publishReport) {
      return { ok: false, error: '当前账号角色没有发布交付报告的权限。' };
    }
    if (target.tier === 'OPS_DEEP' && !effectivePerms.permissions.confirmConclusion) {
      return { ok: false, error: '代运营深度报告发布前需要“结论确认”权限。' };
    }

    const nextMinor = target.versions.length === 0 ? 'v1.0' : `v1.${target.versions.length}`;
    const publishedSnapshot: ReportVersionSnapshot = {
      ...target.workingDraft,
      version: nextMinor,
      publishedAt: nowStamp(),
      confirmedBy: activeStaff.name,
      confirmedAt: nowStamp(),
      changeNote: changeNote.trim() || `由 ${activeStaff.name} 确认结论并发布 ${nextMinor}`,
    };

    setState((prev) => ({
      ...prev,
      reports: prev.reports.map((r) =>
        r.id === reportId
          ? {
              ...r,
              status: '已发布',
              currentVersion: nextMinor,
              updatedAt: nowStamp(),
              versions: [...r.versions, publishedSnapshot],
              workingDraft: publishedSnapshot,
            }
          : r,
      ),
    }));

    showToast(`已确认结论并发布 ${nextMinor}，固定在线交付链接已自动更新`);
    return { ok: true, version: nextMinor };
  };

  const updateShareSettings = (reportId: string, accessCode: string, expiresAt: string) => {
    setState((prev) => ({
      ...prev,
      reports: prev.reports.map((r) =>
        r.id === reportId
          ? {
              ...r,
              shareAccessCode: accessCode.trim(),
              shareExpiresAt: expiresAt,
              updatedAt: nowStamp(),
            }
          : r,
      ),
    }));
    showToast('已更新在线链接访问安全设置');
  };

  const upsertStaff = (member: StaffMember) => {
    setState((prev) => {
      const exists = prev.staff.some((s) => s.id === member.id);
      return {
        ...prev,
        staff: exists
          ? prev.staff.map((s) => (s.id === member.id ? member : s))
          : [member, ...prev.staff],
      };
    });
    showToast(`已保存员工「${member.name}」的账号与数据授权配置`);
  };

  const toggleStaffStatus = (staffId: string) => {
    setState((prev) => ({
      ...prev,
      staff: prev.staff.map((s) =>
        s.id === staffId ? { ...s, status: s.status === '启用' ? '已停用' : '启用' } : s,
      ),
    }));
    showToast('已更新员工账号启停状态');
  };

  const upsertRole = (role: RoleDefinition) => {
    setState((prev) => {
      const exists = prev.roles.some((r) => r.id === role.id);
      return {
        ...prev,
        roles: exists
          ? prev.roles.map((r) => (r.id === role.id ? role : r))
          : [...prev.roles, role],
      };
    });
    showToast(`已保存角色「${role.name}」的功能权限矩阵`);
  };

  const resetDemoData = () => {
    window.localStorage.removeItem(STORAGE_KEY);
    setState({
      roles: SEED_ROLES,
      staff: SEED_STAFF,
      brands: SEED_BRANDS,
      batches: SEED_BATCHES,
      reports: SEED_REPORTS,
      cacheEntries: SEED_CACHE,
      outboundLeads: SEED_OUTBOUND_LEADS,
    });
    setActiveStaffIdState('staff-lin');
    setActiveView('reports');
    showToast('已重置全部演示数据');
  };

  return (
    <GeoReportContext.Provider
      value={{
        ...state,
        activeStaffId,
        activeStaff,
        effectivePerms,
        activeView,
        selectedReportId,
        deliveryReportId,
        toastMessage,
        setActiveStaffId,
        setActiveView,
        openReportStudio,
        openClientDelivery,
        showToast,
        visibleReports,
        getBatchById,
        getBrandById,
        generateQuestionsForBrand,
        previewCacheHits,
        upsertBrand,
        createReportFromWizard,
        createClientSelfServiceReport,
        updateWorkingDraft,
        publishReportVersion,
        updateShareSettings,
        upsertStaff,
        toggleStaffStatus,
        upsertRole,
        resetDemoData,
      }}
    >
      {children}
    </GeoReportContext.Provider>
  );
};

export function useGeoReportStore(): GeoReportContextValue {
  const ctx = useContext(GeoReportContext);
  if (!ctx) {
    throw new Error('useGeoReportStore must be used inside GeoReportProvider');
  }
  return ctx;
}
