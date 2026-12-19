// src/lib/fintable/executiveReportPrintHtml.ts
//
// Generuje w pełni wyizolowany, czysty dokument HTML A4 do druku (zero elementów UI strony WWW,
// wektorowe wykresy SVG, powtarzalne nagłówki tabel, pełna obsługa wielostronicowości).

import type { ExecutiveReportBlock, GeneratedExecutiveReport } from './types';

const CHART_PALETTE = [
  '#4f46e5',
  '#0d9488',
  '#7c3aed',
  '#d97706',
  '#2563eb',
  '#059669',
  '#dc2626',
  '#475569',
];

function esc(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtNum(val: unknown): string {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'number') {
    return val.toLocaleString('pl-PL', {
      minimumFractionDigits: Number.isInteger(val) ? 0 : 2,
      maximumFractionDigits: 2,
    });
  }
  return esc(val);
}

function renderBlockHtml(block: ExecutiveReportBlock): string {
  if (block.type === 'KPI_GRID') {
    const cards = (block.items ?? [])
      .map((item) => {
        const cls =
          item.tone === 'emerald'
            ? 'kpi-emerald'
            : item.tone === 'rose'
              ? 'kpi-rose'
              : item.tone === 'amber'
                ? 'kpi-amber'
                : item.tone === 'indigo'
                  ? 'kpi-indigo'
                  : 'kpi-neutral';
        return `<div class="kpi-card ${cls}">
          <div class="kpi-label">${esc(item.label)}</div>
          <div class="kpi-value">${esc(item.value)}</div>
          ${item.sublabel ? `<div class="kpi-sub">${esc(item.sublabel)}</div>` : ''}
        </div>`;
      })
      .join('');
    return `<section class="block avoid-break">
      ${block.title ? `<h2 class="sec-title">${esc(block.title)}</h2>` : ''}
      <div class="kpi-grid">${cards}</div>
    </section>`;
  }

  if (block.type === 'NARRATIVE') {
    const bullets =
      block.bullets && block.bullets.length > 0
        ? `<ul class="bullets">${block.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`
        : '';
    const rec = block.recommendation
      ? `<div class="rec-box"><strong>→ Rekomendacja:</strong> ${esc(block.recommendation)}</div>`
      : '';
    return `<section class="block avoid-break">
      <h2 class="sec-title">${esc(block.title)}</h2>
      <p class="para">${esc(block.summary)}</p>
      ${bullets}
      ${rec}
    </section>`;
  }

  if (block.type === 'CALLOUT_ALERT') {
    const cls =
      block.severity === 'CRITICAL'
        ? 'alert-crit'
        : block.severity === 'WARNING'
          ? 'alert-warn'
          : block.severity === 'SUCCESS'
            ? 'alert-ok'
            : 'alert-info';
    const docs =
      block.evidenceDocs && block.evidenceDocs.length > 0
        ? `<div class="chips">${block.evidenceDocs.map((d) => `<span class="chip">${esc(d)}</span>`).join('')}</div>`
        : '';
    return `<section class="block callout ${cls} avoid-break">
      <div class="callout-title">${esc(block.title)}</div>
      <div class="callout-msg">${esc(block.message)}</div>
      ${docs}
    </section>`;
  }

  if (block.type === 'CHECKLIST_AUDIT') {
    const rows = (block.items ?? [])
      .map((item) => {
        const badgeCls =
          item.status === 'PASS'
            ? 'b-pass'
            : item.status === 'FAIL'
              ? 'b-fail'
              : item.status === 'WARN'
                ? 'b-warn'
                : 'b-info';
        const badgeTxt =
          item.status === 'PASS'
            ? '✓ OK'
            : item.status === 'FAIL'
              ? '✗ BRAK'
              : item.status === 'WARN'
                ? '⚠ UWAGA'
                : 'ℹ INFO';
        const docs =
          item.evidenceDocs && item.evidenceDocs.length > 0
            ? `<div class="chips">${item.evidenceDocs.map((d) => `<span class="chip">${esc(d)}</span>`).join('')}</div>`
            : '';
        return `<div class="check-row avoid-break">
          <div class="check-main">
            <div class="check-label">${esc(item.label)}</div>
            <div class="check-detail">${esc(item.detail)}</div>
            ${docs}
          </div>
          <span class="badge ${badgeCls}">${badgeTxt}</span>
        </div>`;
      })
      .join('');
    return `<section class="block">
      <h2 class="sec-title">${esc(block.title)}</h2>
      <div class="check-list">${rows}</div>
    </section>`;
  }

  if (block.type === 'BAR_CHART') {
    const data = block.data ?? [];
    const maxVal = Math.max(
      1,
      ...data.map((d) => Math.max(Number(d.value || 0), Number(d.secondaryValue || 0)))
    );
    const hasSecondary = data.some((d) => typeof d.secondaryValue === 'number');
    const unit = esc(block.valueUnit || 'zł');
    const bars = data
      .map((d) => {
        const pct1 = Math.max(1, (Math.max(0, Number(d.value || 0)) / maxVal) * 100);
        const pct2 =
          typeof d.secondaryValue === 'number'
            ? Math.max(1, (Math.max(0, d.secondaryValue) / maxVal) * 100)
            : 0;
        return `<div class="bar-row">
          <div class="bar-label">${esc(d.label)}</div>
          <div class="bar-track-wrap">
            <div class="bar-track"><div class="bar-fill-1" style="width:${pct1.toFixed(1)}%"></div></div>
            ${
              hasSecondary && typeof d.secondaryValue === 'number'
                ? `<div class="bar-track bar-track-sm"><div class="bar-fill-2" style="width:${pct2.toFixed(1)}%"></div></div>`
                : ''
            }
          </div>
          <div class="bar-val">${fmtNum(Number(d.value || 0))} ${unit}${
            hasSecondary && typeof d.secondaryValue === 'number'
              ? `<div class="bar-sub">${esc(d.secondaryLabel || 'WZ')}: ${fmtNum(d.secondaryValue)}</div>`
              : ''
          }</div>
        </div>`;
      })
      .join('');
    return `<section class="block avoid-break">
      <h2 class="sec-title">${esc(block.title)}</h2>
      ${block.subtitle ? `<p class="sec-sub">${esc(block.subtitle)}</p>` : ''}
      <div class="bar-chart">${bars}</div>
    </section>`;
  }

  if (block.type === 'PIE_CHART') {
    const data = block.data ?? [];
    const total = data.reduce((s, d) => s + Math.max(0, Number(d.value || 0)), 0) || 1;
    const unit = esc(block.valueUnit || 'zł');
    const segs = data
      .map((d, idx) => {
        const pct = (Math.max(0, Number(d.value || 0)) / total) * 100;
        return `<div style="width:${pct.toFixed(2)}%;background:${CHART_PALETTE[idx % CHART_PALETTE.length]};height:100%"></div>`;
      })
      .join('');
    const legend = data
      .map((d, idx) => {
        const pct = Math.round((Math.max(0, Number(d.value || 0)) / total) * 100);
        return `<div class="pie-item">
          <span class="pie-dot" style="background:${CHART_PALETTE[idx % CHART_PALETTE.length]}"></span>
          <span class="pie-name">${esc(d.label)}</span>
          <span class="pie-val">${fmtNum(Number(d.value || 0))} ${unit} (${pct}%)</span>
        </div>`;
      })
      .join('');
    return `<section class="block avoid-break">
      <h2 class="sec-title">${esc(block.title)}</h2>
      ${block.subtitle ? `<p class="sec-sub">${esc(block.subtitle)}</p>` : ''}
      <div class="pie-bar">${segs}</div>
      <div class="pie-legend">${legend}</div>
    </section>`;
  }

  if (block.type === 'DATA_TABLE') {
    const cols = block.columns ?? [];
    const ths = cols
      .map((c) => `<th class="align-${c.align || 'left'}">${esc(c.label)}</th>`)
      .join('');
    const trs = (block.rows ?? [])
      .map(
        (r) =>
          `<tr>${cols
            .map(
              (c) =>
                `<td class="align-${c.align || 'left'} ${typeof r[c.key] === 'number' ? 'mono' : ''}">${fmtNum(r[c.key])}</td>`
            )
            .join('')}</tr>`
      )
      .join('');
    return `<section class="block">
      <h2 class="sec-title">${esc(block.title)}</h2>
      ${block.subtitle ? `<p class="sec-sub">${esc(block.subtitle)}</p>` : ''}
      <table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>
    </section>`;
  }

  return '';
}

export function buildStandalonePrintableReportHtml(report: GeneratedExecutiveReport): string {
  const genDate = new Date(report.generatedAtIso).toLocaleString('pl-PL');
  const blocksHtml = (report.blocks ?? []).map(renderBlockHtml).join('\n');

  return `<!DOCTYPE html>
<html lang="pl">
<head>
<meta charset="utf-8" />
<title>${esc(report.title)}</title>
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; padding: 0; font-size: 11px; line-height: 1.45; background: #fff; }
  .header { background: #0f172a; color: #fff; border-top: 5px solid #4f46e5; padding: 16px 20px; border-radius: 6px; margin-bottom: 14px; }
  .badge-top { font-size: 9px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #c7d2fe; }
  h1 { font-size: 19px; margin: 4px 0 4px; font-weight: 800; }
  .meta { font-size: 10px; color: #cbd5e1; }
  .adhoc { margin-top: 6px; display: inline-block; background: rgba(255,255,255,0.12); color: #fde68a; padding: 3px 8px; border-radius: 4px; font-size: 10px; font-weight: 700; }
  .block { margin-bottom: 14px; }
  .avoid-break { page-break-inside: avoid; break-inside: avoid; }
  .sec-title { font-size: 12.5px; font-weight: 800; color: #0f172a; margin: 0 0 6px; padding-bottom: 3px; border-bottom: 1px solid #cbd5e1; }
  .sec-sub { font-size: 9.5px; color: #64748b; margin: -3px 0 6px; }
  .kpi-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 7px; }
  .kpi-card { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 9px; background: #f8fafc; }
  .kpi-indigo { background: #eef2ff; border-color: #a5b4fc; }
  .kpi-emerald { background: #ecfdf5; border-color: #6ee7b7; }
  .kpi-amber { background: #fffbeb; border-color: #fcd34d; }
  .kpi-rose { background: #fff1f2; border-color: #fda4af; }
  .kpi-label { font-size: 8.5px; font-weight: 700; text-transform: uppercase; color: #475569; }
  .kpi-value { font-size: 13px; font-weight: 800; font-family: monospace; margin-top: 2px; color: #0f172a; }
  .kpi-sub { font-size: 8.5px; color: #64748b; margin-top: 1px; }
  .para { margin: 0 0 6px; }
  .bullets { margin: 0 0 8px; padding-left: 18px; }
  .bullets li { margin-bottom: 2px; }
  .rec-box { background: #eef2ff; border: 1px solid #a5b4fc; border-radius: 6px; padding: 8px 10px; color: #312e81; font-size: 10.5px; }
  .callout { border: 1px solid #cbd5e1; border-left-width: 4px; border-radius: 6px; padding: 8px 12px; }
  .alert-ok { background: #ecfdf5; border-color: #10b981; }
  .alert-warn { background: #fffbeb; border-color: #f59e0b; }
  .alert-crit { background: #fff1f2; border-color: #f43f5e; }
  .alert-info { background: #f0f9ff; border-color: #0284c7; }
  .callout-title { font-weight: 800; margin-bottom: 2px; }
  .check-list { border: 1px solid #e2e8f0; border-radius: 6px; overflow: hidden; }
  .check-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; padding: 7px 10px; border-bottom: 1px solid #f1f5f9; }
  .check-row:last-child { border-bottom: none; }
  .check-label { font-weight: 700; }
  .check-detail { font-size: 10px; color: #475569; }
  .badge { font-size: 9px; font-weight: 800; padding: 2px 7px; border-radius: 99px; white-space: nowrap; }
  .b-pass { background: #d1fae5; color: #065f46; }
  .b-warn { background: #fef3c7; color: #92400e; }
  .b-fail { background: #ffe4e6; color: #9f1239; }
  .b-info { background: #e2e8f0; color: #334155; }
  .chips { margin-top: 3px; display: flex; flex-wrap: wrap; gap: 4px; }
  .chip { font-family: monospace; font-size: 9px; font-weight: 700; background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 3px; padding: 1px 4px; }
  .bar-chart { display: flex; flex-direction: column; gap: 6px; }
  .bar-row { display: grid; grid-template-columns: 160px 1fr 110px; align-items: center; gap: 8px; }
  .bar-label { font-size: 10px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bar-track { height: 10px; background: #f1f5f9; border-radius: 3px; overflow: hidden; }
  .bar-track-sm { height: 6px; margin-top: 2px; }
  .bar-fill-1 { height: 100%; background: #4f46e5; }
  .bar-fill-2 { height: 100%; background: #0d9488; }
  .bar-val { font-family: monospace; font-size: 10px; font-weight: 700; text-align: right; }
  .bar-sub { font-size: 8.5px; color: #0f766e; font-weight: 400; }
  .pie-bar { display: flex; width: 100%; height: 18px; border-radius: 4px; overflow: hidden; margin-bottom: 8px; }
  .pie-legend { display: flex; flex-direction: column; gap: 3px; }
  .pie-item { display: flex; align-items: center; gap: 6px; font-size: 10px; }
  .pie-dot { width: 9px; height: 9px; border-radius: 2px; flex-shrink: 0; }
  .pie-name { flex: 1; }
  .pie-val { font-family: monospace; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; font-size: 10px; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; }
  th { background: #e2e8f0; padding: 5px 6px; border: 1px solid #cbd5e1; font-weight: 700; }
  td { padding: 4px 6px; border: 1px solid #e2e8f0; }
  tbody tr:nth-child(even) { background: #f8fafc; }
  .align-left { text-align: left; }
  .align-right { text-align: right; }
  .align-center { text-align: center; }
  .mono { font-family: monospace; }
  .sign-row { margin-top: 22px; padding-top: 10px; border-top: 1px solid #cbd5e1; display: grid; grid-template-columns: 1fr 1fr; gap: 30px; page-break-inside: avoid; }
  .sign-line { margin-top: 28px; border-top: 1px solid #64748b; padding-top: 3px; font-size: 9px; color: #475569; }
</style>
</head>
<body>
  <div class="header">
    <div class="badge-top">PESAM / QDŁATY OS · AGENT RAPORTOWIEC · ${esc(report.modelUsed)}</div>
    <h1>${esc(report.title)}</h1>
    <div class="meta">
      ${esc(report.subtitle || '')}${report.monthKey ? ` · Okres: ${esc(report.monthKey)}` : ''} · Wygenerowano: ${esc(genDate)}${report.schemaName ? ` · Schemat: ${esc(report.schemaName)}` : ''}
    </div>
    ${report.adHocPrompt ? `<div class="adhoc">Pytanie ad-hoc: „${esc(report.adHocPrompt)}”</div>` : ''}
  </div>
  ${blocksHtml}
  <div class="sign-row">
    <div class="sign-line">Podpis / Pieczątka Dyrektora</div>
    <div class="sign-line">Podpis / Pieczątka Prezesa</div>
  </div>
</body>
</html>`;
}
