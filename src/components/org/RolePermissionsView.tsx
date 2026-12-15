import React, { useEffect, useState } from 'react';
import { Check, Plus, Shield, ShieldAlert, Sliders } from 'lucide-react';
import { useGeoReportStore } from '../../store/useGeoReportStore';
import type { ReportTier, RoleDefinition, RolePermissionKey } from '../../types/geo';

const PERMISSION_META: {
  key: RolePermissionKey;
  label: string;
  desc: string;
}[] = [
  {
    key: 'useAgentData',
    label: '复用 GEO Agent 已有数据',
    desc: '允许直接选用已授权品牌在 GEO Agent 中完成的周期数据制作报告（0 内部 Token 消耗）',
  },
  {
    key: 'runInternalCollection',
    label: '发起内部 Token 新采集',
    desc: '允许消耗公司内部 Token 发起单次或专项监测批次，不扣减客户 Agent 额度',
  },
  {
    key: 'adjustSamplingRuns',
    label: '调整采集采样次数（最高 30 次）',
    desc: '开启后可在角色上限内自定义 1～30 次采样；关闭时严格锁定为单次采集（1 次）',
  },
  {
    key: 'createReport',
    label: '制作与编辑报告',
    desc: '允许在授权范围内创建报告、勾选分析小模块与保存草稿',
  },
  {
    key: 'confirmConclusion',
    label: '结论确认与口径审核',
    desc: '允许对代运营深度报告的分析结论、归因、本期工作与后续安排进行正式确认',
  },
  {
    key: 'publishReport',
    label: '发布在线交付链接',
    desc: '允许固化报告版本（v1.0 → v1.1）并更新客户只读在线交付链接',
  },
  {
    key: 'viewCostLedger',
    label: '查看内部 Token 与成本台账',
    desc: '允许审计每位运营与销售的采样次数、缓存命中与内部核算成本',
  },
  {
    key: 'manageOrgAndRoles',
    label: '管理组织人员与角色权限',
    desc: '允许维护内部员工账号、品牌数据授权与可复用角色矩阵',
  },
];

const TIER_OPTIONS: { id: ReportTier; label: string; desc: string }[] = [
  { id: 'OPS_DEEP', label: '代运营深度交付报告', desc: '全模块可选、含结论确认与服务工作交付' },
  { id: 'SALES_MID', label: '销售售前中阶报告', desc: '单次快照、适度建议、不含 Agent 内部数据' },
  { id: 'CLIENT_BASIC', label: '客户基础诊断报告', desc: '轻量 5 题快速诊断视角' },
];

export const RolePermissionsView: React.FC = () => {
  const { roles, staff, effectivePerms, upsertRole } = useGeoReportStore();
  const [selectedRoleId, setSelectedRoleId] = useState<string>(roles[0]?.id ?? '');
  const [draft, setDraft] = useState<RoleDefinition | null>(roles[0] ? { ...roles[0] } : null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);

  useEffect(() => {
    if (isCreatingNew) return;
    const found = roles.find((r) => r.id === selectedRoleId) ?? roles[0];
    if (found) {
      setSelectedRoleId(found.id);
      setDraft({
        ...found,
        permissions: { ...found.permissions },
        allowedReportTiers: [...found.allowedReportTiers],
      });
    }
  }, [roles, selectedRoleId, isCreatingNew]);

  if (!effectivePerms.permissions.manageOrgAndRoles) {
    return (
      <div className="bg-white border border-slate-200 rounded-md p-8 text-center">
        <ShieldAlert className="w-6 h-6 text-amber-600 mx-auto mb-2" />
        <h3 className="text-sm font-semibold text-slate-900">无权访问角色权限模块</h3>
        <p className="text-xs text-slate-500 mt-1">
          当前账号未拥有「组织与权限管理」功能权限。
        </p>
      </div>
    );
  }

  const handleSelectRole = (role: RoleDefinition) => {
    setIsCreatingNew(false);
    setSelectedRoleId(role.id);
    setDraft({
      ...role,
      permissions: { ...role.permissions },
      allowedReportTiers: [...role.allowedReportTiers],
    });
  };

  const handleNewRole = () => {
    setIsCreatingNew(true);
    setDraft({
      id: `role-custom-${Date.now().toString(36)}`,
      name: '',
      description: '',
      isSystem: false,
      permissions: {
        useAgentData: false,
        runInternalCollection: true,
        adjustSamplingRuns: false,
        createReport: true,
        confirmConclusion: false,
        publishReport: false,
        viewCostLedger: false,
        manageOrgAndRoles: false,
      },
      maxSamplingRuns: 1,
      allowedReportTiers: ['SALES_MID'],
    });
  };

  const togglePerm = (key: RolePermissionKey) => {
    if (!draft) return;
    const nextVal = !draft.permissions[key];
    setDraft({
      ...draft,
      permissions: {
        ...draft.permissions,
        [key]: nextVal,
      },
      maxSamplingRuns:
        key === 'adjustSamplingRuns'
          ? nextVal
            ? Math.max(5, draft.maxSamplingRuns)
            : 1
          : draft.maxSamplingRuns,
    });
  };

  const toggleTier = (tier: ReportTier) => {
    if (!draft) return;
    const exists = draft.allowedReportTiers.includes(tier);
    setDraft({
      ...draft,
      allowedReportTiers: exists
        ? draft.allowedReportTiers.filter((t) => t !== tier)
        : [...draft.allowedReportTiers, tier],
    });
  };

  const handleSaveRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || !draft.name.trim()) return;
    const normalized: RoleDefinition = {
      ...draft,
      name: draft.name.trim(),
      description: draft.description.trim() || '自定义功能角色',
      maxSamplingRuns: draft.permissions.adjustSamplingRuns
        ? Math.min(30, Math.max(1, draft.maxSamplingRuns))
        : 1,
      allowedReportTiers: draft.allowedReportTiers.length ? draft.allowedReportTiers : ['SALES_MID'],
    };
    upsertRole(normalized);
    setIsCreatingNew(false);
    setSelectedRoleId(normalized.id);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-md p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-blue-700" />
            <h2 className="text-base font-semibold text-slate-900">角色权限矩阵</h2>
            <span className="text-xs text-slate-400 font-mono tabular-nums">共 {roles.length} 个可复用角色</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            与「人员管理」完全独立。此处定义可复用角色的功能边界与<strong className="font-medium text-slate-800">内部采集最大采样次数（1～30 次）</strong>；销售角色默认锁定 1 次采样且不可查看成本与 Agent 数据，代运营角色可按职级开放 10 次或 30 次采样权限。
          </p>
        </div>
        <button
          type="button"
          onClick={handleNewRole}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          新建可复用角色
        </button>
      </div>

      {/* Master-Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Role List */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-md divide-y divide-slate-200">
          {roles.map((role) => {
            const memberCount = staff.filter((s) => s.roleIds.includes(role.id)).length;
            const enabledCount = Object.values(role.permissions).filter(Boolean).length;
            const active = !isCreatingNew && role.id === selectedRoleId;
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => handleSelectRole(role)}
                className={`w-full text-left p-4 transition-colors cursor-pointer ${
                  active ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-sm font-semibold ${active ? 'text-blue-800' : 'text-slate-900'}`}>
                    {role.name}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                    {memberCount} 人
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{role.description}</p>
                <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-600 font-mono tabular-nums">
                  <span>{enabledCount}/8 项权限</span>
                  <span className="text-slate-300">·</span>
                  <span>
                    采样上限 {role.permissions.adjustSamplingRuns ? role.maxSamplingRuns : 1} 次
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right Permission Matrix Editor */}
        {draft && (
          <form
            onSubmit={handleSaveRole}
            className="lg:col-span-8 bg-white border border-slate-200 rounded-md p-5 space-y-5 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {isCreatingNew ? '新建可复用角色' : `编辑角色：${draft.name}`}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  保存后立即对关联员工生效（不影响已独立配置的客户数据授权范围）
                </p>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                保存角色矩阵
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">角色名称 *</label>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder="例如：KA 资深运营经理"
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">职责说明</label>
                <input
                  type="text"
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  placeholder="简述该角色的业务边界"
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            {/* Sampling Cap Config */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                  <Sliders className="w-3.5 h-3.5 text-blue-700" />
                  单批次内部新采集最大采样次数限制
                </div>
                <span className="font-mono tabular-nums text-sm font-semibold text-blue-700">
                  {draft.permissions.adjustSamplingRuns ? `${draft.maxSamplingRuns} 次` : '锁定 1 次'}
                </span>
              </div>
              {draft.permissions.adjustSamplingRuns ? (
                <div className="space-y-1.5">
                  <input
                    type="range"
                    min={1}
                    max={30}
                    value={draft.maxSamplingRuns}
                    onChange={(e) =>
                      setDraft({ ...draft, maxSamplingRuns: Number(e.target.value) })
                    }
                    className="w-full accent-blue-700 cursor-pointer"
                  />
                  <div className="flex justify-between text-[11px] text-slate-500 font-mono">
                    <span>1 次（快照）</span>
                    <span>10 次（趋势级）</span>
                    <span>20 次（决策级）</span>
                    <span>30 次（系统上限）</span>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">
                  未勾选下方「调整采集采样次数」权限时，该角色仅可发起单次采集（1 次），适用于销售或初级运营岗位。
                </p>
              )}
            </div>

            {/* 8 Functional Permissions */}
            <div>
              <div className="font-semibold text-slate-900 mb-2">功能权限开关（8 项核心能力）</div>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                {PERMISSION_META.map((item) => {
                  const enabled = draft.permissions[item.key];
                  return (
                    <label
                      key={item.key}
                      className="flex items-start justify-between gap-4 p-3 hover:bg-slate-50/70 cursor-pointer"
                    >
                      <div>
                        <div className="font-medium text-slate-800">{item.label}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{item.desc}</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={() => togglePerm(item.key)}
                        className="mt-1 rounded border-slate-300 text-blue-700"
                      />
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Allowed Report Tiers */}
            <div>
              <div className="font-semibold text-slate-900 mb-2">允许制作的报告层级</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {TIER_OPTIONS.map((t) => {
                  const checked = draft.allowedReportTiers.includes(t.id);
                  return (
                    <label
                      key={t.id}
                      className={`flex items-start gap-2 p-2.5 border rounded-md cursor-pointer ${
                        checked ? 'border-blue-600 bg-blue-50/40' : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleTier(t.id)}
                        className="mt-0.5 rounded border-slate-300 text-blue-700"
                      />
                      <div>
                        <div className="font-medium text-slate-900">{t.label}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{t.desc}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Assigned Staff Readout */}
            {!isCreatingNew && (
              <div className="pt-3 border-t border-slate-200 text-[11px] text-slate-500">
                当前拥有此角色的员工：
                <span className="text-slate-800 font-medium ml-1">
                  {staff
                    .filter((s) => s.roleIds.includes(draft.id))
                    .map((s) => s.name)
                    .join('、') || '暂无员工分配'}
                </span>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
