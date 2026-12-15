export type ReportTier = 'CLIENT_BASIC' | 'SALES_MID' | 'OPS_DEEP';

export type DataSourceType = 'AGENT_REUSE' | 'REPORT_FRESH_RUN';

export type OverseasPlatformId = 'chatgpt' | 'gemini' | 'perplexity' | 'google_ai';

export type BuyerPersonaRole =
  | '技术负责人'
  | '采购负责人'
  | '生产负责人'
  | '运营负责人'
  | '财务负责人'
  | '企业管理者';

export type PurchaseStage = '认知探索' | '方案评估' | '供应商筛选' | '采购决策';

export type ReportStatus = '草稿' | '待确认结论' | '已发布';

export type PortalView =
  | 'reports'
  | 'report-studio'
  | 'brands'
  | 'cost-ledger'
  | 'staff'
  | 'roles'
  | 'client-plugin'
  | 'client-delivery';

export type RolePermissionKey =
  | 'useAgentData'
  | 'runInternalCollection'
  | 'adjustSamplingRuns'
  | 'createReport'
  | 'confirmConclusion'
  | 'publishReport'
  | 'viewCostLedger'
  | 'manageOrgAndRoles';

export interface RoleDefinition {
  id: string;
  name: string;
  description: string;
  isSystem?: boolean;
  permissions: Record<RolePermissionKey, boolean>;
  /** 仅在 runInternalCollection 为 true 时有效；销售固定 1，代运营按权限 1~30 */
  maxSamplingRuns: number;
  /** 允许制作的报告层级 */
  allowedReportTiers: ReportTier[];
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  title: string;
  team: string;
  status: '启用' | '已停用';
  roleIds: string[];
  /** 数据范围权：显式授权的客户/品牌 ID 列表（方案 A：与角色名解耦） */
  authorizedBrandIds: string[];
  /** 销售等角色的月度内部采集配额（null 表示不设单人月上限，按成本台账审计） */
  monthlyCollectionQuota: number | null;
  monthlyCollectionUsed: number;
  lastLoginAt: string;
}

export interface BrandProfile {
  id: string;
  name: string;
  aliases: string[];
  website: string;
  industry: string;
  products: string[];
  defaultMarket: string;
  defaultLanguage: string;
  competitors: string[];
  /** 是否已接入 GEO Agent 正式监测 */
  hasAgentAccess: boolean;
  /** 是否有客户确认的企业知识库（决定舆情事实判断口径） */
  hasKnowledgeBase: boolean;
  recognitionStatus: '自动识别' | '人工已校准' | '待补充资料';
  updatedAt: string;
  updatedBy: string;
}

export interface QuestionItem {
  id: string;
  text: string;
  questionType: '选型对比' | '技术方案' | '供应商推荐' | '服务与风险' | '成本与ROI';
  keywords: string[];
  persona: BuyerPersonaRole;
  purchaseStage: PurchaseStage;
  intent: string;
  primaryFocus: string;
  heatScore: number;
  heatTier: '高' | '中' | '低';
  heatSource: string;
  isCustom?: boolean;
}

export type FactSubStatus =
  | 'verified'
  | 'unverified'
  | 'subjective_opinion'
  | 'conflict'
  | 'outdated';

export interface RawAnswerEvidence {
  id: string;
  questionId: string;
  questionText: string;
  persona: BuyerPersonaRole;
  platform: OverseasPlatformId;
  platformLabel: string;
  collectedAt: string;
  fromCache: boolean;
  /** 算法核心字段：1 提及 / 0 未提及 */
  isMentioned: 0 | 1;
  /** 提及次数 */
  mentionCount: number;
  /** 1 推荐 / 0 中性 / -1 不推荐 / null 未提及 */
  recommendTendency: 1 | 0 | -1 | null;
  /** recommendTendency 取值为 1/0/-1 -> 1，否则 0 */
  isInRecommendDenominator: 0 | 1;
  /** 中正说明：推荐 / 不推荐 / 中性的文字依据；未提及置 null */
  recommendReason: string | null;
  /** 1 有可识别位次 / 0 无 */
  hasRank: 0 | 1;
  /** 位次（hasRank=0 时为 null） */
  brandRank: number | null;
  /** 推荐列表总数 */
  rankTotal: number | null;
  /** 本品名（isMentioned=1 时）；未提及为空字符串 "" */
  brand: string;
  /** 正文中出现的本品+竞品标准名，按首次出现位置升序；未出现不纳入 */
  brands: string[];
  /** brand 在 brands 第 1 / 前 3 / 前 5 位 -> 1，否则 0 */
  top1: 0 | 1;
  top3: 0 | 1;
  top5: 0 | 1;
  /** 1 引用官网 / 0 未引用 */
  isOfficialCited: 0 | 1;
  /** 是否可展示引用信息：1/0 */
  isCitable: 0 | 1;
  /** 是否有竞品命中：1/0 */
  isCompetitorHit: 0 | 1;
  citedDomains: string[];
  answerExcerpt: string;
  /** 1 正面 / 0 中性 / -1 负面 / null 未提及 */
  sentiment: 1 | 0 | -1 | null;
  /** 品牌词所在段落命中的正向语义关键词；未提及置 null */
  positiveKeywords: string[] | null;
  /** 品牌词所在段落命中的负向语义关键词；未提及置 null */
  negativeKeywords: string[] | null;
  /** 正面舆情类型→次数（key 取 cat_sentiment.txt 正面词表）；未提及置 null */
  pos_type: Record<string, number> | null;
  /** 负面舆情类型→次数（key 取 cat_sentiment.txt 负面词表）；未提及置 null */
  neg_type: Record<string, number> | null;
  /** 舆情打分 = 60 + 正向关键词命中数×8 - 负向关键词命中数×12；未提及置 null */
  sentimentScore: number | null;
  /** 1 正确 / -1 错误 / 0 无法判断（提及但无可验证事实）/ null 未提及 */
  factStatus: 1 | 0 | -1 | null;
  /** 品牌事实细分标签：verified / unverified / subjective_opinion / conflict / outdated；未提及置 null */
  factSubStatus: FactSubStatus | null;
  /** 品牌事实说明：事实核验依据 / 证据片段；未提及置 null */
  factReason: string | null;
}

export interface PlatformMetricItem {
  platform: OverseasPlatformId;
  platformLabel: string;
  mentionRate: number;
  recommendRate: number;
  avgRank: number | null;
  officialCitationRate: number;
  sampleCount: number;
}

export interface PersonaMetricItem {
  persona: BuyerPersonaRole;
  questionCount: number;
  mentionRate: number;
  recommendRate: number;
  avgRank: number | null;
  dominantStage: PurchaseStage;
  gapSummary: string;
  sufficientData: boolean;
}

export interface CompetitorMetricItem {
  name: string;
  isSelf: boolean;
  mentionRate: number;
  recommendRate: number;
  sov: number;
  avgRank: number;
  officialCitationRate: number;
}

export interface SourceDomainMetricItem {
  domain: string;
  category: '品牌官网' | '行业媒体' | '技术社区/论坛' | '目录与评测' | '竞品官网';
  citationCount: number;
  brandShare: number;
  competitorShare: number;
  samplePageUrl: string;
  sampleQuestionText: string;
}

export interface SentimentKeywordStat {
  keyword: string;
  polarity: '正面' | '负面';
  hitCount: number;
  /** 对应 pos_type / neg_type 归类标签 */
  sentimentType: string;
  relatedQuestionIds: string[];
  sampleAnswerId: string;
}

export interface HistoricalTrendPoint {
  period: string;
  mentionRate: number;
  recommendRate: number;
  sov: number;
  officialCitationRate: number;
}

export interface AgentWorkRecord {
  id: string;
  sourceModule: '诊断与策略' | '优化中心' | '品牌内容核验';
  title: string;
  status: string;
  completedAt: string;
  outcomeNote: string;
}

export interface OptimizationFocusItem {
  id: string;
  /** 建议编号，如 GS-001 */
  code: string;
  priority: 'P0' | 'P1' | 'P2';
  /** 归属分析域标签，如 品牌表现 / 平台短板 / 信源建设 / 舆情纠偏 */
  domainLabel: string;
  /** 关联的海外 AI 平台（用于顶部筛选联动） */
  platform?: OverseasPlatformId;
  /** 关联的买家人设（用于顶部筛选联动） */
  persona?: BuyerPersonaRole;
  /** 问题诊断陈述：[人设]在[阶段]通过[平台]... */
  problemStatement: string;
  /** Agent 建议执行方法 */
  agentMethod: string;
}

export interface DataBatch {
  id: string;
  dataVersion: string;
  brandId: string;
  brandName: string;
  sourceType: DataSourceType;
  agentCycleLabel?: string;
  market: string;
  language: string;
  platforms: OverseasPlatformId[];
  samplingRuns: number;
  questionCount: number;
  totalPlannedCalls: number;
  cacheHitCalls: number;
  freshExecutedCalls: number;
  validAnswerRate: number;
  credibilityTier: '决策级' | '趋势级' | '单次快照';
  /** 新采集默认不合并进 Agent 日常监测数据 */
  mergeToAgent: boolean;
  initiatedByStaffId: string | null;
  initiatedByName: string;
  initiatorChannel: '代运营' | '销售' | '客户自助插件';
  tokenConsumed: number;
  internalCostCny: number;
  createdAt: string;
  timeWindowLabel: string;
  hasHistoricalComparable: boolean;
  historicalTrend: HistoricalTrendPoint[];
  questions: QuestionItem[];
  evidences: RawAnswerEvidence[];
  overviewMetrics: {
    mentionRate: number;
    recommendRate: number;
    sov: number;
    avgRank: number | null;
    top1Rate: number;
    top3Rate: number;
    top5Rate: number;
    officialCitationRate: number;
    factAccuracyRate: number | null;
  };
  platformMetrics: PlatformMetricItem[];
  personaMetrics: PersonaMetricItem[];
  competitorMetrics: CompetitorMetricItem[];
  sourceDomains: SourceDomainMetricItem[];
  sentimentKeywords: SentimentKeywordStat[];
  optimizationFocusItems?: OptimizationFocusItem[];
  agentWorkRecords?: AgentWorkRecord[];
}

export interface ReportServiceDeliveryContent {
  executiveSummary: string;
  keyAttribution: string;
  currentPeriodWork: string;
  optimizationRecommendations: string;
  nextPhasePlan: string;
}

export interface ReportVersionSnapshot {
  version: string;
  createdAt: string;
  publishedAt?: string;
  confirmedBy?: string;
  confirmedAt?: string;
  changeNote: string;
  enabledModuleIds: string[];
  confirmedDomainIds: string[];
  domainConclusions: Record<string, string>;
  serviceDelivery: ReportServiceDeliveryContent;
  /** 运营可在工作台审定/编辑的结构化本期优化重点卡片 */
  optimizationFocusItems?: OptimizationFocusItem[];
}

export interface DeliveryReport {
  id: string;
  title: string;
  brandId: string;
  brandName: string;
  tier: ReportTier;
  dataBatchId: string;
  dataVersion: string;
  sourceType: DataSourceType;
  ownerStaffId: string | null;
  ownerName: string;
  ownerRoleType: '代运营' | '销售' | '客户自助';
  status: ReportStatus;
  currentVersion: string;
  shareSlug: string;
  shareAccessCode: string;
  shareExpiresAt: string;
  createdAt: string;
  updatedAt: string;
  /** 不可变的历史版本记录；当前编辑稿为最新版本或工作草稿 */
  versions: ReportVersionSnapshot[];
  /** 当前工作区正在编辑的草稿内容（发布后固化进入 versions） */
  workingDraft: ReportVersionSnapshot;
}

export interface AnswerCacheEntry {
  cacheKey: string;
  brandId: string;
  market: string;
  language: string;
  normalizedQuestion: string;
  platform: OverseasPlatformId;
  cachedAt: string;
  expiresAt: string;
  originChannel: '代运营' | '销售' | '客户自助插件' | 'GEO Agent';
}

export interface SubModuleDefinition {
  id: string;
  domainId: AnalysisDomainId;
  name: string;
  description: string;
  dataDependency: string;
  metricDefinition: string;
  applicableTiers: ReportTier[];
  requiresHistory?: boolean;
  requiresCompetitors?: boolean;
  minSampleCount: number;
  defaultEnabledFor: ReportTier[];
}

export type AnalysisDomainId =
  | 'overview'
  | 'brand_performance'
  | 'platform_persona'
  | 'questions_keywords'
  | 'competitors'
  | 'sources_evidence'
  | 'sentiment'
  | 'service_delivery';

export interface AnalysisDomainDefinition {
  id: AnalysisDomainId;
  index: string;
  name: string;
  summary: string;
  subModules: SubModuleDefinition[];
}

export interface ClientLeadOutboundLog {
  id: string;
  brandName: string;
  contact: string;
  market: string;
  reportId: string;
  pushedAt: string;
  targetSystem: string;
  status: '已推送至外部 CRM';
}
