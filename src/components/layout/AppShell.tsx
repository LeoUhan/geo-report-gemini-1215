import React, { useState } from 'react';
import {
  Building2,
  Coins,
  ExternalLink,
  FileText,
  Globe,
  Plus,
  RotateCcw,
  Shield,
  Users,
  ChevronDown,
  Lock,
} from 'lucide-react';
import { useGeoReportStore } from '../../store/useGeoReportStore';
import type { PortalView } from '../../types/geo';

interface AppShellProps {
  onOpenCreateWizard: () => void;
  children: React.ReactNode;
}

const VIEW_LABELS: Record<PortalView, { group: string; title: string }> = {
  reports: { group: '报告工作台', title: '交付报告库' },
  'report-studio': { group: '报告工作台', title: '报告组装与结论确认' },
  brands: { group: '数据主档', title: '公共品牌档案' },
  'cost-ledger': { group: '数据治理', title: '内部 Token 与采集台账' },
  staff: { group: '组织与权限', title: '人员管理' },
  roles: { group: '组织与权限', title: '角色权限' },
  'client-plugin': { group: '外部独立入口', title: '客户自助诊断插件' },
  'client-delivery': { group: '外部独立入口', title: '客户只读交付页' },
};

export const AppShell: React.FC<AppShellProps> = ({ onOpenCreateWizard, children }) => {
  const {
    staff,
    activeStaff,
    effectivePerms,
    activeView,
    setActiveStaffId,
    setActiveView,
    openClientDelivery,
    reports,
    toastMessage,
    resetDemoData,
  } = useGeoReportStore();

  const [switcherOpen, setSwitcherOpen] = useState(false);

  const isExternalPortal = activeView === 'client-plugin' || activeView === 'client-delivery';
  const currentBreadcrumb = VIEW_LABELS[activeView];

  const publishedReport = reports.find((r) => r.status === '已发布') ?? reports[0];

  if (isExternalPortal) {
    return (
      <div className="min-h-screen bg-[#F6F8FB] flex flex-col">
        <div className="no-print bg-slate-900 text-slate-100 border-b border-slate-800 px-6 py-2.5 flex items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-semibold text-white whitespace-nowrap shrink-0">
              {activeView === 'client-plugin' ? '外部独立插件视角 · 免注册客户自助' : '外部客户交付页视角 · 在线只读短链'}
            </span>
            <span className="text-slate-400 truncate hidden sm:inline">
              {activeView === 'client-plugin'
                ? '可嵌入官网或现有平台；客户无需成为内部后台使用者，留资自动外推外部 CRM'
                : '客户免登录阅读；支持访问密码保护、历史快照留痕与离线单文件 HTML / PDF 导出'}
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveView(activeView === 'client-plugin' ? 'client-delivery' : 'client-plugin')}
              className="text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {activeView === 'client-plugin' ? '切换看交付报告页' : '切换看自助插件'}
            </button>
            <span className="text-slate-600" aria-hidden="true">|</span>
            <button
              type="button"
              onClick={() => setActiveView('reports')}
              className="px-3 py-1 bg-white text-slate-900 rounded font-medium hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              返回内部工作台
            </button>
          </div>
        </div>
        <div className="flex-1">{children}</div>
        {toastMessage && (
          <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white text-sm px-4 py-2.5 rounded-lg shadow-lg border border-slate-700">
            {toastMessage}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F6F8FB] text-slate-900">
      {/* Left Sidebar (240px fixed) */}
      <aside className="no-print w-60 shrink-0 bg-white border-r border-slate-200 flex flex-col justify-between sticky top-0 h-screen">
        <div className="p-4 overflow-y-auto">
          <div className="px-2 py-2 mb-5">
            <div className="text-[15px] font-bold tracking-tight text-slate-900 whitespace-nowrap">
              GEO 交付报告系统
            </div>
            <div className="text-xs text-slate-500 mt-0.5 whitespace-nowrap">
              {effectivePerms.isSalesOnly ? '售前报告工作台 · 非 CRM' : '代运营交付与治理工作台'}
            </div>
          </div>

          <div className="space-y-6">
            <div>
              <div className="px-2 mb-1.5 text-[11px] font-medium text-slate-400">
                核心工作台
              </div>
              <nav className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => setActiveView('reports')}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-sm rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    activeView === 'reports' || activeView === 'report-studio'
                      ? 'bg-blue-50 text-blue-700 font-semibold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <FileText className="w-4 h-4 shrink-0" />
                  <span>{effectivePerms.isSalesOnly ? '我的售前报告' : '交付报告库'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveView('brands')}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-sm rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    activeView === 'brands'
                      ? 'bg-blue-50 text-blue-700 font-semibold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Building2 className="w-4 h-4 shrink-0" />
                  <span>公共品牌档案</span>
                </button>
              </nav>
            </div>

            {effectivePerms.permissions.viewCostLedger && (
              <div>
                <div className="px-2 mb-1.5 text-[11px] font-medium text-slate-400">
                  成本与数据治理
                </div>
                <nav className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveView('cost-ledger')}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-sm rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      activeView === 'cost-ledger'
                        ? 'bg-blue-50 text-blue-700 font-semibold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Coins className="w-4 h-4 shrink-0" />
                    <span>内部 Token 台账</span>
                  </button>
                </nav>
              </div>
            )}

            {effectivePerms.permissions.manageOrgAndRoles && (
              <div>
                <div className="px-2 mb-1.5 text-[11px] font-medium text-slate-400">
                  组织与权限
                </div>
                <nav className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveView('staff')}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-sm rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      activeView === 'staff'
                        ? 'bg-blue-50 text-blue-700 font-semibold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Users className="w-4 h-4 shrink-0" />
                    <span>人员管理</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('roles')}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-sm rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      activeView === 'roles'
                        ? 'bg-blue-50 text-blue-700 font-semibold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Shield className="w-4 h-4 shrink-0" />
                    <span>角色权限</span>
                  </button>
                </nav>
              </div>
            )}

            <div>
              <div className="px-2 mb-1.5 text-[11px] font-medium text-slate-400">
                外部客户入口预览
              </div>
              <nav className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => setActiveView('client-plugin')}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 text-sm text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Globe className="w-4 h-4 shrink-0" />
                  <span>客户自助 5 题插件</span>
                </button>
                {publishedReport && (
                  <button
                    type="button"
                    onClick={() => openClientDelivery(publishedReport.id)}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 text-sm text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <ExternalLink className="w-4 h-4 shrink-0" />
                    <span>客户只读交付页</span>
                  </button>
                )}
              </nav>
            </div>
          </div>
        </div>

        {/* Bottom Internal Account Switcher (Demo multi-role testing) */}
        <div className="p-3 border-t border-slate-200 bg-slate-50/70 relative">
          <div className="text-[11px] text-slate-500 px-1 mb-1.5 flex items-center justify-between">
            <span>内部账号（SSO / 管理员开通）</span>
            <button
              type="button"
              onClick={resetDemoData}
              title="重置演示数据"
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setSwitcherOpen((v) => !v)}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-left hover:border-slate-300 transition-colors cursor-pointer"
          >
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900 truncate">{activeStaff.name}</div>
              <div className="text-[11px] text-slate-500 truncate">
                {effectivePerms.roleNames.join(' / ')} · 采样上限 {effectivePerms.maxSamplingRuns} 次
              </div>
            </div>
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          {switcherOpen && (
            <div className="absolute bottom-full left-3 right-3 mb-2 bg-white border border-slate-200 rounded-lg shadow-lg p-1.5 z-40">
              <div className="px-2 py-1 text-[11px] text-slate-400 border-b border-slate-100 mb-1">
                切换内部账号体验权限与数据隔离
              </div>
              {staff.map((member) => {
                const isSelected = member.id === activeStaff.id;
                return (
                  <button
                    key={member.id}
                    type="button"
                    disabled={member.status === '已停用'}
                    onClick={() => {
                      setActiveStaffId(member.id);
                      setSwitcherOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-md text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50 text-blue-700 font-medium'
                        : member.status === '已停用'
                        ? 'opacity-45 cursor-not-allowed'
                        : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span>{member.name}</span>
                      <span className="text-[11px] text-slate-400">{member.title}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {member.team} · 授权 {member.authorizedBrandIds.length} 个品牌
                      {member.monthlyCollectionQuota !== null &&
                        ` · 配额 ${member.monthlyCollectionUsed}/${member.monthlyCollectionQuota}`}
                    </div>
                  </button>
                );
              })}
              <div className="mt-1 pt-1 border-t border-slate-100 px-2 py-1 text-[11px] text-slate-400 flex items-center gap-1">
                <Lock className="w-3 h-3" />
                <span>严禁自注册；仅内部建号/SSO 准入</span>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary action on right */}
        <header className="no-print h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-8 sticky top-0 z-20">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="text-slate-400 whitespace-nowrap shrink-0">{currentBreadcrumb.group}</span>
            <span className="text-slate-300" aria-hidden="true">/</span>
            <h1 className="font-semibold text-slate-900 truncate">{currentBreadcrumb.title}</h1>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="hidden lg:flex items-center gap-2 text-xs text-slate-500 tabular-nums whitespace-nowrap">
              <span>{activeStaff.name}</span>
              <span aria-hidden="true">·</span>
              <span>{effectivePerms.roleNames.join(' / ')}</span>
              {activeStaff.monthlyCollectionQuota !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    本月售前采集 {activeStaff.monthlyCollectionUsed} / {activeStaff.monthlyCollectionQuota}
                  </span>
                </>
              )}
            </div>
            {effectivePerms.permissions.createReport && (
              <button
                type="button"
                onClick={onOpenCreateWizard}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{effectivePerms.isSalesOnly ? '发起售前诊断' : '新建交付报告'}</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-6 max-w-[1360px] w-full mx-auto">{children}</main>
      </div>

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white text-sm px-4 py-2.5 rounded-lg shadow-lg border border-slate-700"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
};
