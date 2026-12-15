import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  History,
  Link2,
  Lock,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { useGeoReportStore } from '../../store/useGeoReportStore';
import { REPORT_TIER_META } from '../../data/moduleRegistry';
import { ReportModulesRenderer } from '../reports/ReportModulesRenderer';
import { buildStandaloneReportHtml, triggerHtmlDownload } from '../../utils/exportHtml';

const NAV_CHAPTERS = [
  { id: 'service_delivery', label: '诊断总结', modules: ['delivery.ops_conclusion', 'delivery.work_and_plan'] },
  { id: 'brand_performance', label: '数据总览', modules: ['overview.scope', 'overview.quality', 'brand.core_metrics', 'brand.period_trend'] },
  { id: 'platform_persona', label: '平台与人设', modules: ['platform.breakdown', 'persona.matrix'] },
  { id: 'competitors', label: '竞品分析', modules: ['competitors.benchmark'] },
  { id: 'sources_evidence', label: '信源分析', modules: ['sources.domain_ranking'] },
  { id: 'sentiment', label: '舆情表现', modules: ['sentiment.keywords_evidence', 'sentiment.fact_vs_opinion'] },
  { id: 'questions_keywords', label: '问题与回答', modules: ['questions.heat_overview', 'questions.answer_details'] },
  { id: 'next_steps', label: '下一步建议', modules: [] as string[] },
];

export const ClientReadonlyReportView: React.FC = () => {
  const {
    reports,
    deliveryReportId,
    openClientDelivery,
    getBatchById,
    showToast,
  } = useGeoReportStore();

  const publishedReports = useMemo(
    () => reports.filter((r) => r.versions.length > 0),
    [reports],
  );

  const report = useMemo(() => {
    const byId = reports.find((r) => r.id === deliveryReportId);
    if (byId && byId.versions.length > 0) return byId;
    return publishedReports[0] ?? reports[0];
  }, [reports, deliveryReportId, publishedReports]);

  const batch = report ? getBatchById(report.dataBatchId) : undefined;

  const [selectedVersionStr, setSelectedVersionStr] = useState<string>('');
  const [unlockedMap, setUnlockedMap] = useState<Record<string, boolean>>({});
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);

  useEffect(() => {
    if (report) {
      const latest = report.versions[report.versions.length - 1]?.version ?? report.currentVersion;
      setSelectedVersionStr(latest);
      setCodeInput('');
      setCodeError(null);
    }
  }, [report?.id, report?.versions.length]);

  if (!report || !batch) {
    return (
      <div className="max-w-3xl mx-auto py-16 px-4 text-center">
        <FileText className="w-8 h-8 text-slate-400 mx-auto mb-2" />
        <h2 className="text-sm font-semibold text-slate-900">暂无可预览的已发布交付报告</h2>
        <p className="text-xs text-slate-500 mt-1">
          请先在内部报告工作台确认结论并发布至少一份报告。
        </p>
      </div>
    );
  }

  const latestVersion = report.versions[report.versions.length - 1] ?? report.workingDraft;
  const activeSnapshot =
    report.versions.find((v) => v.version === selectedVersionStr) ?? latestVersion;
  const isViewingLatest = activeSnapshot.version === latestVersion.version;

  const needsAccessCode = Boolean(report.shareAccessCode) && !unlockedMap[report.id];

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (codeInput.trim() === report.shareAccessCode.trim()) {
      setUnlockedMap((prev) => ({ ...prev, [report.id]: true }));
      setCodeError(null);
    } else {
      setCodeError('访问口令不正确，请核对后重新输入。');
    }
  };

  const handleDownloadOfflineHtml = () => {
    const html = buildStandaloneReportHtml(report, batch, activeSnapshot);
    triggerHtmlDownload(`${report.brandName}-${report.id}-${activeSnapshot.version}.html`, html);
    showToast(`已生成离线独立 HTML 文件（${activeSnapshot.version}）`);
  };

  const visibleNavChapters = NAV_CHAPTERS.filter(
    (ch) =>
      ch.modules.length === 0 ||
      ch.modules.some((mId) => activeSnapshot.enabledModuleIds.includes(mId)),
  );

  const shareUrl = `https://reports.geo-delivery.io/r/${report.shareSlug}`;
  const tierMeta = REPORT_TIER_META[report.tier];
  const totalCitations = batch.sourceDomains.reduce((sum, d) => sum + d.citationCount, 0);

  return (
    <div className="min-h-screen bg-[#F4F6FA] pb-16">
      {/* Sticky Deep-Navy Report Navigation Bar (Exact Roborock sticky topbar style) */}
      {!needsAccessCode && (
        <div className="no-print sticky top-0 z-20 bg-[#0B1732]/97 backdrop-blur border-b border-white/12 text-white shadow-[0_4px_20px_rgba(6,18,42,0.18)]">
          <div className="max-w-[1240px] mx-auto px-5 min-h-[64px] flex items-center justify-between gap-6">
            <div className="flex items-center gap-3 shrink-0">
              <span className="w-8 h-8 rounded-lg bg-[#1D56D8] inline-flex items-center justify-center text-xs font-bold tracking-tight">
                GEO
              </span>
              <div className="leading-tight">
                <div className="text-sm font-bold text-white whitespace-nowrap">{report.brandName}</div>
                <div className="text-[11px] text-[#9FB1D0] whitespace-nowrap">{tierMeta.shortLabel}交付报告</div>
              </div>
            </div>

            <nav className="hidden lg:flex items-center gap-1 overflow-x-auto text-sm font-semibold text-[#C5D1E6]">
              {visibleNavChapters.map((ch) => (
                <a
                  key={ch.id}
                  href={`#domain-${ch.id}`}
                  className="px-3 py-2 rounded-lg hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                >
                  {ch.label}
                </a>
              ))}
            </nav>

            <div className="flex items-center gap-2 shrink-0 text-xs">
              {report.versions.length > 0 && (
                <div className="inline-flex items-center gap-1.5 border border-white/20 rounded-lg px-2.5 py-1.5 text-slate-200">
                  <History className="w-3.5 h-3.5 text-blue-300" />
                  <select
                    value={activeSnapshot.version}
                    onChange={(e) => setSelectedVersionStr(e.target.value)}
                    className="bg-transparent font-mono text-xs text-white focus:outline-none cursor-pointer"
                  >
                    {report.versions
                      .slice()
                      .reverse()
                      .map((v, i) => (
                        <option key={v.version} value={v.version} className="text-slate-900">
                          {v.version}
                          {i === 0 ? '（最新）' : '（历史）'}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <button
                type="button"
                onClick={handleDownloadOfflineHtml}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-white/20 hover:bg-white/10 rounded-lg text-white whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                离线 HTML
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1D56D8] hover:bg-blue-600 rounded-lg font-semibold text-white whitespace-nowrap cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                导出 PDF
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Compact Hosted Link & Demo Report Switcher Strip */}
        <div className="no-print bg-white border border-[#DFE6F0] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <Link2 className="w-3.5 h-3.5 text-[#1D56D8] shrink-0" />
            <span className="font-mono text-slate-700 truncate max-w-xs sm:max-w-md">{shareUrl}</span>
            <span className="text-slate-300">|</span>
            <span className="text-slate-500">
              {isViewingLatest
                ? '固定在线链接自动展示最新确认版本'
                : `正在查阅历史归档快照 ${activeSnapshot.version}`}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-slate-500">切换交付报告：</span>
            <select
              value={report.id}
              onChange={(e) => openClientDelivery(e.target.value)}
              className="px-2.5 py-1 border border-slate-200 rounded-lg bg-slate-50 text-slate-800 font-medium focus:outline-none focus:border-[#1D56D8] cursor-pointer"
            >
              {publishedReports.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.brandName} · {r.id}（{r.currentVersion}）
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Access Code Gate */}
        {needsAccessCode ? (
          <div className="max-w-md mx-auto my-12 bg-white border border-[#DFE6F0] rounded-2xl p-7 shadow-[0_12px_34px_rgba(20,43,87,0.08)] space-y-5">
            <div className="flex items-center gap-2.5 text-[#0B1732]">
              <Lock className="w-4 h-4 text-[#1D56D8]" />
              <h2 className="text-base font-bold">受保护的客户专属交付报告</h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              报告「<strong className="text-[#0B1732]">{report.title}</strong>」已启用访问口令保护（有效期至{' '}
              <span className="font-mono">{report.shareExpiresAt}</span>），请输入负责运营提供的访问口令查阅只读交付版。
            </p>
            <form onSubmit={handleUnlock} className="space-y-4 text-sm">
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  访问口令
                  <span className="ml-2 font-mono font-normal text-xs text-[#1D56D8]">
                    （演示口令：{report.shareAccessCode}）
                  </span>
                </label>
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="请输入 4 位访问口令"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-[#1D56D8]"
                />
              </div>
              {codeError && <div className="text-xs text-rose-700">{codeError}</div>}
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="flex-1 py-2.5 font-semibold text-white bg-[#1D56D8] hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  验证并打开交付报告
                </button>
                <button
                  type="button"
                  onClick={() => setCodeInput(report.shareAccessCode)}
                  className="px-3.5 py-2.5 text-xs text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg cursor-pointer"
                >
                  一键填入
                </button>
              </div>
            </form>
          </div>
        ) : (
          <>
            {/* Architectural 2-Column Deep-Navy Cover Hero (Exact Roborock .hero + right-side .hero-snapshot!) */}
            <header
              className="relative overflow-hidden rounded-[20px] bg-[#0B1732] text-white px-7 py-9 sm:px-11 sm:py-11 shadow-[0_18px_50px_rgba(15,36,80,0.2)]"
              style={{
                backgroundImage:
                  'linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px)',
                backgroundSize: '96px 100%, 100% 68px',
              }}
            >
              {/* Concentric geometric arc accent */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-24 -top-28 w-96 h-96 rounded-full border border-[#5B8BFF]/35"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-12 -top-16 w-72 h-72 rounded-full border border-[#5B8BFF]/20"
              />

              <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                {/* Left Copy Zone */}
                <div className="lg:col-span-7 space-y-4">
                  <div className="text-xs font-bold tracking-[0.14em] text-[#8AA7EE]">
                    {tierMeta.label} · 内容版本 {activeSnapshot.version}
                  </div>
                  <h1 className="text-3xl sm:text-[42px] font-bold tracking-tight leading-[1.12] text-white [text-wrap:balance]">
                    {report.brandName}{' '}
                    <span className="text-[#79A0FF]">GEO 客户交付诊断报告</span>
                  </h1>
                  <p className="text-base text-[#C1CDE2] leading-relaxed max-w-2xl">
                    海外 AI 回答可见性、六类买家人设转化、竞品声量、信源引用与舆情事实核验全景交付。
                  </p>

                  {/* Clean unboxed metadata strip */}
                  <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#DCE6FF] font-mono">
                    <span>市场：{batch.market} / {batch.language}</span>
                    <span className="text-white/25">·</span>
                    <span>
                      覆盖平台：
                      {batch.platformMetrics.length > 0
                        ? batch.platformMetrics.map((p) => p.platformLabel).join('、')
                        : '暂无'}
                    </span>
                    <span className="text-white/25">·</span>
                    <span>数据版本：{batch.dataVersion}</span>
                    <span className="text-white/25">·</span>
                    <span>发布日期：{activeSnapshot.publishedAt ?? activeSnapshot.createdAt}</span>
                    <span className="text-white/25">·</span>
                    <span className="inline-flex items-center gap-1 text-emerald-300 font-sans font-medium">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {activeSnapshot.confirmedBy ? `经 ${activeSnapshot.confirmedBy} 确认` : '只读快照'}
                    </span>
                  </div>
                </div>

                {/* Right DATA SNAPSHOT Panel (Signature Roborock right-column hero summary card!) */}
                <div className="lg:col-span-5 rounded-2xl bg-white/[0.06] border border-white/15 p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-white/12">
                    <div>
                      <div className="text-[11px] font-bold tracking-[0.14em] text-[#8AA7EE]">
                        本批次数据快照
                      </div>
                      <div className="text-sm font-bold text-white mt-0.5">
                        {batch.sourceType === 'AGENT_REUSE' ? 'GEO Agent 周期数据复用' : '内部 Token 独立新采集'}
                      </div>
                    </div>
                    <span className="text-xs font-mono text-emerald-300 font-semibold">
                      {batch.credibilityTier}
                    </span>
                  </div>

                  <div className="divide-y divide-white/10 text-sm">
                    <div className="py-2.5 flex items-center justify-between">
                      <span className="text-[#C1CDE2]">监测业务问题</span>
                      <strong className="font-mono tabular-nums text-xl font-bold text-white">
                        {batch.questionCount}
                        <small className="text-xs font-normal text-[#9FB1D0] ml-1">题</small>
                      </strong>
                    </div>
                    <div className="py-2.5 flex items-center justify-between">
                      <span className="text-[#C1CDE2]">海外 AI 平台</span>
                      <strong className="font-mono tabular-nums text-xl font-bold text-white">
                        {batch.platformMetrics.length}
                        <small className="text-xs font-normal text-[#9FB1D0] ml-1">个</small>
                      </strong>
                    </div>
                    <div className="py-2.5 flex items-center justify-between">
                      <span className="text-[#C1CDE2]">采样调用规模</span>
                      <strong className="font-mono tabular-nums text-xl font-bold text-[#79A0FF]">
                        {batch.totalPlannedCalls}
                        <small className="text-xs font-normal text-[#9FB1D0] ml-1">
                          次（{batch.samplingRuns}轮）
                        </small>
                      </strong>
                    </div>
                    <div className="py-2.5 flex items-center justify-between">
                      <span className="text-[#C1CDE2]">引用信源频次</span>
                      <strong className="font-mono tabular-nums text-xl font-bold text-emerald-300">
                        {totalCitations}
                        <small className="text-xs font-normal text-[#9FB1D0] ml-1">次</small>
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            </header>

            {/* Full-Width Roborock-Structured Analytical Renderer */}
            <ReportModulesRenderer
              report={report}
              batch={batch}
              snapshot={activeSnapshot}
              editable={false}
            />

            {/* Data Freeze & Traceability Footer */}
            <footer className="bg-white border border-[#DFE6F0] rounded-[14px] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-slate-500">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#14966E] shrink-0 mt-0.5" />
                <span>
                  本报告已绑定冻结数据批次 <strong className="font-mono text-[#0B1732]">{batch.id}</strong>（版本{' '}
                  <strong className="font-mono text-[#0B1732]">{batch.dataVersion}</strong>），后续 GEO Agent 日常更新不会改动本交付数据；若运营发布新版修订，原在线链接自动展示最新确认版本。
                </span>
              </div>
              <div className="font-mono text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                负责人：{report.ownerName} · 有效期至 {report.shareExpiresAt}
              </div>
            </footer>
          </>
        )}
      </div>
    </div>
  );
};
