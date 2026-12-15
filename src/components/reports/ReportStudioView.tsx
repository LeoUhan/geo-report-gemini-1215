import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  History,
  Printer,
  Send,
  Settings2,
} from 'lucide-react';
import { useGeoReportStore } from '../../store/useGeoReportStore';
import { ANALYSIS_DOMAINS, REPORT_TIER_META } from '../../data/moduleRegistry';
import { ReportModulesRenderer } from './ReportModulesRenderer';
import { buildStandaloneReportHtml, triggerHtmlDownload } from '../../utils/exportHtml';

export const ReportStudioView: React.FC = () => {
  const {
    reports,
    selectedReportId,
    effectivePerms,
    getBatchById,
    setActiveView,
    openClientDelivery,
    updateWorkingDraft,
    publishReportVersion,
    updateShareSettings,
    showToast,
  } = useGeoReportStore();

  const report = reports.find((r) => r.id === selectedReportId) ?? reports[0];
  const batch = report ? getBatchById(report.dataBatchId) : undefined;

  const [publishOpen, setPublishOpen] = useState(false);
  const [changeNote, setChangeNote] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [accessCodeDraft, setAccessCodeDraft] = useState(report?.shareAccessCode ?? '');
  const [expiresDraft, setExpiresDraft] = useState(report?.shareExpiresAt ?? '2027-01-31');

  if (!report || !batch) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <p className="text-sm text-slate-600">未找到对应报告或数据批次。</p>
        <button
          type="button"
          onClick={() => setActiveView('reports')}
          className="mt-4 px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-lg cursor-pointer"
        >
          返回报告库
        </button>
      </div>
    );
  }

  const tierMeta = REPORT_TIER_META[report.tier];
  const draft = report.workingDraft;
  const canEditOps = report.tier === 'OPS_DEEP' && effectivePerms.permissions.confirmConclusion;
  const shareUrl = `${window.location.origin}/r/${report.shareSlug}`;

  const toggleSubModule = (subId: string) => {
    if (!canEditOps) return;
    updateWorkingDraft(report.id, (prev) => ({
      ...prev,
      enabledModuleIds: prev.enabledModuleIds.includes(subId)
        ? prev.enabledModuleIds.filter((id) => id !== subId)
        : [...prev.enabledModuleIds, subId],
    }));
  };

  const toggleDomainConfirmed = (domainId: string) => {
    if (!canEditOps) return;
    updateWorkingDraft(report.id, (prev) => ({
      ...prev,
      confirmedDomainIds: prev.confirmedDomainIds.includes(domainId)
        ? prev.confirmedDomainIds.filter((id) => id !== domainId)
        : [...prev.confirmedDomainIds, domainId],
    }));
  };

  const handlePublish = () => {
    const res = publishReportVersion(report.id, changeNote);
    if (res.ok) {
      setPublishOpen(false);
      setChangeNote('');
    } else if (res.error) {
      showToast(res.error);
    }
  };

  const handleExportHtml = () => {
    const html = buildStandaloneReportHtml(report, batch, draft);
    triggerHtmlDownload(`${report.brandName}-${report.currentVersion}.html`, html);
    showToast('已下载离线单文件 HTML 报告');
  };

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    showToast(`已复制在线交付链接：${shareUrl}`);
  };

  return (
    <div className="space-y-5">
      {/* Studio Action Header */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setActiveView('reports')}
            className="mt-0.5 p-1.5 text-slate-500 hover:text-slate-900 border border-slate-200 rounded-lg cursor-pointer shrink-0"
            aria-label="返回报告列表"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 truncate">{report.title}</h2>
            <div className="text-xs text-slate-500 mt-0.5 tabular-nums flex flex-wrap items-center gap-x-2">
              <span>{tierMeta.label}</span>
              <span>·</span>
              <span>当前版本 {report.currentVersion}</span>
              <span>·</span>
              <span>数据批次 {batch.id}（{batch.dataVersion}）</span>
              <span>·</span>
              <span className={report.status === '已发布' ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                {report.status}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <History className="w-3.5 h-3.5" />
            <span>版本快照 ({report.versions.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setAccessCodeDraft(report.shareAccessCode);
              setExpiresDraft(report.shareExpiresAt);
              setShareOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>链接与导出</span>
          </button>

          {report.status === '已发布' && (
            <button
              type="button"
              onClick={() => openClientDelivery(report.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>预览客户交付页</span>
            </button>
          )}

          {canEditOps && (
            <button
              type="button"
              onClick={() => setPublishOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{report.status === '已发布' ? '发布新内容版本' : '确认结论并发布'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Split Workspace: Left Module Selector + Right Report Canvas */}
      <div className="grid grid-cols-1 lg:grid-cols-[290px_minmax(0,1fr)] gap-6 items-start">
        {/* Left Extensible 8-Domain Module Picker */}
        <aside className="no-print bg-white border border-slate-200 rounded-xl p-4 space-y-4 lg:sticky lg:top-20 max-h-[calc(100vh-110px)] overflow-y-auto">
          <div>
            <div className="text-xs font-semibold text-slate-900">可扩展模块组装（8 大分析领域）</div>
            <p className="text-[11px] text-slate-500 mt-1">
              {canEditOps
                ? '勾选包含的小模块并标记结论已确认；缺少历史数据的小模块自动禁用。'
                : '当前为只读/售前中阶模式，模块范围已按报告深度自动裁剪。'}
            </p>
          </div>

          <div className="space-y-3">
            {ANALYSIS_DOMAINS.map((domain) => {
              const applicableSubs = domain.subModules.filter((s) =>
                s.applicableTiers.includes(report.tier),
              );
              if (applicableSubs.length === 0) return null;
              const isConfirmed = draft.confirmedDomainIds.includes(domain.id);

              return (
                <div key={domain.id} className="border-t border-slate-100 pt-3 first:border-t-0 first:pt-0">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <a
                      href={`#domain-${domain.id}`}
                      className="text-xs font-semibold text-slate-900 hover:text-blue-600"
                    >
                      {domain.index}. {domain.name}
                    </a>
                    {canEditOps && (
                      <button
                        type="button"
                        onClick={() => toggleDomainConfirmed(domain.id)}
                        className={`text-[11px] font-medium cursor-pointer ${
                          isConfirmed ? 'text-emerald-700' : 'text-slate-400 hover:text-slate-700'
                        }`}
                      >
                        {isConfirmed ? '已确认' : '标记确认'}
                      </button>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    {applicableSubs.map((sub) => {
                      const disabledByHistory = sub.requiresHistory && !batch.hasHistoricalComparable;
                      const checked = draft.enabledModuleIds.includes(sub.id) && !disabledByHistory;
                      return (
                        <label
                          key={sub.id}
                          className={`flex items-start gap-2 text-xs ${
                            disabledByHistory || !canEditOps
                              ? 'opacity-55 cursor-not-allowed'
                              : 'cursor-pointer text-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={disabledByHistory || !canEditOps}
                            onChange={() => toggleSubModule(sub.id)}
                            className="mt-0.5 accent-blue-600"
                          />
                          <div className="min-w-0">
                            <div className="leading-snug">{sub.name}</div>
                            {disabledByHistory && (
                              <div className="text-[10px] text-amber-700">无历史可比周期，自动禁用</div>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Right Full Report Canvas */}
        <div className="min-w-0 space-y-6">
          {/* Deep Navy Executive Cover matching Roborock Template */}
          <header
            className="relative overflow-hidden rounded-[20px] bg-[#0B1732] text-white px-7 py-8 shadow-[0_14px_38px_rgba(15,36,80,0.16)]"
            style={{
              backgroundImage:
                'linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px)',
              backgroundSize: '96px 100%, 100% 68px',
            }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-24 -top-28 w-80 h-80 rounded-full border border-[#5B8BFF]/30"
            />
            <div className="relative z-10 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-6 items-center">
              <div className="space-y-3">
                <div className="text-xs font-bold tracking-[0.14em] text-[#8AA7EE]">
                  {tierMeta.label} · 内容版本 {report.currentVersion}
                </div>
                <h2 className="text-2xl sm:text-[34px] font-bold tracking-tight leading-[1.14] text-white">
                  {report.brandName}{' '}
                  <span className="text-[#79A0FF]">GEO 客户交付诊断报告</span>
                </h2>
                <p className="text-sm text-[#C1CDE2] leading-relaxed max-w-2xl">
                  海外 AI 回答可见性、六类买家人设转化、竞品声量、信源引用与舆情事实核验全景交付（只读数据批次 {batch.dataVersion}）。
                </p>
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
                  <span>可信度：{batch.credibilityTier}</span>
                </div>
              </div>

              <div className="rounded-2xl bg-white/[0.06] border border-white/15 p-5 space-y-3">
                <div className="flex items-center justify-between pb-2.5 border-b border-white/12">
                  <div>
                    <div className="text-[11px] font-bold tracking-[0.14em] text-[#8AA7EE]">
                      本批次数据快照
                    </div>
                    <div className="text-xs font-semibold text-white mt-0.5">
                      {batch.sourceType === 'AGENT_REUSE' ? 'GEO Agent 周期数据复用' : '内部 Token 独立新采集'}
                    </div>
                  </div>
                  <span className="text-xs font-mono text-emerald-300 font-semibold">
                    {batch.dataVersion}
                  </span>
                </div>
                <div className="divide-y divide-white/10 text-sm">
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-[#C1CDE2]">监测问题 / 采样规模</span>
                    <strong className="font-mono text-[15px] text-white tabular-nums">
                      {batch.questionCount} 题 · {batch.totalPlannedCalls} 次
                    </strong>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-[#C1CDE2]">品牌提及率</span>
                    <strong className="font-mono text-[15px] text-white tabular-nums">
                      {batch.overviewMetrics.mentionRate.toFixed(1)}%
                    </strong>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-[#C1CDE2]">AI 推荐率</span>
                    <strong className="font-mono text-[15px] text-emerald-300 tabular-nums">
                      {batch.overviewMetrics.recommendRate.toFixed(1)}%
                    </strong>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-[#C1CDE2]">品牌声量占比 (SOV)</span>
                    <strong className="font-mono text-[15px] text-[#79A0FF] tabular-nums">
                      {batch.overviewMetrics.sov.toFixed(1)}%
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          </header>

          <ReportModulesRenderer
            report={report}
            batch={batch}
            snapshot={draft}
            editable={canEditOps}
            onUpdateDomainConclusion={(domainId, text) =>
              updateWorkingDraft(report.id, (prev) => ({
                ...prev,
                domainConclusions: { ...prev.domainConclusions, [domainId]: text },
              }))
            }
            onUpdateServiceDelivery={(field, text) =>
              updateWorkingDraft(report.id, (prev) => ({
                ...prev,
                serviceDelivery: { ...prev.serviceDelivery, [field]: text },
              }))
            }
            onUpdateOptimizationFocusItems={(items) =>
              updateWorkingDraft(report.id, (prev) => ({
                ...prev,
                optimizationFocusItems: items,
              }))
            }
          />
        </div>
      </div>

      {/* Publish Confirmation Modal */}
      {publishOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">
              {report.status === '已发布' ? '发布新内容版本（原链接自动生效）' : '运营确认结论并正式发布'}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              发布后将固化本次勾选模块、结论归因与排期为不可变历史快照（数据版本{' '}
              <span className="font-mono">{batch.dataVersion}</span> 保持只读）。
              {report.status === '已发布' && ' 已发给客户的固定在线链接将自动呈现最新内容版本，历史版本留存在后台可回溯。'}
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">本次版本变更说明</label>
              <input
                type="text"
                value={changeNote}
                onChange={(e) => setChangeNote(e.target.value)}
                placeholder="如：核对完成 W50 排期与本地备件仓说明"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPublishOpen(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handlePublish}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                确认并发布交付
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Version Snapshot History Modal */}
      {historyOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">内容版本与不可变快照留痕</h3>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                关闭
              </button>
            </div>
            {report.versions.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                当前报告尚未正式发布；运营确认并发布后将生成首个不可变快照 v1.0。
              </p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {[...report.versions].reverse().map((v) => (
                  <div key={v.version} className="py-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-slate-900">{v.version}</span>
                      <span className="text-slate-400 tabular-nums">{v.publishedAt}</span>
                    </div>
                    <div className="text-slate-700">{v.changeNote}</div>
                    <div className="text-slate-500 flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>确认人：{v.confirmedBy} · 包含 {v.enabledModuleIds.length} 个小模块</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Share Link & Export Modal */}
      {shareOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">在线交付链接与离线导出</h3>
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                关闭
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-700">固定在线托管链接（客户免注册访问，自动展示最新已发布版）</div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>复制</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">访问提取码（留空则无需密码）</label>
                <input
                  type="text"
                  value={accessCodeDraft}
                  onChange={(e) => setAccessCodeDraft(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">链接有效期</label>
                <input
                  type="date"
                  value={expiresDraft}
                  onChange={(e) => setExpiresDraft(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportHtml}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>下载离线 HTML</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>打印 / 存 PDF</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  updateShareSettings(report.id, accessCodeDraft, expiresDraft);
                  setShareOpen(false);
                }}
                className="px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                保存链接设置
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
