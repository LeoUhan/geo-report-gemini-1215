import React, { useMemo, useState } from 'react';
import { Coins, Database, Search, Send, ShieldAlert, UserCheck, Zap } from 'lucide-react';
import { useGeoReportStore } from '../../store/useGeoReportStore';

interface OperatorSummaryRow {
  operatorKey: string;
  operatorName: string;
  channel: '代运营' | '销售' | '客户自助插件';
  batchCount: number;
  maxSamplingRuns: number;
  totalSamplingRuns: number;
  totalPlannedCalls: number;
  cacheHitCalls: number;
  freshExecutedCalls: number;
  totalTokens: number;
  totalCostCny: number;
}

export const CostLedgerView: React.FC = () => {
  const { batches, outboundLeads, cacheEntries, effectivePerms } = useGeoReportStore();
  const [channelFilter, setChannelFilter] = useState<'ALL' | '代运营' | '销售' | '客户自助插件'>('ALL');
  const [search, setSearch] = useState('');

  const freshBatches = useMemo(
    () => batches.filter((b) => b.sourceType === 'REPORT_FRESH_RUN'),
    [batches],
  );

  const agentReuseCount = useMemo(
    () => batches.filter((b) => b.sourceType === 'AGENT_REUSE').length,
    [batches],
  );

  const totals = useMemo(() => {
    return freshBatches.reduce(
      (acc, b) => {
        acc.plannedCalls += b.totalPlannedCalls;
        acc.cacheHits += b.cacheHitCalls;
        acc.freshCalls += b.freshExecutedCalls;
        acc.tokens += b.tokenConsumed;
        acc.cost += b.internalCostCny;
        acc.totalRuns += b.samplingRuns;
        return acc;
      },
      { plannedCalls: 0, cacheHits: 0, freshCalls: 0, tokens: 0, cost: 0, totalRuns: 0 },
    );
  }, [freshBatches]);

  const savedCostCny = useMemo(() => {
    const savedTokens = totals.cacheHits * 1900;
    return Number(((savedTokens / 1000) * 0.15).toFixed(2));
  }, [totals.cacheHits]);

  const operatorSummary = useMemo<OperatorSummaryRow[]>(() => {
    const map = new Map<string, OperatorSummaryRow>();
    freshBatches.forEach((b) => {
      const key = `${b.initiatedByName}|${b.initiatorChannel}`;
      const existing = map.get(key);
      if (existing) {
        existing.batchCount += 1;
        existing.maxSamplingRuns = Math.max(existing.maxSamplingRuns, b.samplingRuns);
        existing.totalSamplingRuns += b.samplingRuns;
        existing.totalPlannedCalls += b.totalPlannedCalls;
        existing.cacheHitCalls += b.cacheHitCalls;
        existing.freshExecutedCalls += b.freshExecutedCalls;
        existing.totalTokens += b.tokenConsumed;
        existing.totalCostCny = Number((existing.totalCostCny + b.internalCostCny).toFixed(2));
      } else {
        map.set(key, {
          operatorKey: key,
          operatorName: b.initiatedByName,
          channel: b.initiatorChannel,
          batchCount: 1,
          maxSamplingRuns: b.samplingRuns,
          totalSamplingRuns: b.samplingRuns,
          totalPlannedCalls: b.totalPlannedCalls,
          cacheHitCalls: b.cacheHitCalls,
          freshExecutedCalls: b.freshExecutedCalls,
          totalTokens: b.tokenConsumed,
          totalCostCny: b.internalCostCny,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => b.totalCostCny - a.totalCostCny);
  }, [freshBatches]);

  const filteredBatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return batches.filter((b) => {
      if (channelFilter !== 'ALL' && b.initiatorChannel !== channelFilter) return false;
      if (!q) return true;
      return (
        b.brandName.toLowerCase().includes(q) ||
        b.id.toLowerCase().includes(q) ||
        b.dataVersion.toLowerCase().includes(q) ||
        b.initiatedByName.toLowerCase().includes(q)
      );
    });
  }, [batches, channelFilter, search]);

  if (!effectivePerms.permissions.viewCostLedger) {
    return (
      <div className="bg-white border border-slate-200 rounded-md p-8 text-center">
        <ShieldAlert className="w-6 h-6 text-amber-600 mx-auto mb-2" />
        <h3 className="text-sm font-semibold text-slate-900">无权查看内部 Token 与成本台账</h3>
        <p className="text-xs text-slate-500 mt-1">
          当前角色未开启「查看成本台账」权限，请联系管理员在角色权限中配置。
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>内部新采集批次 / 累计采样轮次</span>
            <Database className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-slate-900">{freshBatches.length}</span>
            <span className="text-xs text-slate-500">批次 · 共 {totals.totalRuns} 次采样</span>
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500">
            另复用 GEO Agent 周期批次 {agentReuseCount} 次（0 内部 Token）
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>累计内部 Token 消耗</span>
            <Zap className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-slate-900">
              {totals.tokens.toLocaleString()}
            </span>
            <span className="text-xs text-slate-500">Tokens</span>
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500">
            全部计入我方内部成本，不扣减客户 GEO Agent 额度
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>累计内部核算成本</span>
            <Coins className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-slate-900">
              ¥{totals.cost.toFixed(2)}
            </span>
            <span className="text-xs text-slate-500">CNY</span>
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500">
            实际执行 {totals.freshCalls} 次海外 AI 调用（计划 {totals.plannedCalls} 次）
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>7 天缓存命中节省</span>
            <UserCheck className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-emerald-700">{totals.cacheHits}</span>
            <span className="text-xs text-slate-500">次调用 · 省 ¥{savedCostCny.toFixed(2)}</span>
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500">
            当前匿名底层缓存池活跃条目 {cacheEntries.length} 条（7 天 TTL）
          </div>
        </div>
      </div>

      {/* Per-Operator Usage Breakdown */}
      <div className="bg-white border border-slate-200 rounded-md">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">按发起人 / 渠道用量核算（内部 Token 新采集）</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              精确审计每位代运营、销售及客户自助插件发起的采集批次数、最高单次采样轮数、累计采样次数与内部成本。
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                <th className="py-2.5 px-4">发起人 / 来源</th>
                <th className="py-2.5 px-4">渠道类型</th>
                <th className="py-2.5 px-4 text-right">新采集批次数</th>
                <th className="py-2.5 px-4 text-right">单次最高采样</th>
                <th className="py-2.5 px-4 text-right">累计采样次数</th>
                <th className="py-2.5 px-4 text-right">实际调用 / 缓存命中</th>
                <th className="py-2.5 px-4 text-right">内部 Token 消耗</th>
                <th className="py-2.5 px-4 text-right">内部成本 (CNY)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {operatorSummary.map((row) => (
                <tr key={row.operatorKey} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-medium text-slate-900">{row.operatorName}</td>
                  <td className="py-2.5 px-4 text-slate-600">{row.channel}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800">
                    {row.batchCount}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800">
                    {row.maxSamplingRuns} 次
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-blue-700">
                    {row.totalSamplingRuns} 次
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                    {row.freshExecutedCalls} /{' '}
                    <span className="text-emerald-700">{row.cacheHitCalls} 命中</span>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800">
                    {row.totalTokens.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                    ¥{row.totalCostCny.toFixed(2)}
                  </td>
                </tr>
              ))}
              {operatorSummary.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs text-slate-500">
                    暂无内部 Token 新采集记录。
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Batch Detail Table */}
      <div className="bg-white border border-slate-200 rounded-md">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">全量数据批次与成本明细</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              包含 GEO Agent 复用批次（0 内部 Token）与独立版本新采集批次（默认不并入 Agent 日常监测）。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜批次号、品牌、发起人..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-blue-600"
              />
            </div>
            <div className="inline-flex items-center border border-slate-200 rounded-md p-0.5 bg-slate-50">
              {(['ALL', '代运营', '销售', '客户自助插件'] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChannelFilter(ch)}
                  className={`px-2 py-1 text-xs rounded transition-colors cursor-pointer ${
                    channelFilter === ch
                      ? 'bg-white text-slate-900 font-medium shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {ch === 'ALL' ? '全部' : ch}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                <th className="py-2.5 px-4">批次号 / 数据版本</th>
                <th className="py-2.5 px-4">品牌与市场</th>
                <th className="py-2.5 px-4">来源与入库策略</th>
                <th className="py-2.5 px-4">发起人 / 渠道</th>
                <th className="py-2.5 px-4 text-right">问题 × 平台 × 采样</th>
                <th className="py-2.5 px-4 text-right">实际 / 缓存</th>
                <th className="py-2.5 px-4 text-right">Token / 成本</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {filteredBatches.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 align-top font-mono tabular-nums">
                    <div className="font-medium text-slate-900">{b.id}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {b.dataVersion} · {b.createdAt}
                    </div>
                  </td>
                  <td className="py-2.5 px-4 align-top">
                    <div className="font-medium text-slate-900">{b.brandName}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {b.market} / {b.language} · {b.credibilityTier}
                    </div>
                  </td>
                  <td className="py-2.5 px-4 align-top">
                    <div
                      className={`font-medium ${
                        b.sourceType === 'AGENT_REUSE' ? 'text-blue-700' : 'text-slate-800'
                      }`}
                    >
                      {b.sourceType === 'AGENT_REUSE' ? '复用 GEO Agent 周期数据' : '内部 Token 新采集'}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {b.sourceType === 'AGENT_REUSE'
                        ? b.agentCycleLabel ?? '已有监测周期'
                        : b.mergeToAgent
                        ? '已审批合并入 Agent'
                        : '独立版本 · 默认不并入 Agent'}
                    </div>
                  </td>
                  <td className="py-2.5 px-4 align-top">
                    <div className="text-slate-800">{b.initiatedByName}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{b.initiatorChannel}</div>
                  </td>
                  <td className="py-2.5 px-4 align-top text-right font-mono tabular-nums text-slate-700">
                    <div>
                      {b.questionCount}题 × {b.platforms.length}平台 × {b.samplingRuns}次
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      计划 {b.totalPlannedCalls} 次调用
                    </div>
                  </td>
                  <td className="py-2.5 px-4 align-top text-right font-mono tabular-nums">
                    <div className="text-slate-800">{b.freshExecutedCalls} 现跑</div>
                    <div className="text-[11px] text-emerald-700 mt-0.5">
                      {b.cacheHitCalls} 缓存命中
                    </div>
                  </td>
                  <td className="py-2.5 px-4 align-top text-right font-mono tabular-nums">
                    <div className="font-medium text-slate-900">
                      {b.tokenConsumed.toLocaleString()}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {b.sourceType === 'AGENT_REUSE' ? '¥0.00（复用）' : `¥${b.internalCostCny.toFixed(2)}`}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Outbound CRM Webhook Audit Log (Strictly read-only audit, NO CRM management) */}
      <div className="bg-white border border-slate-200 rounded-md">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Send className="w-3.5 h-3.5 text-slate-500" />
            <h3 className="text-sm font-semibold text-slate-900">客户自助线索外推审计日志</h3>
          </div>
          <span className="text-[11px] text-slate-500">
            本系统不承担 CRM 线索管理，客户留资通过 Webhook 实时推送至外部 CRM（销售侧不可见）
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                <th className="py-2 px-4">推送单号</th>
                <th className="py-2 px-4">诊断品牌</th>
                <th className="py-2 px-4">脱敏留资联系方式</th>
                <th className="py-2 px-4">目标市场</th>
                <th className="py-2 px-4">关联基础报告</th>
                <th className="py-2 px-4">目标系统与状态</th>
                <th className="py-2 px-4 text-right">推送时间</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {outboundLeads.map((item) => (
                <tr key={item.id}>
                  <td className="py-2.5 px-4 font-mono text-slate-700">{item.id}</td>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{item.brandName}</td>
                  <td className="py-2.5 px-4 font-mono text-slate-600">{item.contact}</td>
                  <td className="py-2.5 px-4 text-slate-600">{item.market}</td>
                  <td className="py-2.5 px-4 font-mono text-slate-600">{item.reportId}</td>
                  <td className="py-2.5 px-4 text-emerald-700">
                    {item.status} · <span className="text-slate-500">{item.targetSystem}</span>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">
                    {item.pushedAt}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
