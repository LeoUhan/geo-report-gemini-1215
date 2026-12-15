import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  UserCheck,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { useGeoReportStore } from '../../store/useGeoReportStore';
import type { StaffMember } from '../../types/geo';

export const StaffManagementView: React.FC = () => {
  const {
    staff,
    roles,
    brands,
    activeStaff,
    effectivePerms,
    upsertStaff,
    toggleStaffStatus,
  } = useGeoReportStore();

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [title, setTitle] = useState('');
  const [team, setTeam] = useState('');
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [authorizedBrandIds, setAuthorizedBrandIds] = useState<string[]>([]);
  const [hasQuota, setHasQuota] = useState(false);
  const [monthlyQuota, setMonthlyQuota] = useState(15);
  const [formError, setFormError] = useState<string | null>(null);

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return staff;
    return staff.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.team.toLowerCase().includes(q) ||
        s.title.toLowerCase().includes(q),
    );
  }, [staff, search]);

  if (!effectivePerms.permissions.manageOrgAndRoles) {
    return (
      <div className="bg-white border border-slate-200 rounded-md p-8 text-center">
        <ShieldAlert className="w-6 h-6 text-amber-600 mx-auto mb-2" />
        <h3 className="text-sm font-semibold text-slate-900">无权访问人员管理模块</h3>
        <p className="text-xs text-slate-500 mt-1">
          当前账号未拥有「组织与权限管理」功能权限。
        </p>
      </div>
    );
  }

  const openCreateModal = () => {
    setEditingId(null);
    setName('');
    setEmail('');
    setTitle('');
    setTeam('KA 代运营一组');
    setRoleIds(['role-ops-standard']);
    setAuthorizedBrandIds([]);
    setHasQuota(false);
    setMonthlyQuota(15);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (member: StaffMember) => {
    setEditingId(member.id);
    setName(member.name);
    setEmail(member.email);
    setTitle(member.title);
    setTeam(member.team);
    setRoleIds([...member.roleIds]);
    setAuthorizedBrandIds([...member.authorizedBrandIds]);
    setHasQuota(member.monthlyCollectionQuota !== null);
    setMonthlyQuota(member.monthlyCollectionQuota ?? 15);
    setFormError(null);
    setModalOpen(true);
  };

  const toggleRoleId = (id: string) => {
    setRoleIds((prev) => (prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id]));
  };

  const toggleBrandId = (id: string) => {
    setAuthorizedBrandIds((prev) =>
      prev.includes(id) ? prev.filter((b) => b !== id) : [...prev, id],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim() || !email.trim()) {
      setFormError('请填写员工姓名与企业邮箱。');
      return;
    }
    if (roleIds.length === 0) {
      setFormError('请至少为员工分配一个功能角色。');
      return;
    }

    const existing = editingId ? staff.find((s) => s.id === editingId) : undefined;
    const member: StaffMember = {
      id: editingId ?? `staff-${Date.now().toString(36)}`,
      name: name.trim(),
      email: email.trim(),
      title: title.trim() || 'GEO 成员',
      team: team.trim() || 'GEO 服务部',
      status: existing?.status ?? '启用',
      roleIds,
      authorizedBrandIds,
      monthlyCollectionQuota: hasQuota ? Math.max(1, monthlyQuota) : null,
      monthlyCollectionUsed: existing?.monthlyCollectionUsed ?? 0,
      lastLoginAt: existing?.lastLoginAt ?? '待首次 SSO 激活',
    };

    upsertStaff(member);
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Header & Governance Notice */}
      <div className="bg-white border border-slate-200 rounded-md p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-700" />
            <h2 className="text-base font-semibold text-slate-900">人员管理</h2>
            <span className="text-xs text-slate-400 font-mono tabular-nums">共 {staff.length} 名内部员工</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            <Lock className="w-3 h-3 inline mr-1 text-slate-400 -mt-0.5" />
            内部系统<strong className="font-medium text-slate-800">不开放公开注册</strong>，仅由管理员在此创建账号或通过企业 SSO（飞书 / 钉钉 / 企业微信）开通。角色决定员工能做什么操作，<strong className="font-medium text-slate-800">客户与品牌授权决定其能查看谁的报告</strong>；修改授权后切换底部账号即可实时验证隔离效果。
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          创建内部账号 / SSO 开通
        </button>
      </div>

      {/* Staff Table */}
      <div className="bg-white border border-slate-200 rounded-md">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索姓名、企业邮箱、岗位或团队..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-blue-600"
            />
          </div>
          <span className="text-[11px] text-slate-500 hidden sm:inline">
            角色与数据范围严格解耦（方案 A）
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                <th className="py-2.5 px-4">员工 / 企业邮箱</th>
                <th className="py-2.5 px-4">团队与岗位</th>
                <th className="py-2.5 px-4">拥有角色（功能权）</th>
                <th className="py-2.5 px-4">显式授权品牌（数据范围权）</th>
                <th className="py-2.5 px-4">月度采集配额</th>
                <th className="py-2.5 px-4">状态 / 最近登录</th>
                <th className="py-2.5 px-4 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {filteredStaff.map((member) => {
                const roleNames = member.roleIds
                  .map((rid) => roles.find((r) => r.id === rid)?.name)
                  .filter(Boolean);
                const brandNames = member.authorizedBrandIds
                  .map((bid) => brands.find((b) => b.id === bid)?.name)
                  .filter(Boolean);
                const isSelf = member.id === activeStaff.id;

                return (
                  <tr key={member.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 align-top">
                      <div className="font-semibold text-slate-900">
                        {member.name}
                        {isSelf && <span className="ml-1.5 text-[11px] font-normal text-blue-700">（当前视角）</span>}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono mt-0.5">{member.email}</div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="text-slate-800">{member.team}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{member.title}</div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="text-slate-800 font-medium">
                        {roleNames.length ? roleNames.join(' · ') : '未分配角色'}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top max-w-xs">
                      {brandNames.length > 0 ? (
                        <div className="text-slate-700 leading-relaxed">{brandNames.join(' · ')}</div>
                      ) : (
                        <div className="text-slate-400">
                          无预授权客户（仅见本人创建的报告）
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top font-mono tabular-nums">
                      {member.monthlyCollectionQuota !== null ? (
                        <div>
                          <span className="font-medium text-slate-900">{member.monthlyCollectionUsed}</span>
                          <span className="text-slate-400"> / {member.monthlyCollectionQuota} 次</span>
                        </div>
                      ) : (
                        <span className="text-slate-500">按成本台账审计</span>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <div
                        className={`font-medium ${
                          member.status === '启用' ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {member.status}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                        {member.lastLoginAt}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(member)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 hover:text-blue-700 hover:bg-blue-50 border border-slate-200 rounded-md cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        配置授权
                      </button>
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => toggleStaffStatus(member.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md cursor-pointer"
                        >
                          {member.status === '启用' ? (
                            <>
                              <UserMinus className="w-3 h-3" />
                              停用
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3 h-3" />
                              启用
                            </>
                          )}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Staff Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-md w-full max-w-2xl max-h-[90vh] flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {editingId ? '编辑员工角色与客户授权' : '新建内部员工账号'}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  创建后自动向企业邮箱下发 SSO 一次性激活链接，无需员工自行注册。
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 text-xs">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-rose-800">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">员工姓名 *</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="例如：张明"
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">企业邮箱（SSO 账号）*</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@geo-agency.com"
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-md font-mono focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">所属团队</label>
                  <input
                    type="text"
                    value={team}
                    onChange={(e) => setTeam(e.target.value)}
                    placeholder="例如：KA 代运营一组"
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">岗位头衔</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="例如：代运营专员"
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              {/* Roles */}
              <div className="pt-2 border-t border-slate-200">
                <label className="block font-medium text-slate-800 mb-2">
                  1. 分配角色（决定功能权限与采样上限）*
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {roles.map((role) => {
                    const checked = roleIds.includes(role.id);
                    return (
                      <label
                        key={role.id}
                        className={`flex items-start gap-2 p-2.5 border rounded-md cursor-pointer transition-colors ${
                          checked
                            ? 'border-blue-600 bg-blue-50/40'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRoleId(role.id)}
                          className="mt-0.5 rounded border-slate-300 text-blue-700"
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900">
                            {role.name}{' '}
                            <span className="font-mono text-[11px] text-slate-500">
                              （最高 {role.permissions.adjustSamplingRuns ? role.maxSamplingRuns : 1} 次）
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                            {role.description}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Explicit Brand Authorization */}
              <div className="pt-2 border-t border-slate-200">
                <label className="block font-medium text-slate-800 mb-1">
                  2. 显式授权客户 / 品牌（决定可处理谁的报告与 Agent 数据）
                </label>
                <p className="text-[11px] text-slate-500 mb-2">
                  不勾选任何品牌时，该成员仅可查看自己创建的报告；系统不会仅凭「代运营」或「管理员」角色名开放全部客户数据。
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {brands.map((b) => {
                    const checked = authorizedBrandIds.includes(b.id);
                    return (
                      <label
                        key={b.id}
                        className={`flex items-center justify-between gap-2 p-2.5 border rounded-md cursor-pointer ${
                          checked
                            ? 'border-blue-600 bg-blue-50/40'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleBrandId(b.id)}
                            className="rounded border-slate-300 text-blue-700"
                          />
                          <span className="font-medium text-slate-800 truncate">{b.name}</span>
                        </div>
                        <span className="text-[11px] text-slate-500 shrink-0">
                          {b.hasAgentAccess ? 'Agent 客户' : '单次/KA'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Monthly Collection Quota */}
              <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasQuota}
                    onChange={(e) => setHasQuota(e.target.checked)}
                    className="rounded border-slate-300 text-blue-700"
                  />
                  <span className="font-medium text-slate-800">启用个人月度内部采集配额上限（建议对销售开启）</span>
                </label>
                {hasQuota && (
                  <div className="flex items-center gap-2">
                    <span className="text-slate-600">每月最多</span>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={monthlyQuota}
                      onChange={(e) => setMonthlyQuota(Number(e.target.value) || 1)}
                      className="w-20 px-2.5 py-1 border border-slate-200 rounded-md font-mono text-right"
                    />
                    <span className="text-slate-600">次新采集</span>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  保存员工配置
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
