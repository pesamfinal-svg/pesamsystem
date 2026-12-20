// src/lib/fintable/executiveReportPdf.ts
//
// Generator prawdziwego, wielostronicowego dokumentu PDF A4 dla raportów Agenta Raportowca.
// - Pełna obsługa polskich znaków (LiberationSans-Regular/Bold + @pdf-lib/fontkit).
// - Wektorowe wykresy słupkowe i udziałowe rysowane natywnie w PDF (zero zrzutów ekranu WWW).
// - Automatyczne łamanie stron, powtarzalny nagłówek tabel i stopka `Strona X / Y`.

import fs from 'node:fs';
import path from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib';
import type { ExecutiveReportBlock, GeneratedExecutiveReport } from './types';

const PAGE_W = 595.28; // A4 width (pt)
const PAGE_H = 841.89; // A4 height (pt)
const MARGIN_X = 38;
const MARGIN_TOP = 38;
const MARGIN_BOTTOM = 44;
const CONTENT_W = PAGE_W - MARGIN_X * 2;

const COLOR_DARK = rgb(0.06, 0.09, 0.16); // slate-900
const COLOR_INDIGO = rgb(0.24, 0.22, 0.65); // indigo-700
const COLOR_TEAL = rgb(0.05, 0.58, 0.53); // teal-600
const COLOR_EMERALD = rgb(0.02, 0.47, 0.34); // emerald-700
const COLOR_AMBER = rgb(0.71, 0.33, 0.04); // amber-700
const COLOR_ROSE = rgb(0.75, 0.07, 0.24); // rose-700
const COLOR_SLATE = rgb(0.39, 0.45, 0.55); // slate-500
const COLOR_TEXT = rgb(0.12, 0.16, 0.23); // slate-800
const COLOR_BORDER = rgb(0.82, 0.85, 0.89); // slate-300
const COLOR_BG_LIGHT = rgb(0.97, 0.98, 0.99); // slate-50
const COLOR_WHITE = rgb(1, 1, 1);

const CHART_RGB: RGB[] = [
  rgb(0.31, 0.27, 0.9),
  rgb(0.05, 0.58, 0.53),
  rgb(0.49, 0.23, 0.93),
  rgb(0.85, 0.47, 0.02),
  rgb(0.15, 0.39, 0.92),
  rgb(0.02, 0.59, 0.41),
  rgb(0.86, 0.15, 0.15),
  rgb(0.28, 0.33, 0.41),
];

/**
 * Normalizuje znaki specjalne/emoji, których może nie mieć LiberationSans,
 * zachowując w 100% polskie znaki diakrytyczne (ą ć ę ł ń ó ś ź ż).
 */
export function sanitizePdfText(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '—';
  return String(raw)
    .replace(/\r\n|\r/g, '\n')
    .replace(/\t/g, ' ')
    .replace(/→/g, '->')
    .replace(/↔/g, '<->')
    .replace(/✓|✔|✅/g, 'OK')
    .replace(/✗|✘|❌/g, 'X')
    .replace(/⚠/g, '!')
    .replace(/[„”«»]/g, '"')
    .replace(/[’‘]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/\u00a0/g, ' ')
    .replace(/[\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/[\u2600-\u27BF]/g, '')
    .trim();
}

function formatPlnValue(val: number): string {
  return `${val.toLocaleString('pl-PL', {
    minimumFractionDigits: Number.isInteger(val) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const clean = sanitizePdfText(text);
  if (!clean) return [''];
  const paragraphs = clean.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

function truncateToWidth(text: string, font: PDFFont, size: number, maxWidth: number): string {
  const clean = sanitizePdfText(text);
  if (font.widthOfTextAtSize(clean, size) <= maxWidth) return clean;
  let out = clean;
  while (out.length > 1 && font.widthOfTextAtSize(`${out}...`, size) > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}...`;
}

function loadFontBytes(fileName: string): Uint8Array {
  const safeName = path.basename(fileName);
  const candidates = [
    path.join(/*turbopackIgnore: true*/ process.cwd(), 'public', 'fonts', safeName),
    path.join(/*turbopackIgnore: true*/ process.cwd(), 'node_modules', 'pdfjs-dist', 'standard_fonts', safeName),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return new Uint8Array(fs.readFileSync(p));
    }
  }
  throw new Error(`Nie znaleziono czcionki PDF: ${fileName}`);
}

export async function generateExecutiveReportPdfBytes(
  report: GeneratedExecutiveReport
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit as unknown as Parameters<PDFDocument['registerFontkit']>[0]);

  const regularFont = await pdfDoc.embedFont(loadFontBytes('LiberationSans-Regular.ttf'), {
    subset: true,
  });
  const boldFont = await pdfDoc.embedFont(loadFontBytes('LiberationSans-Bold.ttf'), {
    subset: true,
  });

  pdfDoc.setTitle(sanitizePdfText(report.title));
  pdfDoc.setAuthor('PESAM / QDLATY OS');
  pdfDoc.setCreator('PESAM Agent Raportowiec');

  let page: PDFPage = pdfDoc.addPage([PAGE_W, PAGE_H]);
  let cursorY = PAGE_H - MARGIN_TOP;

  const ensureSpace = (needed: number) => {
    if (cursorY - needed < MARGIN_BOTTOM) {
      page = pdfDoc.addPage([PAGE_W, PAGE_H]);
      cursorY = PAGE_H - MARGIN_TOP;
    }
  };

  // --- NAGŁÓWEK RAPORTU ---
  const titleLines = wrapText(report.title, boldFont, 15, CONTENT_W - 28);
  const subParts = [
    report.subtitle ? sanitizePdfText(report.subtitle) : '',
    report.monthKey ? `Okres: ${report.monthKey}` : '',
    report.schemaName ? `Schemat: ${sanitizePdfText(report.schemaName)}` : '',
    `Wygenerowano: ${new Date(report.generatedAtIso).toLocaleString('pl-PL')}`,
  ].filter(Boolean);
  const subLines = wrapText(subParts.join(' · '), regularFont, 8.2, CONTENT_W - 28);
  const adHocLines = report.adHocPrompt
    ? wrapText(`Pytanie ad-hoc: "${sanitizePdfText(report.adHocPrompt)}"`, boldFont, 8.5, CONTENT_W - 28)
    : [];

  const headerH =
    18 +
    14 +
    titleLines.length * 18 +
    4 +
    subLines.length * 11 +
    (adHocLines.length > 0 ? 8 + adHocLines.length * 11 : 0) +
    14;

  page.drawRectangle({
    x: MARGIN_X,
    y: cursorY - headerH,
    width: CONTENT_W,
    height: headerH,
    color: COLOR_DARK,
  });
  page.drawRectangle({
    x: MARGIN_X,
    y: cursorY - 4,
    width: CONTENT_W,
    height: 4,
    color: COLOR_INDIGO,
  });

  let hy = cursorY - 18;
  page.drawText(
    sanitizePdfText(`PESAM / QDLATY OS  ·  AGENT RAPORTOWIEC  ·  ${report.modelUsed.toUpperCase()}`),
    { x: MARGIN_X + 14, y: hy, size: 7.5, font: boldFont, color: rgb(0.75, 0.78, 0.98) }
  );
  hy -= 18;

  for (const line of titleLines) {
    page.drawText(line, { x: MARGIN_X + 14, y: hy, size: 14.5, font: boldFont, color: COLOR_WHITE });
    hy -= 18;
  }
  hy -= 2;
  for (const line of subLines) {
    page.drawText(line, { x: MARGIN_X + 14, y: hy, size: 8.2, font: regularFont, color: rgb(0.8, 0.84, 0.9) });
    hy -= 11;
  }
  if (adHocLines.length > 0) {
    hy -= 5;
    for (const line of adHocLines) {
      page.drawText(line, { x: MARGIN_X + 14, y: hy, size: 8.5, font: boldFont, color: rgb(0.99, 0.84, 0.45) });
      hy -= 11;
    }
  }

  cursorY -= headerH + 14;

  // --- BLOKI RAPORTU ---
  const renderSectionTitle = (title: string, subtitle?: string) => {
    const subH = subtitle ? 12 : 0;
    ensureSpace(26 + subH);
    page.drawText(sanitizePdfText(title), {
      x: MARGIN_X,
      y: cursorY - 10,
      size: 10.5,
      font: boldFont,
      color: COLOR_DARK,
    });
    cursorY -= 14;
    if (subtitle) {
      page.drawText(sanitizePdfText(subtitle), {
        x: MARGIN_X,
        y: cursorY - 8,
        size: 7.8,
        font: regularFont,
        color: COLOR_SLATE,
      });
      cursorY -= 12;
    }
    page.drawLine({
      start: { x: MARGIN_X, y: cursorY + 1 },
      end: { x: MARGIN_X + CONTENT_W, y: cursorY + 1 },
      thickness: 0.6,
      color: COLOR_BORDER,
    });
    cursorY -= 8;
  };

  for (const block of report.blocks as ExecutiveReportBlock[]) {
    if (block.type === 'KPI_GRID') {
      const items = block.items ?? [];
      if (items.length === 0) continue;
      if (block.title) renderSectionTitle(block.title);

      const perRow = Math.min(items.length, 5);
      const gap = 7;
      const cardW = (CONTENT_W - gap * (perRow - 1)) / perRow;
      const cardH = 48;

      for (let i = 0; i < items.length; i += perRow) {
        ensureSpace(cardH + 12);
        const rowItems = items.slice(i, i + perRow);
        rowItems.forEach((item, idx) => {
          const x = MARGIN_X + idx * (cardW + gap);
          const bg =
            item.tone === 'emerald'
              ? rgb(0.93, 0.99, 0.96)
              : item.tone === 'rose'
                ? rgb(1, 0.95, 0.96)
                : item.tone === 'amber'
                  ? rgb(1, 0.98, 0.92)
                  : item.tone === 'indigo'
                    ? rgb(0.93, 0.95, 1)
                    : COLOR_BG_LIGHT;
          const border =
            item.tone === 'emerald'
              ? rgb(0.65, 0.9, 0.78)
              : item.tone === 'rose'
                ? rgb(0.96, 0.72, 0.77)
                : item.tone === 'amber'
                  ? rgb(0.96, 0.82, 0.56)
                  : item.tone === 'indigo'
                    ? rgb(0.75, 0.79, 0.97)
                    : COLOR_BORDER;

          page.drawRectangle({
            x,
            y: cursorY - cardH,
            width: cardW,
            height: cardH,
            color: bg,
            borderColor: border,
            borderWidth: 0.75,
          });

          page.drawText(truncateToWidth(item.label.toUpperCase(), boldFont, 6.2, cardW - 10), {
            x: x + 6,
            y: cursorY - 12,
            size: 6.2,
            font: boldFont,
            color: COLOR_SLATE,
          });
          page.drawText(truncateToWidth(item.value, boldFont, 10, cardW - 10), {
            x: x + 6,
            y: cursorY - 28,
            size: 10,
            font: boldFont,
            color: COLOR_DARK,
          });
          if (item.sublabel) {
            page.drawText(truncateToWidth(item.sublabel, regularFont, 6.6, cardW - 10), {
              x: x + 6,
              y: cursorY - 40,
              size: 6.6,
              font: regularFont,
              color: COLOR_SLATE,
            });
          }
        });
        cursorY -= cardH + 10;
      }
      cursorY -= 4;
      continue;
    }

    if (block.type === 'NARRATIVE') {
      renderSectionTitle(block.title);
      const summaryLines = wrapText(block.summary, regularFont, 9, CONTENT_W - 16);
      ensureSpace(summaryLines.length * 13 + 12);
      for (const line of summaryLines) {
        page.drawText(line, { x: MARGIN_X + 2, y: cursorY - 9, size: 9, font: regularFont, color: COLOR_TEXT });
        cursorY -= 12.5;
      }
      cursorY -= 4;

      if (block.bullets && block.bullets.length > 0) {
        for (const bullet of block.bullets) {
          const bLines = wrapText(`• ${bullet}`, regularFont, 8.6, CONTENT_W - 18);
          ensureSpace(bLines.length * 12 + 4);
          for (const bl of bLines) {
            page.drawText(bl, { x: MARGIN_X + 10, y: cursorY - 8.5, size: 8.6, font: regularFont, color: COLOR_TEXT });
            cursorY -= 11.5;
          }
          cursorY -= 1.5;
        }
        cursorY -= 4;
      }

      if (block.recommendation) {
        const recLines = wrapText(`Rekomendacja: ${block.recommendation}`, boldFont, 8.6, CONTENT_W - 22);
        const boxH = recLines.length * 12 + 12;
        ensureSpace(boxH + 10);
        page.drawRectangle({
          x: MARGIN_X,
          y: cursorY - boxH,
          width: CONTENT_W,
          height: boxH,
          color: rgb(0.93, 0.95, 1),
          borderColor: rgb(0.65, 0.7, 0.95),
          borderWidth: 0.75,
        });
        let ry = cursorY - 14;
        for (const rl of recLines) {
          page.drawText(rl, { x: MARGIN_X + 10, y: ry, size: 8.6, font: boldFont, color: COLOR_INDIGO });
          ry -= 12;
        }
        cursorY -= boxH + 12;
      } else {
        cursorY -= 6;
      }
      continue;
    }

    if (block.type === 'CALLOUT_ALERT') {
      const bg =
        block.severity === 'CRITICAL'
          ? rgb(1, 0.95, 0.96)
          : block.severity === 'WARNING'
            ? rgb(1, 0.98, 0.92)
            : block.severity === 'SUCCESS'
              ? rgb(0.93, 0.99, 0.96)
              : rgb(0.94, 0.97, 1);
      const accent =
        block.severity === 'CRITICAL'
          ? COLOR_ROSE
          : block.severity === 'WARNING'
            ? COLOR_AMBER
            : block.severity === 'SUCCESS'
              ? COLOR_EMERALD
              : COLOR_INDIGO;

      const msgLines = wrapText(block.message, regularFont, 8.5, CONTENT_W - 24);
      const evLine = block.evidenceDocs?.length
        ? `Dokumenty: ${block.evidenceDocs.slice(0, 10).join(', ')}`
        : '';
      const boxH = 20 + msgLines.length * 11.5 + (evLine ? 12 : 0) + 8;
      ensureSpace(boxH + 10);

      page.drawRectangle({
        x: MARGIN_X,
        y: cursorY - boxH,
        width: CONTENT_W,
        height: boxH,
        color: bg,
        borderColor: accent,
        borderWidth: 0.75,
      });
      page.drawRectangle({
        x: MARGIN_X,
        y: cursorY - boxH,
        width: 4,
        height: boxH,
        color: accent,
      });
      page.drawText(sanitizePdfText(block.title), {
        x: MARGIN_X + 12,
        y: cursorY - 14,
        size: 9,
        font: boldFont,
        color: accent,
      });
      let my = cursorY - 27;
      for (const ml of msgLines) {
        page.drawText(ml, { x: MARGIN_X + 12, y: my, size: 8.5, font: regularFont, color: COLOR_TEXT });
        my -= 11.5;
      }
      if (evLine) {
        page.drawText(truncateToWidth(evLine, boldFont, 7.5, CONTENT_W - 24), {
          x: MARGIN_X + 12,
          y: my - 1,
          size: 7.5,
          font: boldFont,
          color: COLOR_SLATE,
        });
      }
      cursorY -= boxH + 12;
      continue;
    }

    if (block.type === 'CHECKLIST_AUDIT') {
      renderSectionTitle(block.title);
      for (const item of block.items) {
        const dLines = wrapText(item.detail, regularFont, 8, CONTENT_W - 92);
        const evText = item.evidenceDocs?.length
          ? `Dowody: ${item.evidenceDocs.slice(0, 8).join(', ')}`
          : '';
        const rowH = 16 + dLines.length * 10.5 + (evText ? 11 : 0) + 6;
        ensureSpace(rowH + 4);

        page.drawRectangle({
          x: MARGIN_X,
          y: cursorY - rowH,
          width: CONTENT_W,
          height: rowH,
          color: COLOR_WHITE,
          borderColor: COLOR_BORDER,
          borderWidth: 0.5,
        });
        page.drawText(truncateToWidth(item.label, boldFont, 8.6, CONTENT_W - 92), {
          x: MARGIN_X + 8,
          y: cursorY - 12,
          size: 8.6,
          font: boldFont,
          color: COLOR_DARK,
        });

        const badgeColor =
          item.status === 'PASS'
            ? COLOR_EMERALD
            : item.status === 'FAIL'
              ? COLOR_ROSE
              : item.status === 'WARN'
                ? COLOR_AMBER
                : COLOR_SLATE;
        const badgeTxt =
          item.status === 'PASS'
            ? 'OK'
            : item.status === 'FAIL'
              ? 'BRAK'
              : item.status === 'WARN'
                ? 'UWAGA'
                : 'INFO';
        page.drawRectangle({
          x: MARGIN_X + CONTENT_W - 62,
          y: cursorY - 17,
          width: 54,
          height: 13,
          color: badgeColor,
        });
        const tw = boldFont.widthOfTextAtSize(badgeTxt, 7);
        page.drawText(badgeTxt, {
          x: MARGIN_X + CONTENT_W - 62 + (54 - tw) / 2,
          y: cursorY - 13,
          size: 7,
          font: boldFont,
          color: COLOR_WHITE,
        });

        let dy = cursorY - 23;
        for (const dl of dLines) {
          page.drawText(dl, { x: MARGIN_X + 8, y: dy, size: 8, font: regularFont, color: COLOR_TEXT });
          dy -= 10.5;
        }
        if (evText) {
          page.drawText(truncateToWidth(evText, boldFont, 7.2, CONTENT_W - 20), {
            x: MARGIN_X + 8,
            y: dy,
            size: 7.2,
            font: boldFont,
            color: COLOR_SLATE,
          });
        }
        cursorY -= rowH + 4;
      }
      cursorY -= 8;
      continue;
    }

    if (block.type === 'BAR_CHART') {
      renderSectionTitle(block.title, block.subtitle);
      const data = block.data ?? [];
      if (data.length === 0) continue;
      const maxVal = Math.max(
        1,
        ...data.map((d) => Math.max(Number(d.value || 0), Number(d.secondaryValue || 0)))
      );
      const labelW = 155;
      const valueW = 92;
      const barAreaW = CONTENT_W - labelW - valueW - 14;
      const hasSecondary = data.some((d) => typeof d.secondaryValue === 'number');
      const unit = sanitizePdfText(block.valueUnit || 'zl');

      for (const d of data) {
        const rowH = hasSecondary ? 26 : 19;
        ensureSpace(rowH + 6);

        page.drawText(truncateToWidth(d.label, regularFont, 7.8, labelW - 6), {
          x: MARGIN_X,
          y: cursorY - 11,
          size: 7.8,
          font: regularFont,
          color: COLOR_TEXT,
        });

        const barX = MARGIN_X + labelW;
        const w1 = Math.max(2, (Math.max(0, Number(d.value || 0)) / maxVal) * barAreaW);
        page.drawRectangle({
          x: barX,
          y: cursorY - 13,
          width: barAreaW,
          height: 8,
          color: rgb(0.94, 0.95, 0.98),
        });
        page.drawRectangle({
          x: barX,
          y: cursorY - 13,
          width: w1,
          height: 8,
          color: COLOR_INDIGO,
        });
        const v1Text = `${formatPlnValue(Number(d.value || 0))} ${unit}`;
        const v1W = boldFont.widthOfTextAtSize(v1Text, 7.6);
        page.drawText(v1Text, {
          x: MARGIN_X + CONTENT_W - v1W,
          y: cursorY - 12,
          size: 7.6,
          font: boldFont,
          color: COLOR_DARK,
        });

        if (hasSecondary && typeof d.secondaryValue === 'number') {
          const w2 = Math.max(2, (Math.max(0, d.secondaryValue) / maxVal) * barAreaW);
          page.drawRectangle({
            x: barX,
            y: cursorY - 22,
            width: w2,
            height: 6,
            color: COLOR_TEAL,
          });
          const v2Text = `${d.secondaryLabel ? `${sanitizePdfText(d.secondaryLabel)}: ` : ''}${formatPlnValue(d.secondaryValue)}`;
          page.drawText(truncateToWidth(v2Text, regularFont, 6.4, valueW), {
            x: MARGIN_X + CONTENT_W - valueW,
            y: cursorY - 21,
            size: 6.4,
            font: regularFont,
            color: COLOR_TEAL,
          });
        }

        cursorY -= rowH;
      }
      cursorY -= 10;
      continue;
    }

    if (block.type === 'PIE_CHART') {
      renderSectionTitle(block.title, block.subtitle);
      const data = block.data ?? [];
      if (data.length === 0) continue;
      const total = data.reduce((s, d) => s + Math.max(0, Number(d.value || 0)), 0) || 1;
      const unit = sanitizePdfText(block.valueUnit || 'zl');

      ensureSpace(28);
      let sx = MARGIN_X;
      data.forEach((d, idx) => {
        const share = Math.max(0, Number(d.value || 0)) / total;
        const sw = Math.max(1, share * CONTENT_W);
        page.drawRectangle({
          x: sx,
          y: cursorY - 16,
          width: sw,
          height: 16,
          color: CHART_RGB[idx % CHART_RGB.length],
        });
        sx += sw;
      });
      cursorY -= 26;

      data.forEach((d, idx) => {
        ensureSpace(14);
        const pct = Math.round((Math.max(0, Number(d.value || 0)) / total) * 100);
        page.drawRectangle({
          x: MARGIN_X,
          y: cursorY - 9,
          width: 8,
          height: 8,
          color: CHART_RGB[idx % CHART_RGB.length],
        });
        page.drawText(truncateToWidth(d.label, regularFont, 8, CONTENT_W - 140), {
          x: MARGIN_X + 14,
          y: cursorY - 8.5,
          size: 8,
          font: regularFont,
          color: COLOR_TEXT,
        });
        const rt = `${formatPlnValue(Number(d.value || 0))} ${unit} (${pct}%)`;
        const rtw = boldFont.widthOfTextAtSize(rt, 7.8);
        page.drawText(rt, {
          x: MARGIN_X + CONTENT_W - rtw,
          y: cursorY - 8.5,
          size: 7.8,
          font: boldFont,
          color: COLOR_DARK,
        });
        cursorY -= 14;
      });
      cursorY -= 8;
      continue;
    }

    if (block.type === 'DATA_TABLE') {
      renderSectionTitle(block.title, block.subtitle);
      const cols = block.columns ?? [];
      const rows = block.rows ?? [];
      if (cols.length === 0) continue;

      const colW = CONTENT_W / cols.length;
      const drawTableHeader = () => {
        ensureSpace(24);
        page.drawRectangle({
          x: MARGIN_X,
          y: cursorY - 18,
          width: CONTENT_W,
          height: 18,
          color: rgb(0.92, 0.94, 0.97),
          borderColor: COLOR_BORDER,
          borderWidth: 0.5,
        });
        cols.forEach((col, cIdx) => {
          const cx = MARGIN_X + cIdx * colW;
          const label = truncateToWidth(col.label, boldFont, 7.2, colW - 8);
          const lw = boldFont.widthOfTextAtSize(label, 7.2);
          const tx =
            col.align === 'right'
              ? cx + colW - lw - 4
              : col.align === 'center'
                ? cx + (colW - lw) / 2
                : cx + 4;
          page.drawText(label, { x: tx, y: cursorY - 12, size: 7.2, font: boldFont, color: COLOR_DARK });
        });
        cursorY -= 18;
      };

      drawTableHeader();

      rows.forEach((row, rIdx) => {
        const rowH = 16;
        if (cursorY - rowH < MARGIN_BOTTOM) {
          page = pdfDoc.addPage([PAGE_W, PAGE_H]);
          cursorY = PAGE_H - MARGIN_TOP;
          drawTableHeader();
        }
        if (rIdx % 2 === 1) {
          page.drawRectangle({
            x: MARGIN_X,
            y: cursorY - rowH,
            width: CONTENT_W,
            height: rowH,
            color: COLOR_BG_LIGHT,
          });
        }
        page.drawLine({
          start: { x: MARGIN_X, y: cursorY - rowH },
          end: { x: MARGIN_X + CONTENT_W, y: cursorY - rowH },
          thickness: 0.35,
          color: COLOR_BORDER,
        });

        cols.forEach((col, cIdx) => {
          const rawVal = row[col.key];
          const formatted =
            typeof rawVal === 'number' ? formatPlnValue(rawVal) : sanitizePdfText(rawVal);
          const cx = MARGIN_X + cIdx * colW;
          const txt = truncateToWidth(formatted, regularFont, 7.2, colW - 8);
          const tw = regularFont.widthOfTextAtSize(txt, 7.2);
          const tx =
            col.align === 'right'
              ? cx + colW - tw - 4
              : col.align === 'center'
                ? cx + (colW - tw) / 2
                : cx + 4;
          page.drawText(txt, { x: tx, y: cursorY - 11.5, size: 7.2, font: regularFont, color: COLOR_TEXT });
        });
        cursorY -= rowH;
      });
      cursorY -= 12;
    }
  }

  // --- BLOK PODPISU ---
  ensureSpace(58);
  cursorY -= 8;
  page.drawLine({
    start: { x: MARGIN_X, y: cursorY },
    end: { x: MARGIN_X + CONTENT_W, y: cursorY },
    thickness: 0.6,
    color: COLOR_BORDER,
  });
  cursorY -= 22;
  page.drawText('Podpis / Pieczatka Dyrektora:', {
    x: MARGIN_X,
    y: cursorY,
    size: 8,
    font: boldFont,
    color: COLOR_SLATE,
  });
  page.drawText('Podpis / Pieczatka Prezesa:', {
    x: MARGIN_X + CONTENT_W / 2 + 12,
    y: cursorY,
    size: 8,
    font: boldFont,
    color: COLOR_SLATE,
  });
  cursorY -= 24;
  page.drawLine({
    start: { x: MARGIN_X, y: cursorY },
    end: { x: MARGIN_X + CONTENT_W / 2 - 20, y: cursorY },
    thickness: 0.6,
    color: COLOR_SLATE,
  });
  page.drawLine({
    start: { x: MARGIN_X + CONTENT_W / 2 + 12, y: cursorY },
    end: { x: MARGIN_X + CONTENT_W, y: cursorY },
    thickness: 0.6,
    color: COLOR_SLATE,
  });

  // --- STOPKI NA WSZYSTKICH STRONACH ---
  const allPages = pdfDoc.getPages();
  allPages.forEach((p, idx) => {
    const footerLeft = sanitizePdfText(
      `PESAM / QDLATY OS  ·  ${report.id}  ·  Dokument wygenerowany elektronicznie`
    );
    const footerRight = `Strona ${idx + 1} / ${allPages.length}`;
    p.drawLine({
      start: { x: MARGIN_X, y: 28 },
      end: { x: MARGIN_X + CONTENT_W, y: 28 },
      thickness: 0.5,
      color: COLOR_BORDER,
    });
    p.drawText(footerLeft, { x: MARGIN_X, y: 17, size: 7, font: regularFont, color: COLOR_SLATE });
    const rw = boldFont.widthOfTextAtSize(footerRight, 7);
    p.drawText(footerRight, {
      x: MARGIN_X + CONTENT_W - rw,
      y: 17,
      size: 7,
      font: boldFont,
      color: COLOR_SLATE,
    });
  });

  return pdfDoc.save();
}
