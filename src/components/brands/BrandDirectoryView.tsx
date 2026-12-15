import React, { useMemo, useState } from 'react';
import {
  Building2,
  Edit3,
  Globe,
  Plus,
  Search,
  Sparkles,
  AlertCircle,
  X,
  Check,
  Database,
  BookOpen,
} from 'lucide-react';
import { useGeoReportStore } from '../../store/useGeoReportStore';
import type { BrandProfile } from '../../types/geo';

function todayStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const BrandDirectoryView: React.FC = () => {
  const { brands, activeStaff, upsertBrand } = useGeoReportStore();
  const [search, setSearch] = useState('');
  const [filterScope, setFilterScope] = useState<'all' | 'agent' | 'kb'>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [website, setWebsite] = useState('');
  const [aliasesText, setAliasesText] = useState('');
  const [industry, setIndustry] = useState('');
  const [productsText, setProductsText] = useState('');
  const [defaultMarket, setDefaultMarket] = useState('北美');
  const [defaultLanguage, setDefaultLanguage] = useState('英语');
  const [competitorsText, setCompetitorsText] = useState('');
  const [hasAgentAccess, setHasAgentAccess] = useState(false);
  const [hasKnowledgeBase, setHasKnowledgeBase] = useState(false);
  const [recognitionStatus, setRecognitionStatus] = useState<BrandProfile['recognitionStatus']>('自动识别');
  const [recognitionWarning, setRecognitionWarning] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const filteredBrands = useMemo(() => {
    const q = search.trim().toLowerCase();
    return brands.filter((b) => {
      if (filterScope === 'agent' && !b.hasAgentAccess) return false;
      if (filterScope === 'kb' && !b.hasKnowledgeBase) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.industry.toLowerCase().includes(q) ||
        b.website.toLowerCase().includes(q) ||
        b.aliases.some((a) => a.toLowerCase().includes(q)) ||
        b.products.some((p) => p.toLowerCase().includes(q))
      );
    });
  }, [brands, search, filterScope]);

  const openCreateModal = () => {
    setEditingId(null);
    setName('');
    setWebsite('');
    setAliasesText('');
    setIndustry('');
    setProductsText('');
    setDefaultMarket('北美');
    setDefaultLanguage('英语');
    setCompetitorsText('');
    setHasAgentAccess(false);
    setHasKnowledgeBase(false);
    setRecognitionStatus('自动识别');
    setRecognitionWarning(null);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (brand: BrandProfile) => {
    setEditingId(brand.id);
    setName(brand.name);
    setWebsite(brand.website);
    setAliasesText(brand.aliases.join(', '));
    setIndustry(brand.industry);
    setProductsText(brand.products.join(', '));
    setDefaultMarket(brand.defaultMarket);
    setDefaultLanguage(brand.defaultLanguage);
    setCompetitorsText(brand.competitors.join(', '));
    setHasAgentAccess(brand.hasAgentAccess);
    setHasKnowledgeBase(brand.hasKnowledgeBase);
    setRecognitionStatus(brand.recognitionStatus);
    setRecognitionWarning(null);
    setFormError(null);
    setModalOpen(true);
  };

  const handleAutoRecognize = () => {
    const trimmed = name.trim();
    setFormError(null);
    if (!trimmed) {
      setFormError('请先输入品牌名称再触发自动识别。');
      return;
    }

    const lower = trimmed.toLowerCase();
    if (website.trim() || lower.includes('tech') || lower.includes('solar') || lower.includes('bio') || lower.includes('med') || lower.includes('robot') || lower.includes('auto')) {
      const domainSlug = lower.replace(/[^a-z0-9]/g, '') || 'brand-global';
      const inferredIndustry = lower.includes('solar')
        ? '新能源 · 光伏与储能系统'
        : lower.includes('med') || lower.includes('bio')
        ? '生命科学 · 医疗器械'
        : lower.includes('robot')
        ? '工业自动化 · 智能机器人'
        : '先进制造 · 工业与商用设备';
      const inferredProducts = lower.includes('solar')
        ? 'Commercial Solar Inverter, Modular Storage System'
        : lower.includes('med') || lower.includes('bio')
        ? 'Diagnostic Analyzer, Clinical Consumables'
        : lower.includes('robot')
        ? 'Autonomous Mobile Robot, Palletizing System'
        : `${trimmed} Core System, Enterprise Solution`;

      if (!website.trim()) setWebsite(`https://www.${domainSlug}.com`);
      setAliasesText(`${trimmed} Global`);
      setIndustry(inferredIndustry);
      setProductsText(inferredProducts);
      setCompetitorsText('Industry Leader A, Global Competitor B, Regional Benchmark C');
      setRecognitionStatus('自动识别');
      setRecognitionWarning(null);
      return;
    }

    // 识别信息不足，拒绝编造资料，引导补充官网 URL 或人工填写
    setRecognitionStatus('待补充资料');
    setRecognitionWarning(
      `公开语义库中关于「${trimmed}」的可核验信息不足。按数据诚实原则系统不编造品牌资料，请补充官网 URL 后重试识别，或直接在下方人工填写后保存。`,
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError('请填写品牌名称。');
      return;
    }
    if (!industry.trim() || !productsText.trim()) {
      setFormError('请完善所属行业与核心产品/服务后再保存，避免后续监测问题缺乏业务依据。');
      return;
    }

    const splitClean = (raw: string) =>
      raw
        .split(/[,，、\n]/)
        .map((s) => s.trim())
        .filter(Boolean);

    const payload: BrandProfile = {
      id: editingId ?? `brand-${Date.now().toString(36)}`,
      name: name.trim(),
      aliases: splitClean(aliasesText),
      website: website.trim() || '（待补充官网）',
      industry: industry.trim(),
      products: splitClean(productsText),
      defaultMarket: defaultMarket.trim() || '北美',
      defaultLanguage: defaultLanguage.trim() || '英语',
      competitors: splitClean(competitorsText),
      hasAgentAccess,
      hasKnowledgeBase,
      recognitionStatus: editingId ? '人工已校准' : recognitionStatus === '待补充资料' ? '人工已校准' : recognitionStatus,
      updatedAt: todayStamp(),
      updatedBy: activeStaff.name,
    };

    upsertBrand(payload);
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Header & Rule Notice */}
      <div className="bg-white border border-slate-200 rounded-md p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-700" />
            <h2 className="text-base font-semibold text-slate-900">公共品牌档案库</h2>
            <span className="text-xs text-slate-400 font-mono tabular-nums">共 {brands.length} 个品牌</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            品牌基础资料（行业、产品、官网、竞品、目标市场）支持跨角色复用以减少重复建档；但<strong className="font-medium text-slate-800">各角色的监测报告与客户结论严格按授权隔离</strong>（销售仅见本人报告，代运营仅见已授权客户）。系统自动识别为第一步，所有字段均支持人工修正。
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          新建 / 识别品牌档案
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-md">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索品牌名、别名、行业、核心产品或官网..."
              className="w-full pl-8 pr-3 py-1.5 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-blue-600"
            />
          </div>

          <div className="inline-flex items-center border border-slate-200 rounded-md p-0.5 bg-slate-50">
            {[
              { key: 'all', label: '全部品牌' },
              { key: 'agent', label: '已接入 GEO Agent' },
              { key: 'kb', label: '已配置企业知识库' },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilterScope(item.key as typeof filterScope)}
                className={`px-2.5 py-1 text-xs rounded transition-colors cursor-pointer ${
                  filterScope === item.key
                    ? 'bg-white text-slate-900 font-medium shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                <th className="py-2.5 px-4">品牌与官网</th>
                <th className="py-2.5 px-4">行业与核心产品</th>
                <th className="py-2.5 px-4">目标市场 / 竞品</th>
                <th className="py-2.5 px-4">数据能力接入状态</th>
                <th className="py-2.5 px-4">资料状态与更新</th>
                <th className="py-2.5 px-4 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {filteredBrands.map((brand) => (
                <tr key={brand.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-4 align-top">
                    <div className="font-semibold text-slate-900">{brand.name}</div>
                    {brand.aliases.length > 0 && (
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        别名：{brand.aliases.join(' · ')}
                      </div>
                    )}
                    <div className="inline-flex items-center gap-1 text-[11px] text-slate-500 font-mono mt-1">
                      <Globe className="w-3 h-3 text-slate-400" />
                      <span>{brand.website}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 align-top max-w-xs">
                    <div className="text-slate-800 font-medium">{brand.industry}</div>
                    <div className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                      {brand.products.join(' · ')}
                    </div>
                  </td>
                  <td className="py-3 px-4 align-top max-w-xs">
                    <div className="text-slate-800">
                      {brand.defaultMarket} · {brand.defaultLanguage}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      竞品：{brand.competitors.length ? brand.competitors.join('、') : '暂未配置'}
                    </div>
                  </td>
                  <td className="py-3 px-4 align-top whitespace-nowrap">
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <Database className="w-3 h-3 text-slate-400" />
                      <span className={brand.hasAgentAccess ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                        {brand.hasAgentAccess ? '已接入 GEO Agent' : '未接入 Agent（仅单次/新采集）'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] mt-1">
                      <BookOpen className="w-3 h-3 text-slate-400" />
                      <span className={brand.hasKnowledgeBase ? 'text-blue-700 font-medium' : 'text-slate-500'}>
                        {brand.hasKnowledgeBase ? '已接入企业知识库（支持事实核验）' : '无知识库（仅对照官网公开信息）'}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-4 align-top whitespace-nowrap">
                    <div
                      className={`font-medium ${
                        brand.recognitionStatus === '人工已校准'
                          ? 'text-emerald-700'
                          : brand.recognitionStatus === '待补充资料'
                          ? 'text-amber-700'
                          : 'text-slate-700'
                      }`}
                    >
                      {brand.recognitionStatus}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                      {brand.updatedAt} · {brand.updatedBy}
                    </div>
                  </td>
                  <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openEditModal(brand)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 hover:text-blue-700 hover:bg-blue-50 border border-slate-200 rounded-md transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      校准资料
                    </button>
                  </td>
                </tr>
              ))}
              {filteredBrands.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-slate-500">
                    未匹配到符合条件的品牌档案。
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-md w-full max-w-2xl max-h-[90vh] flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {editingId ? '人工校准公共品牌档案' : '新建 / 自动识别品牌档案'}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  输入品牌名自动建档；若公开信息不足，系统不会编造资料，可补充官网 URL 或直接人工录入。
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

            <form onSubmit={handleSave} className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">品牌名称 *</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="例如：Helios MedTech"
                      className="flex-1 px-3 py-1.5 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                    />
                    <button
                      type="button"
                      onClick={handleAutoRecognize}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md shrink-0 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      自动识别
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">品牌官网 URL（识别不足时补充）</label>
                  <input
                    type="text"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="https://www.example.com"
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-md font-mono focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              {recognitionWarning && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-md flex items-start gap-2 text-amber-900">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{recognitionWarning}</span>
                </div>
              )}

              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-rose-800">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">所属行业 *</label>
                  <input
                    type="text"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    placeholder="例如：工业装备 · 精密加工设备"
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">品牌别名（逗号分隔）</label>
                  <input
                    type="text"
                    value={aliasesText}
                    onChange={(e) => setAliasesText(e.target.value)}
                    placeholder="例如：APW, 傲宇水刀"
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">核心产品 / 服务（逗号分隔）*</label>
                <input
                  type="text"
                  value={productsText}
                  onChange={(e) => setProductsText(e.target.value)}
                  placeholder="例如：5-Axis Waterjet Cutting Machine, Ultra-High Pressure Pump"
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">默认海外目标市场</label>
                  <select
                    value={defaultMarket}
                    onChange={(e) => setDefaultMarket(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-md bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="北美">北美</option>
                    <option value="欧洲">欧洲</option>
                    <option value="德国">德国</option>
                    <option value="英国">英国</option>
                    <option value="亚太（海外）">亚太（海外）</option>
                    <option value="中东">中东</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">默认监测语言</label>
                  <select
                    value={defaultLanguage}
                    onChange={(e) => setDefaultLanguage(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-md bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="英语">英语</option>
                    <option value="德语">德语</option>
                    <option value="法语">法语</option>
                    <option value="西班牙语">西班牙语</option>
                    <option value="日语">日语</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">主要海外竞品（逗号分隔）</label>
                <input
                  type="text"
                  value={competitorsText}
                  onChange={(e) => setCompetitorsText(e.target.value)}
                  placeholder="例如：OMAX, Flow Waterjet, KMT"
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-start gap-2 p-2.5 border border-slate-200 rounded-md cursor-pointer hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={hasAgentAccess}
                    onChange={(e) => setHasAgentAccess(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-blue-700"
                  />
                  <div>
                    <div className="font-medium text-slate-800">已接入 GEO Agent 周期监测</div>
                    <div className="text-[11px] text-slate-500">开启后代运营可直接复用其周期数据，无需重跑</div>
                  </div>
                </label>

                <label className="flex items-start gap-2 p-2.5 border border-slate-200 rounded-md cursor-pointer hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={hasKnowledgeBase}
                    onChange={(e) => setHasKnowledgeBase(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-blue-700"
                  />
                  <div>
                    <div className="font-medium text-slate-800">已配置客户确认企业知识库</div>
                    <div className="text-[11px] text-slate-500">开启后深度报告舆情模块支持精确事实准确度判定</div>
                  </div>
                </label>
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
                  保存公共品牌档案
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
