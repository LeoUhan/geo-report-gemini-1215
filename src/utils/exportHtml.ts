import type { DataBatch, DeliveryReport, ReportVersionSnapshot } from '../types/geo';
import { REPORT_TIER_META } from '../data/moduleRegistry';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildStandaloneReportHtml(
  report: DeliveryReport,
  batch: DataBatch,
  snapshot: ReportVersionSnapshot,
): string {
  const tierMeta = REPORT_TIER_META[report.tier];
  const m = batch.overviewMetrics;

  const platformRows = batch.platformMetrics
    .map(
      (p) => `<tr>
      <td><strong>${escapeHtml(p.platformLabel)}</strong></td>
      <td class="num"><span class="bar-inline"><i style="width:${Math.min(100, p.mentionRate)}%;background:#1d56d8"></i></span> ${p.mentionRate}%</td>
      <td class="num">${p.recommendRate}%</td>
      <td class="num">${p.avgRank ? `#${p.avgRank}` : '—'}</td>
      <td class="num">${p.officialCitationRate}%</td>
      <td class="num">${p.sampleCount}</td>
    </tr>`,
    )
    .join('');

  const competitorRows = batch.competitorMetrics
    .map(
      (c) => `<tr class="${c.isSelf ? 'self-row' : ''}">
      <td><strong>${escapeHtml(c.name)}</strong>${c.isSelf ? '（本品）' : ''}</td>
      <td class="num">${c.mentionRate}%</td>
      <td class="num">${c.recommendRate}%</td>
      <td class="num"><strong>${c.sov}%</strong></td>
      <td class="num">#${c.avgRank}</td>
      <td class="num">${c.officialCitationRate}%</td>
    </tr>`,
    )
    .join('');

  const sentimentRows = batch.sentimentKeywords
    .map(
      (k) => `<tr>
      <td><strong>${escapeHtml(k.keyword)}</strong></td>
      <td class="${k.polarity === '正面' ? 'pos' : 'neg'}">${escapeHtml(k.polarity)}</td>
      <td>${escapeHtml(k.sentimentType)}</td>
      <td class="num">${k.hitCount} 次</td>
    </tr>`,
    )
    .join('');

  const evidenceCards = batch.evidences
    .map((ev) => {
      const recLabel =
        ev.recommendTendency === 1
          ? '推荐 (1)'
          : ev.recommendTendency === 0
          ? '中性 (0)'
          : ev.recommendTendency === -1
          ? '不推荐 (-1)'
          : 'NULL';
      const sentLabel =
        ev.sentiment === 1
          ? '正面 (1)'
          : ev.sentiment === 0
          ? '中性 (0)'
          : ev.sentiment === -1
          ? '负面 (-1)'
          : 'NULL';
      return `<div class="card">
      <div class="meta">${escapeHtml(ev.platformLabel)} · ${escapeHtml(ev.persona)} · ${escapeHtml(ev.collectedAt)} · ${ev.fromCache ? '命中 7 天缓存' : '当批实采'}</div>
      <div class="q">${escapeHtml(ev.questionText)}</div>
      <p class="excerpt">${escapeHtml(ev.answerExcerpt)}</p>
      <div class="meta">提及：${ev.isMentioned === 1 ? `是（${ev.mentionCount}次）` : '否'} · 推荐倾向：${recLabel} · 位次：${ev.brandRank !== null ? `#${ev.brandRank}/${ev.rankTotal ?? '-'}` : '无'} · 官网引用：${ev.isOfficialCited === 1 ? '是' : '否'} · 舆情：${sentLabel}${ev.sentimentScore !== null ? `（打分 ${ev.sentimentScore}）` : ''} · 事实标签：${ev.factSubStatus ?? 'NULL'}</div>
    </div>`;
    })
    .join('');

  const focusItems =
    snapshot.optimizationFocusItems && snapshot.optimizationFocusItems.length > 0
      ? snapshot.optimizationFocusItems
      : batch.optimizationFocusItems ?? [];

  const p0Count = focusItems.filter((i) => i.priority === 'P0').length;
  const p1Count = focusItems.filter((i) => i.priority === 'P1').length;
  const p2Count = focusItems.filter((i) => i.priority === 'P2').length;
  const domainNames = Array.from(new Set(focusItems.map((i) => i.domainLabel || '品牌表现')));
  const focusSummaryHtml =
    focusItems.length > 0
      ? `<div class="grid" style="margin-bottom:16px">
          <div class="kpi" style="background:#f3f0ff"><span>优化建议总数</span><strong style="color:#5b5ce6">${focusItems.length} 项</strong><small>P0 ${p0Count} · P1 ${p1Count} · P2 ${p2Count}</small></div>
          <div class="kpi" style="background:#fff1f2"><span>P0 优先修复</span><strong style="color:#d93f4c">${p0Count} 项</strong><small>占比 ${Math.round((p0Count / focusItems.length) * 100)}%</small></div>
          <div class="kpi" style="background:#edf5ff"><span>涉及核心维度</span><strong style="color:#1d56d8">${domainNames.length} 类</strong><small>${escapeHtml(domainNames.slice(0, 3).join(' · '))}</small></div>
          <div class="kpi" style="background:#ecfdf6"><span>推荐推进节奏</span><strong style="color:#0e8f6b">三阶段</strong><small>P0 止血 → P1 攻坚 → P2 巩固</small></div>
        </div>`
      : '';

  const focusCardsHtml = focusItems
    .map((item) => {
      const pClass =
        item.priority === 'P0' ? 'p0' : item.priority === 'P1' ? 'p1' : 'p2';
      const topColor =
        item.priority === 'P0' ? '#e11d48' : item.priority === 'P1' ? '#d97706' : '#2563eb';
      return `<div class="focus-card" style="border-top:3px solid ${topColor}">
      <div class="focus-head">
        <div><span class="prio ${pClass}">${escapeHtml(item.priority)}</span><span class="code">${escapeHtml(item.code)}</span></div>
        <span class="domain-tag">${escapeHtml(item.domainLabel)}</span>
      </div>
      <div class="focus-problem">${escapeHtml(item.problemStatement)}</div>
      <div class="focus-method"><strong>Agent 建议执行方法：</strong>${escapeHtml(item.agentMethod)}</div>
    </div>`;
    })
    .join('');

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(report.title)} (${escapeHtml(snapshot.version)})</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif; color: #0f172a; background: #f4f6fa; margin: 0; padding: 28px 18px 56px; line-height: 1.65; }
    .container { max-width: 1040px; margin: 0 auto; }
    .hero { background: #0b1732; color: #fff; border-radius: 18px; padding: 36px 40px; margin-bottom: 24px; background-image: linear-gradient(90deg, rgba(255,255,255,.05) 1px, transparent 1px), linear-gradient(rgba(255,255,255,.04) 1px, transparent 1px); background-size: 88px 100%, 100% 64px; }
    .hero-kicker { font-size: 12px; color: #8aa7ee; font-weight: 600; }
    .hero h1 { font-size: 28px; margin: 10px 0 10px; line-height: 1.25; }
    .hero-lead { font-size: 14px; color: #cbd5e1; margin: 0 0 18px; }
    .hero-meta { font-size: 12px; color: #94a3b8; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .section { background: #fff; border: 1px solid #dfe6f0; border-radius: 14px; padding: 24px 28px; margin-bottom: 20px; }
    h2 { font-size: 18px; margin: 0 0 16px; padding-left: 12px; border-left: 4px solid #5b5ce6; color: #0b1732; }
    .meta { font-size: 12px; color: #64748b; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
    .kpi { border-radius: 14px; padding: 18px; }
    .kpi span { display: block; font-size: 12px; color: #475569; font-weight: 600; }
    .kpi strong { display: block; margin-top: 8px; font-size: 26px; font-variant-numeric: tabular-nums; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .kpi small { display: block; margin-top: 4px; font-size: 11px; color: #64748b; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { padding: 10px 12px; border-bottom: 1px solid #eef2f8; text-align: left; }
    th { background: #f8fafc; color: #475569; font-weight: 600; font-size: 12px; }
    .num { text-align: right; font-variant-numeric: tabular-nums; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .self-row { background: #eff6ff; }
    .pos { color: #14966e; font-weight: 600; }
    .neg { color: #d35b67; font-weight: 600; }
    .bar-inline { display: inline-block; width: 64px; height: 7px; background: #e2e8f0; border-radius: 99px; overflow: hidden; vertical-align: middle; margin-right: 6px; }
    .bar-inline i { display: block; height: 100%; border-radius: 99px; }
    .card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 16px; margin-bottom: 12px; background: #fcfdff; }
    .focus-card { border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px 20px; margin-bottom: 14px; background: #fff; }
    .focus-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
    .prio { display: inline-block; padding: 2px 8px; border-radius: 6px; font-size: 12px; font-weight: 700; margin-right: 10px; }
    .p0 { background: #feecec; color: #d93f4c; }
    .p1 { background: #fef3df; color: #d97706; }
    .p2 { background: #eaf2ff; color: #1d56d8; }
    .code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; color: #475569; }
    .domain-tag { font-size: 12px; color: #64748b; }
    .focus-problem { font-size: 15px; font-weight: 700; color: #0f172a; margin-bottom: 10px; line-height: 1.55; }
    .focus-method { font-size: 13px; color: #243553; line-height: 1.65; background: #f7f9ff; border: 1px solid #e2eafa; border-radius: 10px; padding: 10px 14px; }
    .q { font-weight: 600; margin: 6px 0; font-size: 14px; color: #0f172a; }
    .excerpt { font-size: 13px; color: #334155; margin: 6px 0; }
    .pre { white-space: pre-wrap; font-size: 13.5px; color: #1e293b; }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    @media print { body { background: #fff; padding: 0; } .hero, .section, .focus-card { break-inside: avoid; } }
  </style>
</head>
<body>
  <div class="container">
    <div class="hero">
      <div class="hero-kicker">${escapeHtml(tierMeta.label)} · 内容版本 ${escapeHtml(snapshot.version)} · 数据版本 ${escapeHtml(batch.dataVersion)}</div>
      <h1>${escapeHtml(report.title)}</h1>
      <p class="hero-lead">${escapeHtml(snapshot.serviceDelivery.executiveSummary)}</p>
      <div class="hero-meta">品牌：${escapeHtml(batch.brandName)} · 市场：${escapeHtml(batch.market)} / ${escapeHtml(batch.language)} · 覆盖平台：${escapeHtml(batch.platformMetrics.map((p) => p.platformLabel).join('、'))} · 批次：${escapeHtml(batch.id)}（${batch.samplingRuns} 次采样 · ${escapeHtml(batch.credibilityTier)}） · 确认人：${escapeHtml(snapshot.confirmedBy ?? report.ownerName)}</div>
    </div>

    <div class="section">
      <h2>模块 1 · 数据总览（冻结数据快照）</h2>
      <div class="grid">
        <div class="kpi" style="background:#ebf3ff"><span>AI 回答总数</span><strong style="color:#1d56d8">${batch.totalPlannedCalls} 次</strong><small>有效率 ${batch.validAnswerRate}%</small></div>
        <div class="kpi" style="background:#e4f8f2"><span>品牌提及率</span><strong style="color:#0d9488">${m.mentionRate}%</strong><small>isMentioned=1 占比</small></div>
        <div class="kpi" style="background:#f3ebff"><span>品牌推荐率</span><strong style="color:#7c3aed">${m.recommendRate}%</strong><small>recommendTendency=1</small></div>
        <div class="kpi" style="background:#fef4e1"><span>官网直接引用率</span><strong style="color:#d97706">${m.officialCitationRate}%</strong><small>isOfficialCited=1</small></div>
        <div class="kpi" style="background:#fdece7"><span>Top1 占比</span><strong style="color:#e05232">${m.top1Rate}%</strong><small>brands 首位出现</small></div>
        <div class="kpi" style="background:#e6f8ee"><span>Top3 占比</span><strong style="color:#16a34a">${m.top3Rate}%</strong><small>brands 前 3 位</small></div>
        <div class="kpi" style="background:#ecf2ff"><span>Top5 占比</span><strong style="color:#3b5bdb">${m.top5Rate}%</strong><small>brands 前 5 位</small></div>
        <div class="kpi" style="background:#fceaf3"><span>平均位次</span><strong style="color:#c02674">${m.avgRank !== null ? m.avgRank.toFixed(1) : '无'}</strong><small>SOV ${m.sov}%</small></div>
      </div>
    </div>

    <div class="section">
      <h2>模块 2 · 海外 AI 平台表现对比</h2>
      <table>
        <thead><tr><th>海外 AI 平台</th><th class="num">提及率</th><th class="num">推荐率</th><th class="num">平均位次</th><th class="num">官网引用率</th><th class="num">样本数</th></tr></thead>
        <tbody>${platformRows}</tbody>
      </table>
    </div>

    <div class="section">
      <h2>模块 3 · 竞品表现对比</h2>
      <table>
        <thead><tr><th>监测品牌</th><th class="num">提及率</th><th class="num">推荐率</th><th class="num">SOV</th><th class="num">平均位次</th><th class="num">官网引用率</th></tr></thead>
        <tbody>${competitorRows}</tbody>
      </table>
    </div>

    <div class="section">
      <h2>模块 5 · 舆情关键词与类型归类（pos_type / neg_type）</h2>
      <table>
        <thead><tr><th>语义关键词</th><th>极性</th><th>舆情类型归类</th><th class="num">命中次数</th></tr></thead>
        <tbody>${sentimentRows}</tbody>
      </table>
    </div>

    <div class="section">
      <h2>模块 6 · 问题与 AI 回答明细</h2>
      ${evidenceCards}
    </div>

    <div class="section">
      <h2>模块 7 · 本期优化重点与下一步建议</h2>
      ${focusSummaryHtml}
      ${focusCardsHtml || `<div class="card"><div class="pre">${escapeHtml(snapshot.serviceDelivery.optimizationRecommendations)}</div></div>`}
      ${snapshot.serviceDelivery.nextPhasePlan ? `<div class="card"><div class="q">下一阶段推进排期与验收节点</div><div class="pre">${escapeHtml(snapshot.serviceDelivery.nextPhasePlan)}</div></div>` : ''}
    </div>
  </div>
</body>
</html>`;
}

export function triggerHtmlDownload(filename: string, htmlContent: string) {
  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
