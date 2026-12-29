import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canWrapImageInPdfForLayoutParser,
  parseDocumentLayoutBlocks,
  wrapImageInSinglePagePdf,
  type LayoutBlockLike,
} from './layoutBlocksExtractor';

const REAL_WZT_330_BLOCKS: LayoutBlockLike[] = [
  {
    blockId: '1',
    textBlock: {
      text: 'Sprzedawca:',
      type: 'heading-3',
      blocks: [
        {
          blockId: '2',
          textBlock: {
            text: 'PRZEDSIĘBIORSTWO HANDLOWO USŁUGOWE CMB DĘBICA SP. Z O.O. ul. Drogowców 1 39-200 Dębica NIP: 8722410651 Numer rejestrowy BDO: 000136347 tel: 14 63 96 116',
            type: 'paragraph',
          },
          pageSpan: { pageStart: 1, pageEnd: 1 },
        },
      ],
    },
    pageSpan: { pageStart: 1, pageEnd: 1 },
  },
  {
    blockId: '3',
    textBlock: {
      text: 'Wydanie zewnętrzne',
      type: 'heading-1',
      blocks: [
        {
          blockId: '4',
          textBlock: {
            text: 'Numer dokumentu: WZT/330/11/2026/DE',
            type: 'heading-2',
            blocks: [
              {
                blockId: '5',
                textBlock: {
                  text: 'Data wystawienia: 2026-11-06 Data wydania: 2026-11-06 Magazyn: DĘBICA',
                  type: 'paragraph',
                },
                pageSpan: { pageStart: 1, pageEnd: 1 },
              },
              {
                blockId: '6',
                textBlock: {
                  text: 'Nabywca:',
                  type: 'heading-3',
                  blocks: [
                    {
                      blockId: '7',
                      textBlock: {
                        text: 'PESAM SPÓŁKA Z OGRANICZONĄ ODPOWIEDZIALNOŚCIĄ SPÓŁKA KOMANDYTOWA ul. Tuwima 2 39-200 Dębica Polska NIP: 8720004013 Opis: Ryglice',
                        type: 'paragraph',
                      },
                      pageSpan: { pageStart: 1, pageEnd: 1 },
                    },
                    {
                      blockId: '8',
                      tableBlock: {
                        headerRows: [
                          {
                            cells: [
                              { blocks: [{ blockId: '9', textBlock: { text: 'Lp.', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '10', textBlock: { text: 'Nazwa towaru/usługi', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '11', textBlock: { text: 'PKWiU', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '12', textBlock: { text: 'Ilość', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '13', textBlock: { text: 'j.m.', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '14', textBlock: { text: 'Cena netto', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '15', textBlock: { text: 'VAT', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '16', textBlock: { text: 'Wartość netto', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                            ],
                          },
                        ],
                        bodyRows: [
                          {
                            cells: [
                              { blocks: [{ blockId: '17', textBlock: { text: '1.', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '18', textBlock: { text: 'PAPA PODKŁADOWA NEXLER PYE G40 MEDIUM (G200 S40) /7,5m/', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '19', textBlock: { text: '7,5', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '20', textBlock: { text: 'mkw', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '21', textBlock: { text: '19,39', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '22', textBlock: { text: '23%', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '23', textBlock: { text: '145,43', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                            ],
                          },
                        ],
                      },
                      pageSpan: { pageStart: 1, pageEnd: 1 },
                    },
                    {
                      blockId: '24',
                      tableBlock: {
                        headerRows: [
                          {
                            cells: [
                              { rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '25', textBlock: { text: 'VAT', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '26', textBlock: { text: 'Wartość netto', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '27', textBlock: { text: 'Kwota VAT', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '28', textBlock: { text: 'Wartość brutto', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                            ],
                          },
                        ],
                        bodyRows: [
                          {
                            cells: [
                              { blocks: [{ blockId: '29', textBlock: { text: 'W tym:', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '30', textBlock: { text: '23%', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '31', textBlock: { text: '145,43', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '32', textBlock: { text: '33,45', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '33', textBlock: { text: '178,88', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                            ],
                          },
                          {
                            cells: [
                              { blocks: [{ blockId: '34', textBlock: { text: 'Suma:', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '35', textBlock: { text: '145,43', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '36', textBlock: { text: '33,45', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                              { blocks: [{ blockId: '37', textBlock: { text: '178,88', type: 'paragraph' } }], rowSpan: 1, colSpan: 1 },
                            ],
                          },
                        ],
                      },
                      pageSpan: { pageStart: 1, pageEnd: 1 },
                    },
                    {
                      blockId: '38',
                      textBlock: {
                        text: 'Olga Stempniak Podpis osoby uprawnionej do wydania towaru Data wydania towaru Podpis osoby uprawnionej do odbioru towaru',
                        type: 'paragraph',
                      },
                      pageSpan: { pageStart: 1, pageEnd: 1 },
                    },
                  ],
                },
                pageSpan: { pageStart: 1, pageEnd: 1 },
              },
            ],
          },
          pageSpan: { pageStart: 1, pageEnd: 1 },
        },
      ],
    },
    pageSpan: { pageStart: 1, pageEnd: 1 },
  },
];

test('parseDocumentLayoutBlocks extracts WZT/330/11/2026/DE preserving empty PKWiU cell and separating VAT summary', () => {
  const parsed = parseDocumentLayoutBlocks(REAL_WZT_330_BLOCKS, {
    fallbackFileName: 'Skan_20261229-1127.pdf',
  });

  assert.equal(parsed.rawTitleHeader, 'Wydanie zewnętrzne');
  assert.equal(parsed.documentNumberCandidate, 'WZT/330/11/2026/DE');
  assert.equal(parsed.sellerNip, '8722410651');
  assert.equal(parsed.buyerNip, '8720004013');
  assert.deepEqual(parsed.primaryRawHeaders, [
    'Lp.',
    'Nazwa towaru/usługi',
    'PKWiU',
    'Ilość',
    'j.m.',
    'Cena netto',
    'VAT',
    'Wartość netto',
  ]);

  assert.equal(parsed.itemsTables.length, 1);
  assert.equal(parsed.vatSummaryTables.length, 1);
  assert.equal(parsed.primaryItemsTable?.rows.length, 1);

  const row0 = parsed.primaryItemsTable!.rows[0];
  assert.equal(row0.length, 8);
  assert.equal(row0[2], '');
  assert.equal(row0[3], '7,5');
  assert.equal(row0[5], '19,39');
  assert.equal(row0[7], '145,43');

  assert.ok(parsed.structuredPromptContext.includes('[1. NAGŁÓWEK I STRONY TRANSAKCJI]'));
  assert.ok(parsed.structuredPromptContext.includes('[2. GŁÓWNA TABELA POZYCJI]'));
  assert.ok(parsed.structuredPromptContext.includes('[3. TABELA PODSUMOWANIA VAT]'));
  assert.ok(parsed.structuredPromptContext.includes('[4. STOPKA, UWAGI I PODPISY]'));
  assert.ok(parsed.markdown.includes('Opis: Ryglice'));
  assert.ok(parsed.postTableNotes.some((n) => n.includes('Olga Stempniak')));
});

test('canWrapImageInPdfForLayoutParser validates magic bytes and wrapImageInSinglePagePdf produces valid PDF', async () => {
  // Minimal valid 1x1 transparent PNG
  const tinyPngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const pngBytes = Buffer.from(tinyPngBase64, 'base64');

  assert.equal(canWrapImageInPdfForLayoutParser('scan.png', 'image/png', pngBytes), 'png');
  assert.equal(
    canWrapImageInPdfForLayoutParser('fake.jpg', 'image/jpeg', Buffer.from('RIFF....WEBP')),
    null
  );
  assert.equal(
    canWrapImageInPdfForLayoutParser('scan.webp', 'image/webp', Buffer.from('RIFF....WEBP')),
    null
  );

  const wrappedBase64 = await wrapImageInSinglePagePdf(tinyPngBase64, 'png');
  const pdfHeader = Buffer.from(wrappedBase64, 'base64').subarray(0, 5).toString('ascii');
  assert.equal(pdfHeader, '%PDF-');
});
