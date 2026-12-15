import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Code2,
  Edit2,
  Globe,
  Lock,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useGeoReportStore } from '../../store/useGeoReportStore';
import type { BrandProfile, DataBatch, DeliveryReport, QuestionItem } from '../../types/geo';
import { ReportModulesRenderer } from '../reports/ReportModulesRenderer';

const MAX_CLIENT_QUESTIONS = 5;

export const ClientSelfServicePlugin: React.FC = () => {
  const {
    brands,
    generateQuestionsForBrand,
    createClientSelfServiceReport,
    showToast,
  } = useGeoReportStore();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [brandName, setBrandName] = useState('');
  const [website, setWebsite] = useState('');
  const [market, setMarket] = useState('北美');
  const [language, setLanguage] = useState('英语');
  const [needManualFallback, setNeedManualFallback] = useState(false);
  const [manualIndustry, setManualIndustry] = useState('');
  const [manualProduct, setManualProduct] = useState('');
  const [stepError, setStepError] = useState<string | null>(null);

  const [resolvedBrand, setResolvedBrand] = useState<BrandProfile | null>(null);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [editingQId, setEditingQId] = useState<string | null>(null);
  const [editingQText, setEditingQText] = useState('');
  const [newCustomQ, setNewCustomQ] = useState('');

  const [contact, setContact] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [verifyCode, setVerifyCode] = useState('');
  const [showEmbedCode, setShowEmbedCode] = useState(false);

  const [result, setResult] = useState<{ report: DeliveryReport; batch: DataBatch } | null>(null);

  const handleQuickFill = (name: string, site: string, mkt: string, lang: string) => {
    setBrandName(name);
    setWebsite(site);
    setMarket(mkt);
    setLanguage(lang);
    setNeedManualFallback(false);
    setStepError(null);
  };

  const handleStep1Next = (e: React.FormEvent) => {
    e.preventDefault();
    setStepError(null);
    const trimmed = brandName.trim();
    if (!trimmed) {
      setStepError('请输入您想诊断的品牌名称。');
      return;
    }

    const matched = brands.find(
      (b) =>
        b.name.toLowerCase() === trimmed.toLowerCase() ||
        b.aliases.some((a) => a.toLowerCase() === trimmed.toLowerCase()),
    );

    if (matched) {
      setResolvedBrand(matched);
      const generated = generateQuestionsForBrand(
        matched,
        market,
        language,
        ['企业管理者', '技术负责人', '采购负责人', '运营负责人', '财务负责人'],
        MAX_CLIENT_QUESTIONS,
      );
      setQuestions(generated);
      setStep(2);
      return;
    }

    const recognizable =
      website.trim().length > 5 ||
      /tech|solar|robot|bio|med|auto|cloud|bike|energy/i.test(trimmed);

    if (!recognizable && !needManualFallback) {
      setNeedManualFallback(true);
      setStepError(
        `公开语义库中关于「${trimmed}」的可核验信息不足。为避免编造品牌背景，请补充官网 URL，或在下方填写行业与核心产品后继续。`,
      );
      return;
    }

    if (needManualFallback && !website.trim() && (!manualIndustry.trim() || !manualProduct.trim())) {
      setStepError('请至少补充品牌官网 URL，或手动填写所属行业与核心产品。');
      return;
    }

    const slug = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '') || 'custombrand';
    const tempBrand: BrandProfile = {
      id: `brand-self-${Date.now().toString(36)}`,
      name: trimmed,
      aliases: [],
      website: website.trim() || `https://www.${slug}.com`,
      industry: manualIndustry.trim() || '出海制造与企业级服务',
      products: [manualProduct.trim() || `${trimmed} Core Product`],
      defaultMarket: market,
      defaultLanguage: language,
      competitors: ['Global Leader A', 'Regional Benchmark B'],
      hasAgentAccess: false,
      hasKnowledgeBase: false,
      recognitionStatus: needManualFallback ? '人工已校准' : '自动识别',
      updatedAt: new Date().toISOString().slice(0, 10),
      updatedBy: '客户自助插件',
    };

    setResolvedBrand(tempBrand);
    const generated = generateQuestionsForBrand(
      tempBrand,
      market,
      language,
      ['企业管理者', '技术负责人', '采购负责人', '运营负责人', '财务负责人'],
      MAX_CLIENT_QUESTIONS,
    );
    setQuestions(generated);
    setStep(2);
  };

  const handleSaveEditQuestion = (id: string) => {
    const t = editingQText.trim();
    if (!t) return;
    setQuestions((prev) =>
      prev.map((q) => (q.id === id ? { ...q, text: t, isCustom: true } : q)),
    );
    setEditingQId(null);
    setEditingQText('');
  };

  const handleRemoveQuestion = (id: string) => {
    setQuestions((prev) => prev.filter((q) => q.id !== id));
  };

  const handleAddCustomQuestion = () => {
    const t = newCustomQ.trim();
    if (!t || questions.length >= MAX_CLIENT_QUESTIONS) return;
    const item: QuestionItem = {
      id: `q-custom-${Date.now().toString(36)}`,
      text: t,
      questionType: '选型对比',
      keywords: [resolvedBrand?.name || brandName, market],
      persona: '企业管理者',
      purchaseStage: '认知探索',
      intent: '客户自助补充关注问题',
      primaryFocus: '自定义核心业务场景',
      heatScore: 68,
      heatTier: '中',
      heatSource: '客户自助录入（按行业同义词映射相对热度）',
      isCustom: true,
    };
    setQuestions((prev) => [...prev, item]);
    setNewCustomQ('');
  };

  const handleSendCode = () => {
    setStepError(null);
    if (!contact.trim() || (!contact.includes('@') && contact.replace(/\D/g, '').length < 8)) {
      setStepError('请输入有效的企业邮箱或手机号以接收验证码。');
      return;
    }
    setCodeSent(true);
    setVerifyCode('6688');
    showToast('已发送验证码（演示验证码：6688）');
  };

  const handleUnlockReport = (e: React.FormEvent) => {
    e.preventDefault();
    setStepError(null);
    if (!resolvedBrand) return;
    if (!contact.trim()) {
      setStepError('请填写手机号或企业邮箱。');
      return;
    }
    if (!codeSent || verifyCode.trim() !== '6688') {
      setStepError('请先获取并输入正确的验证码（演示验证码为 6688）。');
      return;
    }

    const res = createClientSelfServiceReport({
      brand: resolvedBrand,
      market,
      language,
      questions: questions.slice(0, MAX_CLIENT_QUESTIONS),
      contact: contact.trim(),
    });
    setResult(res);
    setStep(4);
    showToast('基础诊断报告已生成，留资信息已通过 Webhook 推送至外部 CRM');
  };

  const handleReset = () => {
    setStep(1);
    setBrandName('');
    setWebsite('');
    setNeedManualFallback(false);
    setManualIndustry('');
    setManualProduct('');
    setResolvedBrand(null);
    setQuestions([]);
    setContact('');
    setCodeSent(false);
    setVerifyCode('');
    setResult(null);
    setStepError(null);
  };

  return (
    <div className="max-w-5xl mx-auto py-8 px-4 sm:px-6 space-y-6">
      {/* Standalone Embeddable Plugin Header */}
      <div className="bg-white border border-slate-200 rounded-md p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-blue-700 font-medium">
            <Globe className="w-3.5 h-3.5" />
            <span>独立嵌入插件 · 客户无需注册或登录后台</span>
          </div>
          <h1 className="text-xl font-semibold text-slate-900 mt-1">
            海外 AI 品牌可见性快速诊断（轻量 5 题版）
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            输入品牌名即可在 ChatGPT、Gemini、Perplexity 三大海外 AI 平台完成单次快速扫描（强制复用 7 天缓存防刷，约 30 秒出基础报告）。
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowEmbedCode((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 border border-slate-200 rounded-md shrink-0 cursor-pointer"
        >
          <Code2 className="w-3.5 h-3.5" />
          {showEmbedCode ? '收起嵌入代码' : '官网嵌入代码'}
        </button>
      </div>

      {showEmbedCode && (
        <div className="bg-slate-900 text-slate-200 rounded-md p-4 font-mono text-xs overflow-x-auto">
          <div className="text-slate-400 mb-1.5">将以下独立插件片段嵌入企业官网或落地页，线索自动外推至现有 CRM：</div>
          <code>{`<iframe src="https://geo-plugin.company.com/embed/self-diagnosis?lang=zh&maxQuestions=5" width="100%" height="760" frameborder="0"></iframe>`}</code>
        </div>
      )}

      {/* Progress Indicator */}
      <div className="bg-white border border-slate-200 rounded-md px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        {[
          { num: 1, label: '1. 输入品牌与市场' },
          { num: 2, label: '2. 确认轻量 5 题' },
          { num: 3, label: '3. 验证码解锁报告' },
          { num: 4, label: '4. 查看基础诊断报告' },
        ].map((item) => (
          <div
            key={item.num}
            className={`flex items-center gap-1.5 ${
              step === item.num
                ? 'text-blue-700 font-semibold'
                : step > item.num
                ? 'text-emerald-700 font-medium'
                : 'text-slate-400'
            }`}
          >
            {step > item.num && <CheckCircle2 className="w-3.5 h-3.5" />}
            <span>{item.label}</span>
          </div>
        ))}
      </div>

      {/* Step 1: Brand Input */}
      {step === 1 && (
        <form onSubmit={handleStep1Next} className="bg-white border border-slate-200 rounded-md p-6 space-y-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <span className="font-semibold text-sm text-slate-900">第一步：填写待诊断品牌与海外目标市场</span>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-400">快速体验：</span>
              <button
                type="button"
                onClick={() => handleQuickFill('VeloTech E-Bike', 'https://www.velotech-ebike.com', '欧洲', '英语')}
                className="px-2 py-1 text-[11px] text-slate-700 hover:text-blue-700 border border-slate-200 rounded cursor-pointer"
              >
                VeloTech E-Bike（命中缓存）
              </button>
              <button
                type="button"
                onClick={() => handleQuickFill('SunCore Energy', 'https://www.suncore-energy.com', '北美', '英语')}
                className="px-2 py-1 text-[11px] text-slate-700 hover:text-blue-700 border border-slate-200 rounded cursor-pointer"
              >
                SunCore Energy
              </button>
              <button
                type="button"
                onClick={() => handleQuickFill('明远精密测试品牌', '', '德国', '德语')}
                className="px-2 py-1 text-[11px] text-slate-700 hover:text-amber-700 border border-slate-200 rounded cursor-pointer"
              >
                触发“识别不足”兜底
              </button>
            </div>
          </div>

          {stepError && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-md flex items-start gap-2 text-amber-900">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{stepError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">品牌名称 *</label>
              <input
                type="text"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="例如：VeloTech E-Bike 或 APW Waterjet"
                className="w-full px-3 py-2 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">品牌官网 URL（可选，识别不足时补充）</label>
              <input
                type="text"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://www.yourbrand.com"
                className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">海外目标市场</label>
              <select
                value={market}
                onChange={(e) => setMarket(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-md bg-white focus:outline-none focus:border-blue-600"
              >
                <option value="北美">北美</option>
                <option value="欧洲">欧洲</option>
                <option value="德国">德国</option>
                <option value="英国">英国</option>
                <option value="亚太（海外）">亚太（海外）</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">诊断提问语言</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-md bg-white focus:outline-none focus:border-blue-600"
              >
                <option value="英语">英语</option>
                <option value="德语">德语</option>
                <option value="法语">法语</option>
                <option value="西班牙语">西班牙语</option>
              </select>
            </div>
          </div>

          {needManualFallback && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3">
              <div className="font-medium text-slate-800">手动补充品牌背景（或填写上方官网 URL）</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1">所属行业</label>
                  <input
                    type="text"
                    value={manualIndustry}
                    onChange={(e) => setManualIndustry(e.target.value)}
                    placeholder="例如：工业装备 · 精密零部件"
                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">核心产品 / 服务</label>
                  <input
                    type="text"
                    value={manualProduct}
                    onChange={(e) => setManualProduct(e.target.value)}
                    placeholder="例如：CNC Precision Components"
                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-md"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="pt-2 flex items-center justify-between">
            <span className="text-[11px] text-slate-500">
              监测范围：海外 AI 平台（ChatGPT · Gemini · Perplexity）· 固定 1 次快速采样
            </span>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              生成轻量 5 题
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      )}

      {/* Step 2: Confirm / Edit 5 Questions */}
      {step === 2 && resolvedBrand && (
        <div className="bg-white border border-slate-200 rounded-md p-6 space-y-4 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                第二步：确认「{resolvedBrand.name}」的 5 道核心监测问题
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                行业：{resolvedBrand.industry} · 官网：{resolvedBrand.website} · 为保障极速出报告，客户自助上限固定为 {MAX_CLIENT_QUESTIONS} 题，支持直接修改或替换为您更关心的真实买家问题。
              </p>
            </div>
            <span className="font-mono tabular-nums text-xs font-medium text-blue-700 shrink-0">
              当前 {questions.length} / {MAX_CLIENT_QUESTIONS} 题
            </span>
          </div>

          <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
            {questions.map((q, idx) => (
              <div key={q.id} className="p-3.5 flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  {editingQId === q.id ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={editingQText}
                        onChange={(e) => setEditingQText(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 border border-blue-500 rounded-md focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveEditQuestion(q.id)}
                        className="px-2.5 py-1.5 text-white bg-blue-700 rounded-md cursor-pointer"
                      >
                        确定
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingQId(null)}
                        className="px-2.5 py-1.5 text-slate-600 border border-slate-200 rounded-md cursor-pointer"
                      >
                        取消
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="text-slate-900 font-medium leading-relaxed">
                        <span className="font-mono text-slate-400 mr-1.5">0{idx + 1}.</span>
                        {q.text}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                        <span>{q.persona}</span>
                        <span>·</span>
                        <span>{q.purchaseStage}</span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">热度 {q.heatScore}（{q.heatTier}）</span>
                        {q.isCustom && (
                          <>
                            <span>·</span>
                            <span className="text-blue-700">已自定义</span>
                          </>
                        )}
                      </div>
                    </>
                  )}
                </div>
                {editingQId !== q.id && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingQId(q.id);
                        setEditingQText(q.text);
                      }}
                      className="p-1.5 text-slate-500 hover:text-blue-700 rounded cursor-pointer"
                      title="修改问题"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    {questions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveQuestion(q.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                        title="移除后可手动添加新题"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {questions.length < MAX_CLIENT_QUESTIONS && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newCustomQ}
                onChange={(e) => setNewCustomQ(e.target.value)}
                placeholder="手动补充您最关心的一个海外买家提问..."
                className="flex-1 px-3 py-1.5 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
              />
              <button
                type="button"
                onClick={handleAddCustomQuestion}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                添加问题
              </button>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              返回修改品牌
            </button>
            <button
              type="button"
              disabled={questions.length === 0}
              onClick={() => {
                setStepError(null);
                setStep(3);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-md cursor-pointer"
            >
              确认 5 题，下一步验证解锁
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Verification Code Lead Capture */}
      {step === 3 && resolvedBrand && (
        <form onSubmit={handleUnlockReport} className="bg-white border border-slate-200 rounded-md p-6 space-y-4 text-xs max-w-xl mx-auto">
          <div className="space-y-1 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-1.5 text-blue-700 font-medium">
              <ShieldCheck className="w-4 h-4" />
              <span>第三步：验证联系方式，立即生成基础诊断报告</span>
            </div>
            <p className="text-[11px] text-slate-500">
              验证后立即在当前页查看「{resolvedBrand.name}」的海外 AI 诊断结果，并同步发送报告副本。无需注册后台账号。
            </p>
          </div>

          {stepError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-rose-800">
              {stepError}
            </div>
          )}

          <div>
            <label className="block font-medium text-slate-700 mb-1">企业邮箱或手机号 *</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="例如：alex@velotech-ebike.com 或 13800138000"
                className="flex-1 px-3 py-2 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
              />
              <button
                type="button"
                onClick={handleSendCode}
                className="inline-flex items-center gap-1 px-3 py-2 font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md shrink-0 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {codeSent ? '重新发送' : '获取验证码'}
              </button>
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">
              6/4 位验证码 * {codeSent && <span className="text-emerald-700 font-mono font-normal ml-1">（演示码：6688）</span>}
            </label>
            <input
              type="text"
              value={verifyCode}
              onChange={(e) => setVerifyCode(e.target.value)}
              placeholder="请输入验证码"
              className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-[11px] text-slate-600 flex items-start gap-2">
            <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
            <span>
              防刷与成本保护机制：本诊断固定执行 1 次采样并强制命中 7 天匿名底层缓存；留资信息仅用于发送报告并自动同步至公司外部 CRM 跟进。
            </span>
          </div>

          <div className="pt-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              返回调整问题
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
            >
              立即解锁基础诊断报告
            </button>
          </div>
        </form>
      )}

      {/* Step 4: Instant Basic Report */}
      {step === 4 && result && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-md p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-medium text-emerald-700">
                基础诊断已完成 · 数据批次 {result.batch.id}（1 次采样 · 命中 {result.batch.cacheHitCalls} 条 7 天缓存）
              </div>
              <h2 className="text-base font-semibold text-slate-900">{result.report.title}</h2>
              <p className="text-xs text-slate-500">
                本报告仅展示有限 5 题范围内的基础可见性快照，不包含周期趋势、竞品全量拆解与知识库事实判定。
              </p>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 border border-slate-200 rounded-md shrink-0 cursor-pointer"
            >
              诊断其他品牌
            </button>
          </div>

          <ReportModulesRenderer
            report={result.report}
            batch={result.batch}
            snapshot={result.report.workingDraft}
            editable={false}
          />

          {/* Lead Conversion CTA */}
          <div className="bg-slate-900 text-white rounded-md p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold">想要查看 6 类买家人设缺口、核心竞品声量（SOV）与决策级优化方案？</h3>
              <p className="text-xs text-slate-300 mt-1">
                我们已将您的基础报告同步至顾问团队（{contact}），您也可以立即预约 1 对 1 海外 GEO 深度诊断演示。
              </p>
            </div>
            <button
              type="button"
              onClick={() => showToast('已登记预约意向，GEO 顾问将在 1 个工作日内与您联系')}
              className="px-4 py-2 text-xs font-medium text-slate-900 bg-white hover:bg-slate-100 rounded-md shrink-0 cursor-pointer"
            >
              预约完整版深度诊断
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
