import assert from 'node:assert/strict';
import test from 'node:test';
import { PDFDocument } from 'pdf-lib';
import { generateExecutiveReportPdfBytes, sanitizePdfText } from './executiveReportPdf';
import type { GeneratedExecutiveReport } from './types';

test('sanitizePdfText preserves Polish diacritics and replaces unsupported symbols/emojis', () => {
  const input = '✅ Żółta gęś → ą ć ę ł ń ó ś ź ż ↔ „raport”';
  const out = sanitizePdfText(input);
  assert.ok(out.includes('Żółta gęś'));
  assert.ok(out.includes('ą ć ę ł ń ó ś ź ż'));
  assert.ok(out.includes('->'));
  assert.ok(out.includes('<->'));
  assert.ok(!out.includes('✅'));
});

test('generateExecutiveReportPdfBytes builds valid multi-page A4 PDF with all block types', async () => {
  const report: GeneratedExecutiveReport = {
    id: 'exec_test_pdf',
    generatedAtIso: '2026-12-20T00:20:00.000Z',
    modelUsed: 'gemini-4-hydrogen',
    title: 'Raport Zarządczy — Budowa MAGAZYN (grudzień)',
    subtitle: 'Okres: 2026-12 · Sprawdzenie podpisów i materiałów',
    monthKey: '2026-12',
    siteNames: ['MAGAZYN'],
    reportIds: ['sr_1'],
    schemaName: 'Standardowy Raport Zarządczy',
    adHocPrompt: 'Sprawdź czy budowa zamawiała regipsy i płyty g-k',
    blocks: [
      {
        id: 'b1',
        type: 'KPI_GRID',
        items: [
          { label: 'Suma FV netto', value: '90,30 zł', tone: 'indigo' },
          { label: 'WZ netto', value: '90,30 zł', tone: 'neutral' },
          { label: 'Rabaty', value: '0,00 zł', tone: 'emerald' },
          { label: 'Podpisane FV', value: '1 / 1 (100%)', tone: 'emerald' },
          { label: 'Alerty', value: '0', tone: 'emerald' },
        ],
      },
      {
        id: 'b2',
        type: 'NARRATIVE',
        title: 'Podsumowanie zarządcze',
        summary: 'Wszystkie faktury i dokumenty WZ są podpisane oraz zgodne kwotowo (ą ć ę ł ń ó ś ź ż).',
        bullets: ['Brak rozbieżności cenowych.', 'Dostawca: Ogrodnik Ruciak i Wspólnicy Sp.J.'],
        recommendation: 'Zatwierdzić rozliczenie i przekazać do płatności.',
      },
      {
        id: 'b3',
        type: 'CHECKLIST_AUDIT',
        title: 'Kontrola podpisów',
        items: [
          {
            label: 'Podpisy na fakturach',
            status: 'PASS',
            detail: 'Podpisano 1 z 1 faktur (100%).',
            evidenceDocs: ['FA/3063/2026/D'],
          },
          {
            label: 'Braki WZ',
            status: 'WARN',
            detail: 'Przykładowa uwaga testowa.',
          },
        ],
      },
      {
        id: 'b4',
        type: 'BAR_CHART',
        title: 'Koszty netto wg dostawców',
        valueUnit: 'zł',
        data: [
          { label: 'Ogrodnik Ruciak', value: 90.3, secondaryValue: 90.3, secondaryLabel: 'WZ' },
          { label: 'Hurtownia Żółta Gęś', value: 140.5 },
        ],
      },
      {
        id: 'b5',
        type: 'PIE_CHART',
        title: 'Udział kategorii materiałów',
        valueUnit: 'zł',
        data: [
          { label: 'Chlorek magnezu', value: 61.72 },
          { label: 'Rękawice i inne', value: 28.58 },
        ],
      },
      {
        id: 'b6',
        type: 'CALLOUT_ALERT',
        title: 'Pobieracz: regipsy',
        severity: 'INFO',
        message: 'Nie znaleziono zakupów regipsów dla budowy MAGAZYN w grudniu 2026.',
        evidenceDocs: ['WZP/1646/2026/D'],
      },
      {
        id: 'b7',
        type: 'DATA_TABLE',
        title: 'Szczegółowa tabela pozycji (test wielostronicowości)',
        columns: [
          { key: 'lp', label: 'Lp', align: 'center' },
          { key: 'name', label: 'Nazwa materiału', align: 'left' },
          { key: 'qty', label: 'Ilość', align: 'right' },
          { key: 'net', label: 'Netto (zł)', align: 'right' },
        ],
        rows: Array.from({ length: 45 }, (_, i) => ({
          lp: i + 1,
          name: `Płyta budowlana testowa #${i + 1} (łódź, gęś, źródło)`,
          qty: `${i + 2} szt.`,
          net: Number(((i + 1) * 12.34).toFixed(2)),
        })),
      },
    ],
    agentTrace: [],
  };

  const bytes = await generateExecutiveReportPdfBytes(report);
  const magic = Buffer.from(bytes.slice(0, 5)).toString('ascii');
  assert.equal(magic, '%PDF-');

  const reloaded = await PDFDocument.load(bytes);
  assert.ok(reloaded.getPageCount() >= 2, `Expected multi-page PDF, got ${reloaded.getPageCount()}`);
});
