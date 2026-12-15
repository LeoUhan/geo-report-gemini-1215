import React, { useMemo, useState } from 'react';
import { AlertCircle, Check, Database, Info, Sparkles, X } from 'lucide-react';
import { useGeoReportStore } from '../../store/useGeoReportStore';
import { OVERSEAS_PLATFORMS, REPORT_TIER_META, UNIVERSAL_BUYER_PERSONAS } from '../../data/moduleRegistry';
import type {
  BrandProfile,
  BuyerPersonaRole,
  DataSourceType,
  OverseasPlatformId,
  QuestionItem,
  ReportTier,
} from '../../types/geo';

interface CreateReportModalProps {
  open: boolean;
  onClose: () => void;
}

const MARKET_OPTIONS = [
  { market: '德国', language: '德语' },
  { market: '德国', language: '英语' },
  { market: '美国', language: '英语' },
  { market: '英国', language: '英语' },
  { market: '日本', language: '日语' },
  { market: '法国', language: '法语' },
];

export const CreateReportModal: React.FC<CreateReportModalProps> = ({ open, onClose }) => {
  const {
    brands,
    batches,
    activeStaff,
    effectivePerms,
    upsertBrand,
    generateQuestionsForBrand,
    previewCacheHits,
    createReportFromWizard,
  } = useGeoReportStore();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [brandMode, setBrandMode] = useState<'existing' | 'new'>('existing');
  const [selectedBrandId, setSelectedBrandId] = useState<string>(
    effectivePerms.isSalesOnly ? 'brand-suncore' : brands[0]?.id ?? '',
  );

  // New Brand Recognition with fallback (auto -> URL -> manual)
  const [newBrandName, setNewBrandName] = useState('');
  const [newBrandUrl, setNewBrandUrl] = useState('');
  const [recognitionState, setRecognitionState] = useState<
    'idle' | 'insufficient' | 'recognized' | 'manual'
  >('idle');
  const [draftBrand, setDraftBrand] = useState({
    aliases: '',
    industry: '',
    products: '',
    competitors: '',
    defaultMarket: '美国',
    defaultLanguage: '英语',
  });

  // Step 2: Single Data Source & Scope
  const defaultTier: ReportTier = effectivePerms.isSalesOnly ? 'SALES_MID' : 'OPS_DEEP';
  const [tier, setTier] = useState<ReportTier>(defaultTier);
  const [sourceType, setSourceType] = useState<DataSourceType>(
    effectivePerms.permissions.useAgentData ? 'AGENT_REUSE' : 'REPORT_FRESH_RUN',
  );
  const [selectedAgentBatchId, setSelectedAgentBatchId] = useState<string>('');
  const [marketIdx, setMarketIdx] = useState<number>(0);
  const [selectedPlatforms, setSelectedPlatforms] = useState<OverseasPlatformId[]>([
    'chatgpt',
    'gemini',
    'perplexity',
    'google_ai',
  ]);
  const [selectedPersonas, setSelectedPersonas] = useState<BuyerPersonaRole[]>(
    UNIVERSAL_BUYER_PERSONAS.map((p) => p.role),
  );
  const [samplingRuns, setSamplingRuns] = useState<number>(
    effectivePerms.permissions.adjustSamplingRuns ? Math.min(10, effectivePerms.maxSamplingRuns) : 1,
  );
  const [useCache, setUseCache] = useState<boolean>(true);
  const [uploadedRefNote, setUploadedRefNote] = useState<string>('');
  const [reportTitle, setReportTitle] = useState<string>('');

  // Step 3: Generated Questions
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [excludedQuestionIds, setExcludedQuestionIds] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const activeBrand: BrandProfile | undefined = useMemo(
    () => brands.find((b) => b.id === selectedBrandId),
    [brands, selectedBrandId],
  );

  const reusableAgentBatches = useMemo(() => {
    if (!activeBrand) return [];
    return batches.filter((b) => b.brandId === activeBrand.id && b.sourceType === 'AGENT_REUSE');
  }, [batches, activeBrand]);

  const effectiveSourceType: DataSourceType =
    !effectivePerms.permissions.useAgentData || reusableAgentBatches.length === 0
      ? 'REPORT_FRESH_RUN'
      : sourceType;

  const activeQuestions = useMemo(
    () => questions.filter((q) => !excludedQuestionIds.includes(q.id)),
    [questions, excludedQuestionIds],
  );

  const chosenMarket = MARKET_OPTIONS[marketIdx] ?? MARKET_OPTIONS[0];

  const cachePreview = useMemo(() => {
    if (!activeBrand || effectiveSourceType === 'AGENT_REUSE') return null;
    const qs =
      activeQuestions.length > 0
        ? activeQuestions
        : generateQuestionsForBrand(
            activeBrand,
            chosenMarket.market,
            chosenMarket.language,
            selectedPersonas,
            6,
          );
    return previewCacheHits(
      activeBrand.id,
      chosenMarket.market,
      chosenMarket.language,
      qs,
      selectedPlatforms,
      effectivePerms.permissions.adjustSamplingRuns ? samplingRuns : 1,
      useCache,
    );
  }, [
    activeBrand,
    effectiveSourceType,
    activeQuestions,
    chosenMarket,
    selectedPersonas,
    selectedPlatforms,
    samplingRuns,
    useCache,
    effectivePerms.permissions.adjustSamplingRuns,
    generateQuestionsForBrand,
    previewCacheHits,
  ]);

  if (!open) return null;

  const handleAutoRecognize = () => {
    setErrorMsg('');
    const name = newBrandName.trim();
    if (!name) {
      setErrorMsg('请先输入品牌名称。');
      return;
    }
    const existing = brands.find(
      (b) =>
        b.name.toLowerCase() === name.toLowerCase() ||
        b.aliases.some((a) => a.toLowerCase() === name.toLowerCase()),
    );
    if (existing) {
      setBrandMode('existing');
      setSelectedBrandId(existing.id);
      setRecognitionState('idle');
      return;
    }
    // Simulate realistic insufficient-recognition guard: short/unfamiliar brand without website triggers URL prompt
    if (!newBrandUrl.trim() && name.length < 10) {
      setRecognitionState('insufficient');
      return;
    }
    setDraftBrand({
      aliases: `${name} Global`,
      industry: '出海制造与智能硬件 · 细分工业设备',
      products: `${name} 核心工业解决方案, 自动化配套模块`,
      competitors: 'Bosch Rexroth, Siemens Industry, Rockwell Automation',
      defaultMarket: '德国',
      defaultLanguage: '英语',
    });
    setRecognitionState('recognized');
  };

  const handleSaveNewBrandAndContinue = () => {
    if (!newBrandName.trim() || !draftBrand.industry.trim() || !draftBrand.products.trim()) {
      setErrorMsg('品牌名称、所属行业与核心产品/服务不可为空（禁止在信息不足时编造分析）。');
      return;
    }
    const id = `brand-${Date.now().toString(36)}`;
    const created: BrandProfile = {
      id,
      name: newBrandName.trim(),
      aliases: draftBrand.aliases
        .split(/[，,]/)
        .map((s) => s.trim())
        .filter(Boolean),
      website: newBrandUrl.trim() || `https://www.${newBrandName.trim().toLowerCase().replace(/\s+/g, '')}.com`,
      industry: draftBrand.industry.trim(),
      products: draftBrand.products
        .split(/[，,]/)
        .map((s) => s.trim())
        .filter(Boolean),
      defaultMarket: draftBrand.defaultMarket,
      defaultLanguage: draftBrand.defaultLanguage,
      competitors: draftBrand.competitors
        .split(/[，,]/)
        .map((s) => s.trim())
        .filter(Boolean),
      hasAgentAccess: false,
      hasKnowledgeBase: false,
      recognitionStatus: recognitionState === 'manual' ? '人工已校准' : '自动识别',
      updatedAt: new Date().toISOString().slice(0, 10),
      updatedBy: activeStaff.name,
    };
    upsertBrand(created);
    setSelectedBrandId(id);
    setBrandMode('existing');
    setSourceType('REPORT_FRESH_RUN');
    setErrorMsg('');
    setStep(2);
  };

  const goToStep2 = () => {
    setErrorMsg('');
    if (brandMode === 'new') {
      handleSaveNewBrandAndContinue();
      return;
    }
    if (!activeBrand) {
      setErrorMsg('请选择一个品牌。');
      return;
    }
    const matchingMarketIdx = MARKET_OPTIONS.findIndex(
      (m) => m.market === activeBrand.defaultMarket && m.language === activeBrand.defaultLanguage,
    );
    if (matchingMarketIdx >= 0) setMarketIdx(matchingMarketIdx);
    const agentList = batches.filter(
      (b) => b.brandId === activeBrand.id && b.sourceType === 'AGENT_REUSE',
    );
    if (effectivePerms.permissions.useAgentData && agentList.length > 0) {
      setSourceType('AGENT_REUSE');
      setSelectedAgentBatchId(agentList[0].id);
    } else {
      setSourceType('REPORT_FRESH_RUN');
    }
    setReportTitle(
      `${activeBrand.name} ${activeBrand.defaultMarket}市场 GEO ${tier === 'SALES_MID' ? '售前中阶诊断报告' : '深度交付报告'}`,
    );
    setStep(2);
  };

  const goToStep3 = () => {
    setErrorMsg('');
    if (!activeBrand) return;
    if (effectiveSourceType === 'REPORT_FRESH_RUN') {
      if (selectedPlatforms.length === 0) {
        setErrorMsg('请至少选择一个海外 AI 平台。');
        return;
      }
      if (selectedPersonas.length === 0) {
        setErrorMsg('请至少选择一类买家人设。');
        return;
      }
      const generated = generateQuestionsForBrand(
        activeBrand,
        chosenMarket.market,
        chosenMarket.language,
        selectedPersonas,
        6,
      );
      setQuestions(generated);
      setExcludedQuestionIds([]);
    } else {
      const batch =
        reusableAgentBatches.find((b) => b.id === selectedAgentBatchId) ?? reusableAgentBatches[0];
      if (batch) {
        setQuestions(batch.questions);
        setExcludedQuestionIds([]);
      }
    }
    setStep(3);
  };

  const handleSubmit = () => {
    setErrorMsg('');
    if (!activeBrand) return;
    if (effectiveSourceType === 'REPORT_FRESH_RUN' && activeQuestions.length === 0) {
      setErrorMsg('请至少保留 1 个监测问题。');
      return;
    }
    const res = createReportFromWizard({
      title: reportTitle,
      brandId: activeBrand.id,
      tier: effectivePerms.isSalesOnly ? 'SALES_MID' : tier,
      sourceType: effectiveSourceType,
      agentBatchId: selectedAgentBatchId || reusableAgentBatches[0]?.id,
      market: chosenMarket.market,
      language: chosenMarket.language,
      platforms: selectedPlatforms,
      samplingRuns: effectivePerms.permissions.adjustSamplingRuns ? samplingRuns : 1,
      questions: activeQuestions,
      useCache,
      uploadedReferenceNote: uploadedRefNote.trim() || undefined,
    });
    if (!res.ok) {
      setErrorMsg(res.error ?? '创建失败');
      return;
    }
    setStep(1);
    onClose();
  };

  const togglePlatform = (pid: OverseasPlatformId) => {
    setSelectedPlatforms((prev) =>
      prev.includes(pid) ? prev.filter((x) => x !== pid) : [...prev, pid],
    );
  };

  const togglePersona = (role: BuyerPersonaRole) => {
    setSelectedPersonas((prev) =>
      prev.includes(role) ? prev.filter((x) => x !== role) : [...prev, role],
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {effectivePerms.isSalesOnly ? '发起售前中阶诊断报告' : '新建 GEO 客户交付报告'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              步骤 {step} / 3 ·{' '}
              {step === 1
                ? '选择或识别品牌档案（允许人工校准）'
                : step === 2
                ? '锁定单一数据源与海外采集范围'
                : '核对系统生成问题、热度口径与费用预估'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-3.5 py-2.5 rounded-lg flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
                <button
                  type="button"
                  onClick={() => {
                    setBrandMode('existing');
                    setErrorMsg('');
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    brandMode === 'existing' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  复用系统已有品牌档案（跨角色共享）
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBrandMode('new');
                    setErrorMsg('');
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    brandMode === 'new' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  识别并建立新品牌
                </button>
              </div>

              {brandMode === 'existing' ? (
                <div className="space-y-2.5">
                  <p className="text-xs text-slate-500">
                    依据方案 A：系统已维护的公共品牌基础资料可直接复用省去重复填报，但不同角色的报告数据严格隔离。
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {brands.map((brand) => {
                      const active = brand.id === selectedBrandId;
                      return (
                        <button
                          key={brand.id}
                          type="button"
                          onClick={() => setSelectedBrandId(brand.id)}
                          className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                            active
                              ? 'border-blue-600 bg-blue-50/40'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-sm text-slate-900">{brand.name}</span>
                            <span className="text-[11px] text-slate-500">
                              {brand.hasAgentAccess ? '已接 Agent' : '未接 Agent'}
                            </span>
                          </div>
                          <div className="text-xs text-slate-600 mt-1 truncate">{brand.industry}</div>
                          <div className="text-[11px] text-slate-500 mt-1.5">
                            {brand.defaultMarket} / {brand.defaultLanguage} · 竞品 {brand.competitors.length} 个 · {brand.recognitionStatus}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        品牌名称（必填）
                      </label>
                      <input
                        type="text"
                        value={newBrandName}
                        onChange={(e) => setNewBrandName(e.target.value)}
                        placeholder="如：NordicPump（输短名称可测试识别不足兜底）"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        官网 URL（识别不充分时用于补充校验）
                      </label>
                      <input
                        type="text"
                        value={newBrandUrl}
                        onChange={(e) => setNewBrandUrl(e.target.value)}
                        placeholder="https://www.example.com"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleAutoRecognize}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>自动识别品牌资料</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecognitionState('manual')}
                      className="text-xs text-blue-600 hover:text-blue-800 cursor-pointer"
                    >
                      跳过识别，直接手动填写
                    </button>
                  </div>

                  {recognitionState === 'insufficient' && (
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-3.5 text-xs text-amber-900 space-y-1.5">
                      <div className="font-semibold">公开信息不足，系统拒绝编造品牌资料</div>
                      <p>
                        仅凭「{newBrandName}」无法准确确认所属行业、产品与竞品。请在上方补充官网 URL 后重新识别，或直接切换为手动填写品牌资料。
                      </p>
                    </div>
                  )}

                  {(recognitionState === 'recognized' || recognitionState === 'manual') && (
                    <div className="border-t border-slate-200 pt-4 space-y-3">
                      <div className="text-xs font-medium text-slate-700">
                        {recognitionState === 'recognized'
                          ? '系统已生成初始品牌资料（支持以下任意字段人工校准）：'
                          : '手动填写品牌基础资料：'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs text-slate-600 mb-1">所属行业 *</label>
                          <input
                            type="text"
                            value={draftBrand.industry}
                            onChange={(e) => setDraftBrand({ ...draftBrand, industry: e.target.value })}
                            className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-slate-600 mb-1">品牌别名（逗号分隔）</label>
                          <input
                            type="text"
                            value={draftBrand.aliases}
                            onChange={(e) => setDraftBrand({ ...draftBrand, aliases: e.target.value })}
                            className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-slate-600 mb-1">核心产品 / 服务（逗号分隔）*</label>
                          <input
                            type="text"
                            value={draftBrand.products}
                            onChange={(e) => setDraftBrand({ ...draftBrand, products: e.target.value })}
                            className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-slate-600 mb-1">主要竞品（逗号分隔）</label>
                          <input
                            type="text"
                            value={draftBrand.competitors}
                            onChange={(e) => setDraftBrand({ ...draftBrand, competitors: e.target.value })}
                            className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {step === 2 && activeBrand && (
            <div className="space-y-5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">报告标题</label>
                <input
                  type="text"
                  value={reportTitle}
                  onChange={(e) => setReportTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              {/* Report Tier */}
              {!effectivePerms.isSalesOnly && effectivePerms.allowedReportTiers.length > 1 && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">报告深度定位</label>
                  <div className="grid grid-cols-2 gap-3">
                    {(['OPS_DEEP', 'SALES_MID'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTier(t)}
                        className={`text-left p-3 rounded-lg border cursor-pointer ${
                          tier === t ? 'border-blue-600 bg-blue-50/40' : 'border-slate-200'
                        }`}
                      >
                        <div className="text-sm font-semibold text-slate-900">{REPORT_TIER_META[t].label}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{REPORT_TIER_META[t].audience}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Single Data Source Rule */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">
                    单一数据源选择（每份报告严格绑定 1 个数据源，不跨源混拼）
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={!effectivePerms.permissions.useAgentData || reusableAgentBatches.length === 0}
                    onClick={() => setSourceType('AGENT_REUSE')}
                    className={`text-left p-3.5 rounded-lg border transition-colors ${
                      effectiveSourceType === 'AGENT_REUSE'
                        ? 'border-blue-600 bg-blue-50/40'
                        : 'border-slate-200'
                    } ${
                      !effectivePerms.permissions.useAgentData || reusableAgentBatches.length === 0
                        ? 'opacity-50 cursor-not-allowed bg-slate-50'
                        : 'cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <Database className="w-4 h-4 text-blue-600" />
                      <span>复用 GEO Agent 已有数据</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {!effectivePerms.permissions.useAgentData
                        ? '当前角色无 Agent 数据复用权限'
                        : reusableAgentBatches.length === 0
                        ? '该品牌尚未接入 GEO Agent 监测周期'
                        : '直接调用已完成周期，0 内部 Token 消耗，支持历史趋势对比'}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSourceType('REPORT_FRESH_RUN')}
                    className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                      effectiveSourceType === 'REPORT_FRESH_RUN'
                        ? 'border-blue-600 bg-blue-50/40'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <Sparkles className="w-4 h-4 text-blue-600" />
                      <span>报告系统整套新采集（内部 Token）</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      不扣客户 Agent 额度；产出独立版本且默认不合并进 Agent 日常数据
                    </p>
                  </button>
                </div>
              </div>

              {effectiveSourceType === 'AGENT_REUSE' ? (
                <div className="border border-slate-200 rounded-lg p-4 space-y-2">
                  <div className="text-xs font-medium text-slate-700">选择要复用的 GEO Agent 监测周期</div>
                  {reusableAgentBatches.map((b) => (
                    <label
                      key={b.id}
                      className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer"
                    >
                      <input
                        type="radio"
                        name="agentBatch"
                        checked={(selectedAgentBatchId || reusableAgentBatches[0]?.id) === b.id}
                        onChange={() => setSelectedAgentBatchId(b.id)}
                        className="mt-0.5"
                      />
                      <div className="text-xs">
                        <div className="font-medium text-slate-900">{b.agentCycleLabel}</div>
                        <div className="text-slate-500 mt-0.5 tabular-nums">
                          批次 {b.id} · {b.market}/{b.language} · {b.samplingRuns} 次采样（{b.credibilityTier}）· 有效回答率 {b.validAnswerRate}% · 内部成本 ¥0.00
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              ) : (
                <div className="space-y-4 border-t border-slate-200 pt-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        目标海外市场与语言
                      </label>
                      <select
                        value={marketIdx}
                        onChange={(e) => setMarketIdx(Number(e.target.value))}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                      >
                        {MARKET_OPTIONS.map((m, idx) => (
                          <option key={`${m.market}-${m.language}`} value={idx}>
                            {m.market} / {m.language}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        采样重复次数（当前角色上限 {effectivePerms.maxSamplingRuns} 次）
                      </label>
                      {effectivePerms.permissions.adjustSamplingRuns ? (
                        <div className="flex items-center gap-3">
                          <input
                            type="range"
                            min={1}
                            max={effectivePerms.maxSamplingRuns}
                            value={samplingRuns}
                            onChange={(e) => setSamplingRuns(Number(e.target.value))}
                            className="flex-1 accent-blue-600"
                          />
                          <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums w-14 text-right">
                            {samplingRuns} 次
                          </span>
                        </div>
                      ) : (
                        <div className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-600 tabular-nums">
                          固定 1 次（单次快照 · 售前角色不可调）
                        </div>
                      )}
                      <div className="text-[11px] text-slate-500 mt-1">
                        {samplingRuns >= 20
                          ? '20～30 次：决策级稳定采样（整批现跑）'
                          : samplingRuns >= 5
                          ? '5～19 次：趋势级采样（整批现跑）'
                          : '1 次：单次快照，支持 7 天单题缓存，无历史周期趋势'}
                      </div>
                    </div>
                  </div>

                  {/* Overseas AI Platforms */}
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      海外 AI 平台范围（仅支持海外平台，不拆网页版/手机版）
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {OVERSEAS_PLATFORMS.map((p) => {
                        const checked = selectedPlatforms.includes(p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => togglePlatform(p.id)}
                            className={`px-3 py-2 rounded-lg border text-xs font-medium text-left flex items-center justify-between cursor-pointer ${
                              checked
                                ? 'border-blue-600 bg-blue-50/40 text-blue-700'
                                : 'border-slate-200 text-slate-600'
                            }`}
                          >
                            <span className="truncate">{p.label}</span>
                            {checked && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Six Universal Buyer Personas */}
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      六类通用买家人设覆盖（结合业务自动生成自然提问，不机械拼接）
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {UNIVERSAL_BUYER_PERSONAS.map((p) => {
                        const checked = selectedPersonas.includes(p.role);
                        return (
                          <button
                            key={p.role}
                            type="button"
                            onClick={() => togglePersona(p.role)}
                            className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                              checked
                                ? 'border-blue-600 bg-blue-50/40'
                                : 'border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <div className="text-xs font-semibold text-slate-900 flex items-center justify-between">
                              <span>{p.role}</span>
                              {checked && <Check className="w-3.5 h-3.5 text-blue-600" />}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5 truncate">{p.focus}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Sales optional reference upload note & 7-day Cache toggle */}
                  {tier === 'SALES_MID' && !activeBrand.hasKnowledgeBase && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        参考产品资料（可选；未上传时默认参照客户官网公开信息，仅标注差异待核实）
                      </label>
                      <input
                        type="text"
                        value={uploadedRefNote}
                        onChange={(e) => setUploadedRefNote(e.target.value)}
                        placeholder="如：已附加 2026 产品手册 PDF 规格摘要（留空则默认授权抓取官网公开页）"
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                      />
                    </div>
                  )}

                  {(!effectivePerms.permissions.adjustSamplingRuns || samplingRuns === 1) && (
                    <label className="flex items-start gap-2.5 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={useCache}
                        onChange={(e) => setUseCache(e.target.checked)}
                        className="mt-0.5 accent-blue-600"
                      />
                      <div>
                        <span className="font-medium text-slate-900">
                          优先命中 7 天「单题 × 平台」匿名底层缓存（推荐）
                        </span>
                        <p className="text-slate-500 mt-0.5">
                          底层客观 AI 回答可匿名复用以节省内部 Token，不暴露任何历史测试方；取消勾选则强制全量重新采集。
                        </p>
                      </div>
                    </label>
                  )}
                </div>
              )}
            </div>
          )}

          {step === 3 && activeBrand && (
            <div className="space-y-4">
              {effectiveSourceType === 'REPORT_FRESH_RUN' && cachePreview && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">
                      本次内部 Token 消耗与缓存预估（不扣客户 Agent 额度）
                    </span>
                    <span className="text-[11px] text-slate-500">{cachePreview.cacheModeLabel}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-xs tabular-nums">
                    <div>
                      <div className="text-slate-500">计划总调用</div>
                      <div className="text-base font-semibold text-slate-900 mt-0.5">
                        {cachePreview.totalPlannedCalls} 次
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">命中 7 天缓存</div>
                      <div className="text-base font-semibold text-emerald-700 mt-0.5">
                        {cachePreview.cacheHitCalls} 次
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">实跑 Token 估算</div>
                      <div className="text-base font-semibold text-slate-900 mt-0.5">
                        {(cachePreview.estimatedTokens / 1000).toFixed(1)}k
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">预计内部成本</div>
                      <div className="text-base font-semibold text-blue-700 mt-0.5">
                        ¥{cachePreview.estimatedCostCny.toFixed(2)}
                        {cachePreview.savedCostCny > 0 && (
                          <span className="text-[11px] font-normal text-emerald-700 ml-1">
                            (省 ¥{cachePreview.savedCostCny.toFixed(2)})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="text-xs font-medium text-slate-700">
                    系统生成的监测问题范围（共 {activeQuestions.length} / {questions.length} 题 · 可勾选圈定范围）
                  </div>
                  <div className="text-[11px] text-slate-500 flex items-center gap-1">
                    <Info className="w-3.5 h-3.5" />
                    <span>热度口径：海外搜索引擎关键词月搜索量映射 / 相对热度兜底</span>
                  </div>
                </div>
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-72 overflow-y-auto">
                  {questions.map((q) => {
                    const included = !excludedQuestionIds.includes(q.id);
                    return (
                      <label
                        key={q.id}
                        className={`flex items-start gap-3 p-3 text-xs transition-colors ${
                          effectiveSourceType === 'AGENT_REUSE'
                            ? 'bg-slate-50/50'
                            : 'hover:bg-slate-50 cursor-pointer'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={effectiveSourceType === 'AGENT_REUSE'}
                          checked={included}
                          onChange={() =>
                            setExcludedQuestionIds((prev) =>
                              prev.includes(q.id) ? prev.filter((id) => id !== q.id) : [...prev, q.id],
                            )
                          }
                          className="mt-0.5 accent-blue-600"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-slate-900 leading-snug">{q.text}</div>
                          <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap gap-x-2 gap-y-0.5 tabular-nums">
                            <span>{q.persona}</span>
                            <span>·</span>
                            <span>{q.purchaseStage}</span>
                            <span>·</span>
                            <span>{q.questionType}</span>
                            <span>·</span>
                            <span>热度 {q.heatScore}（{q.heatTier}）</span>
                            <span>·</span>
                            <span>关键词：{q.keywords.join(', ')}</span>
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{q.heatSource}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 flex items-center justify-between bg-slate-50/60 rounded-b-xl">
          <div className="text-xs text-slate-500">
            {activeStaff.monthlyCollectionQuota !== null && effectiveSourceType === 'REPORT_FRESH_RUN'
              ? `当前销售本月配额：已用 ${activeStaff.monthlyCollectionUsed} / ${activeStaff.monthlyCollectionQuota} 次`
              : '新采集本身不设前置数据审核，确认环节聚焦于报告结论交付'}
          </div>
          <div className="flex items-center gap-2.5">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                上一步
              </button>
            )}
            {step === 1 && (
              <button
                type="button"
                onClick={goToStep2}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                下一步：配置数据源
              </button>
            )}
            {step === 2 && (
              <button
                type="button"
                onClick={goToStep3}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                下一步：核对问题与费用
              </button>
            )}
            {step === 3 && (
              <button
                type="button"
                onClick={handleSubmit}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                {effectiveSourceType === 'AGENT_REUSE' ? '复用数据并生成报告' : '启动采集并生成整套报告'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
