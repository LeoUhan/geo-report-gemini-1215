import React, { useMemo, useState } from 'react';
import { ExternalLink, FileEdit, Plus, Search, ShieldAlert } from 'lucide-react';
import { useGeoReportStore } from '../../store/useGeoReportStore';
import { REPORT_TIER_META } from '../../data/moduleRegistry';
import type { DataSourceType, ReportStatus, ReportTier } from '../../types/geo';

interface ReportListViewProps {
  onOpenCreateWizard: () => void;
}

export const ReportListView: React.FC<ReportListViewProps> = ({ onOpenCreateWizard }) => {
  const {
    visibleReports,
    reports,
    activeStaff,
    effectivePerms,
    getBatchById,
    openReportStudio,
    openClientDelivery,
  } = useGeoReportStore();

  const [query, setQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<'ALL' | ReportTier>('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | DataSourceType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ReportStatus>('ALL');

  const filteredReports = useMemo(() => {
    const q = query.trim().toLowerCase();
    return visibleReports.filter((r) => {
      if (tierFilter !== 'ALL' && r.tier !== tierFilter) return false;
      if (sourceFilter !== 'ALL' && r.sourceType !== sourceFilter) return false;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (q) {
        const hay = `${r.title} ${r.brandName} ${r.id} ${r.dataVersion} ${r.ownerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [visibleReports, query, tierFilter, sourceFilter, statusFilter]);

  const hiddenCount = reports.length - visibleReports.length;
  const publishedCount = visibleReports.filter((r) => r.status === '已发布').length;
  const pendingConfirmCount = visibleReports.filter((r) => r.status === '待确认结论').length;

  return (
    <div className="space-y-6">
      {/* Intro & Data Scope Isolation Statement */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            {effectivePerms.isSalesOnly ? '我的售前诊断报告' : '客户交付报告库'}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            {effectivePerms.isSalesOnly
              ? '售前工作台仅提供单次（1 次）采集与中阶售前报告分享，不提供 CRM 线索池；严格隔离他人与代运营报告。'
              : '复用 GEO Agent 数据或通过内部 Token 发起新采集，固定单一数据源、经运营确认结论后以在线链接与离线文件交付。'}
          </p>
        </div>

        <div className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
          <span>可见报告 {visibleReports.length} 份</span>
          <span className="mx-2" aria-hidden="true">·</span>
          <span>已发布 {publishedCount}</span>
          {!effectivePerms.isSalesOnly && (
            <>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>待确认结论 {pendingConfirmCount}</span>
            </>
          )}
        </div>
      </div>

      {/* Transparent Option-A Isolation Indicator */}
      {hiddenCount > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex items-start gap-3 text-xs text-slate-600">
          <ShieldAlert className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <span className="font-medium text-slate-900">数据范围隔离已生效（方案 A）：</span>
            当前账号「{activeStaff.name}」仅可查看本人创建或已显式授权品牌范围内的报告（当前已隔离隐藏其余 {hiddenCount} 份非授权报告；公共品牌基础档案仍可在「公共品牌档案」中复用）。
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索报告名称、品牌、编号或数据版本..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-500 transition-colors"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!effectivePerms.isSalesOnly && (
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'ALL', label: '全部层级' },
                    { id: 'OPS_DEEP', label: '代运营深度' },
                    { id: 'SALES_MID', label: '销售中阶' },
                    { id: 'CLIENT_BASIC', label: '客户基础' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTierFilter(item.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      tierFilter === item.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}

            {!effectivePerms.isSalesOnly && (
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value as 'ALL' | DataSourceType)}
                aria-label="筛选数据源"
                className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
              >
                <option value="ALL">全部数据源</option>
                <option value="AGENT_REUSE">复用 GEO Agent</option>
                <option value="REPORT_FRESH_RUN">内部 Token 新采集</option>
              </select>
            )}

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ReportStatus)}
              aria-label="筛选交付状态"
              className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="ALL">全部交付状态</option>
              <option value="待确认结论">待确认结论</option>
              <option value="已发布">已发布</option>
              <option value="草稿">草稿</option>
            </select>
          </div>
        </div>

        {/* High-Density Data Table */}
        {filteredReports.length === 0 ? (
          <div className="py-16 text-center border-t border-slate-100">
            <p className="text-sm font-medium text-slate-700">当前筛选条件下暂无可见报告</p>
            <p className="text-xs text-slate-500 mt-1">
              {effectivePerms.isSalesOnly
                ? '你可以点击下方按钮，输入潜在客户品牌快速发起单次（1 次）售前诊断。'
                : '你可以新建一份报告，选择复用 GEO Agent 周期数据或发起内部 Token 新采集。'}
            </p>
            {effectivePerms.permissions.createReport && (
              <button
                type="button"
                onClick={onOpenCreateWizard}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{effectivePerms.isSalesOnly ? '发起首份售前诊断' : '新建交付报告'}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto border-t border-slate-100">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 pr-4">报告与品牌</th>
                  <th className="py-3 px-3 whitespace-nowrap">深度定位</th>
                  <th className="py-3 px-3 whitespace-nowrap">单一数据源与采样</th>
                  <th className="py-3 px-3 whitespace-nowrap">版本与批次</th>
                  <th className="py-3 px-3 whitespace-nowrap">负责人</th>
                  <th className="py-3 px-3 whitespace-nowrap">交付状态</th>
                  <th className="py-3 pl-3 text-right whitespace-nowrap">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredReports.map((report) => {
                  const batch = getBatchById(report.dataBatchId);
                  const tierInfo = REPORT_TIER_META[report.tier];
                  return (
                    <tr key={report.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 pr-4 min-w-[260px]">
                        <button
                          type="button"
                          onClick={() => openReportStudio(report.id)}
                          className="text-left font-medium text-slate-900 hover:text-blue-600 transition-colors cursor-pointer block"
                        >
                          {report.title}
                        </button>
                        <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          <span>{report.brandName}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{batch ? `${batch.market} / ${batch.language}` : '—'}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>更新于 {report.updatedAt}</span>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap text-xs text-slate-700">
                        {tierInfo.label}
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="text-xs text-slate-800">
                          {report.sourceType === 'AGENT_REUSE' ? '复用 GEO Agent' : '内部 Token 新采集'}
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                          {batch
                            ? `${batch.samplingRuns} 次采样 · ${batch.credibilityTier} · ${batch.platforms.length} 平台`
                            : '—'}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="font-mono text-xs text-slate-900 tabular-nums">
                          {report.currentVersion}
                          {report.versions.length > 1 && (
                            <span className="text-slate-400 ml-1">（共 {report.versions.length} 版）</span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          {report.dataVersion}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap text-xs text-slate-700">
                        <div>{report.ownerName}</div>
                        <div className="text-slate-400 mt-0.5">{report.ownerRoleType}</div>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap text-xs font-medium">
                        {report.status === '已发布' ? (
                          <span className="text-emerald-700">已发布 · 在线生效</span>
                        ) : report.status === '待确认结论' ? (
                          <span className="text-amber-700">待运营确认结论</span>
                        ) : (
                          <span className="text-slate-600">草稿</span>
                        )}
                      </td>

                      <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3 text-xs font-medium">
                          <button
                            type="button"
                            onClick={() => openReportStudio(report.id)}
                            className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 cursor-pointer whitespace-nowrap"
                          >
                            <FileEdit className="w-3.5 h-3.5" />
                            <span>{report.status === '待确认结论' ? '确认与编辑' : '进入工作台'}</span>
                          </button>
                          {report.status === '已发布' && (
                            <button
                              type="button"
                              onClick={() => openClientDelivery(report.id)}
                              className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>客户交付页</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
