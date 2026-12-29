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

test('parseDocumentLayoutBlocks classifies 5-table Comarch Optima invoice (FA/350/11/2026/DE) and recovers bodyRows[0] header', () => {
  const blocks: LayoutBlockLike[] = [
    {
      blockId: '1',
      textBlock: {
        text: 'Sprzedawca: PRZEDSIĘBIORSTWO HANDLOWO USŁUGOWE CMB DĘBICA SP. Z O.O. NIP: 8722410651',
        type: 'paragraph',
      },
      pageSpan: { pageStart: 1, pageEnd: 1 },
    },
    {
      blockId: '2',
      textBlock: { text: 'Faktura VAT', type: 'heading-1' },
      pageSpan: { pageStart: 1, pageEnd: 1 },
    },
    {
      blockId: '3',
      textBlock: { text: 'Numer dokumentu: FA/350/11/2026/DE', type: 'paragraph' },
      pageSpan: { pageStart: 1, pageEnd: 1 },
    },
    {
      blockId: '4',
      textBlock: {
        text: 'Nabywca: PESAM SPÓŁKA Z O.O. SP. K. NIP: 8720004013',
        type: 'paragraph',
      },
      pageSpan: { pageStart: 1, pageEnd: 1 },
    },
    // Table 1: Items table with headerRows omitted (header sits in bodyRows[0]) and merged headers
    {
      blockId: '5',
      tableBlock: {
        headerRows: [],
        bodyRows: [
          {
            cells: [
              { blocks: [{ textBlock: { text: 'Lp. Nazwa towaru/usługi' } }] },
              { blocks: [{ textBlock: { text: 'Kod CN/ PKWiU' } }] },
              { blocks: [{ textBlock: { text: 'Ilość j.m.' } }] },
              { blocks: [{ textBlock: { text: 'Cena netto' } }] },
              { blocks: [{ textBlock: { text: 'VAT' } }] },
              { blocks: [{ textBlock: { text: 'Wartość netto' } }] },
            ],
          },
          {
            cells: [
              { blocks: [{ textBlock: { text: '1. PAPA PODKŁADOWA NEXLER PYE G40 MEDIUM (G200 S40) /7,5m/' } }] },
              { blocks: [] },
              { blocks: [{ textBlock: { text: '22,5 mkw' } }] },
              { blocks: [{ textBlock: { text: '15,51' } }] },
              { blocks: [{ textBlock: { text: '23%' } }] },
              { blocks: [{ textBlock: { text: '348,98' } }] },
            ],
          },
        ],
      },
      pageSpan: { pageStart: 1, pageEnd: 1 },
    },
    // Table 2: Payment terms (AUXILIARY)
    {
      blockId: '6',
      tableBlock: {
        headerRows: [],
        bodyRows: [
          {
            cells: [
              { blocks: [{ textBlock: { text: 'Forma płatności' } }] },
              { blocks: [{ textBlock: { text: 'Termin płatności' } }] },
              { blocks: [{ textBlock: { text: 'Kwota do zapłaty' } }] },
            ],
          },
          {
            cells: [
              { blocks: [{ textBlock: { text: 'przelew' } }] },
              { blocks: [{ textBlock: { text: '17-12-2026' } }] },
              { blocks: [{ textBlock: { text: '429,25 PLN' } }] },
            ],
          },
        ],
      },
      pageSpan: { pageStart: 1, pageEnd: 1 },
    },
    // Table 3: VAT summary (VAT_SUMMARY)
    {
      blockId: '7',
      tableBlock: {
        headerRows: [
          {
            cells: [
              { blocks: [] },
              { blocks: [{ textBlock: { text: 'VAT' } }] },
              { blocks: [{ textBlock: { text: 'Wartość netto' } }] },
              { blocks: [{ textBlock: { text: 'Kwota VAT' } }] },
              { blocks: [{ textBlock: { text: 'Wartość brutto' } }] },
            ],
          },
        ],
        bodyRows: [
          {
            cells: [
              { blocks: [{ textBlock: { text: 'W tym:' } }] },
              { blocks: [{ textBlock: { text: '23%' } }] },
              { blocks: [{ textBlock: { text: '348,98' } }] },
              { blocks: [{ textBlock: { text: '80,27' } }] },
              { blocks: [{ textBlock: { text: '429,25' } }] },
            ],
          },
          {
            cells: [
              { blocks: [{ textBlock: { text: 'Suma:' } }] },
              { blocks: [] },
              { blocks: [{ textBlock: { text: '348,98' } }] },
              { blocks: [{ textBlock: { text: '80,27' } }] },
              { blocks: [{ textBlock: { text: '429,25' } }] },
            ],
          },
        ],
      },
      pageSpan: { pageStart: 1, pageEnd: 1 },
    },
    // Table 4: WZ reference list (AUXILIARY)
    {
      blockId: '8',
      tableBlock: {
        headerRows: [],
        bodyRows: [
          {
            cells: [
              { blocks: [{ textBlock: { text: 'Data' } }] },
              { blocks: [{ textBlock: { text: 'Numer dokumentu' } }] },
            ],
          },
          {
            cells: [
              { blocks: [{ textBlock: { text: '06-11-2026' } }] },
              { blocks: [{ textBlock: { text: 'WZT/330/11/2026/DE' } }] },
            ],
          },
        ],
      },
      pageSpan: { pageStart: 1, pageEnd: 1 },
    },
    // Table 5: Signatures block (AUXILIARY, no header)
    {
      blockId: '9',
      tableBlock: {
        headerRows: [],
        bodyRows: [
          {
            cells: [
              { blocks: [{ textBlock: { text: 'Dawid Starzec' } }] },
              { blocks: [] },
              { blocks: [] },
            ],
          },
          {
            cells: [
              { blocks: [{ textBlock: { text: 'Podpis osoby uprawnionej do wystawienia faktury' } }] },
              { blocks: [{ textBlock: { text: 'Data odbioru' } }] },
              { blocks: [{ textBlock: { text: 'Podpis osoby upoważnionej do odbioru faktury' } }] },
            ],
          },
        ],
      },
      pageSpan: { pageStart: 1, pageEnd: 1 },
    },
  ];

  const parsed = parseDocumentLayoutBlocks(blocks, {
    fallbackFileName: 'FA_350_11_2026_DE_Wzór_standard.PDF',
  });

  assert.equal(parsed.itemsTables.length, 1);
  assert.equal(parsed.vatSummaryTables.length, 1);
  assert.equal(parsed.auxiliaryTables.length, 3);
  assert.equal(parsed.tableCount, 5);
  assert.deepEqual(parsed.primaryRawHeaders, [
    'Lp. Nazwa towaru/usługi',
    'Kod CN/ PKWiU',
    'Ilość j.m.',
    'Cena netto',
    'VAT',
    'Wartość netto',
  ]);
  assert.equal(parsed.primaryItemsTable?.rows.length, 1);
  assert.ok(parsed.structuredPromptContext.includes('[2. GŁÓWNA TABELA POZYCJI]'));
  assert.ok(parsed.structuredPromptContext.includes('[3. TABELA PODSUMOWANIA VAT]'));
  assert.ok(
    parsed.structuredPromptContext.includes('[3b. TABELE POMOCNICZE (PŁATNOŚCI / LISTA WZ / PODPISY)]')
  );
  assert.ok(parsed.structuredPromptContext.includes('WZT/330/11/2026/DE'));
  assert.ok(parsed.structuredPromptContext.includes('17-12-2026'));
});

test('parseDocumentLayoutBlocks extracts Rezerwacja towaru as rawTitleHeader', () => {
  const blocks: LayoutBlockLike[] = [
    {
      blockId: '1',
      textBlock: { text: 'Rezerwacja towaru nr REZ/12/2026', type: 'heading-2' },
      pageSpan: { pageStart: 1, pageEnd: 1 },
    },
  ];
  const parsed = parseDocumentLayoutBlocks(blocks, { fallbackFileName: 'scan_123.pdf' });
  assert.equal(parsed.rawTitleHeader, 'Rezerwacja towaru nr REZ/12/2026');
});

test('parseDocumentLayoutBlocks classifies Ogrodnik WZP/1614/2026/D Odbiorca table and signature table as AUXILIARY so 11-col items table is primary', () => {
  const blocks: LayoutBlockLike[] = [
    {
      blockId: '1',
      textBlock: {
        text: 'Ogrodnik Ruciak i Wspólnicy Sp.J. ul. Drogowców 4 39-200 Dębica TEL-014-6811-868 BDO 000174454 NIP: 8722386467 REGON: 180643439 KOPIA',
        type: 'header',
      },
      pageSpan: { pageStart: 1, pageEnd: 1 },
    },
    {
      blockId: '2',
      textBlock: { text: 'WYDANIE - PRZELEW nr: WZP/1614/2026/D', type: 'heading-1' },
      pageSpan: { pageStart: 1, pageEnd: 1 },
    },
    // Table 1: Odbiorca / Adres / NIP / Komentarz key-value table (MUST be AUXILIARY, NOT primaryItemsTable!)
    {
      blockId: '3',
      tableBlock: {
        headerRows: [],
        bodyRows: [
          { cells: [{ blocks: [{ textBlock: { text: 'Odbiorca' } }] }, { blocks: [{ textBlock: { text: ': "PESAM" SP. Z O. O. SP. KOMANDYTOWA' } }] }] },
          { cells: [{ blocks: [{ textBlock: { text: 'Adres' } }] }, { blocks: [{ textBlock: { text: ': 39-200 DĘBICA UL.TUWIMA 2' } }] }] },
          { cells: [{ blocks: [{ textBlock: { text: 'NIP' } }] }, { blocks: [{ textBlock: { text: ': 8720004013' } }] }] },
          { cells: [{ blocks: [{ textBlock: { text: 'Komentarz' } }] }, { blocks: [{ textBlock: { text: ': RYGLICE' } }] }] },
        ],
      },
      pageSpan: { pageStart: 1, pageEnd: 1 },
    },
    // Table 2: Real 11-column items table
    {
      blockId: '4',
      tableBlock: {
        headerRows: [
          {
            cells: [
              'Lp',
              'Kod',
              'Nazwa towaru',
              'Ilość',
              'jm.',
              'Cena sprzed. netto',
              'Wartość w cenach sprzed. netto',
              'Cena sprzed. brutto',
              'Wartość w cenach sprzed. brutto',
              'Odchyl. na VAT',
              'Brak',
            ].map((text) => ({ blocks: [{ textBlock: { text } }] })),
          },
        ],
        bodyRows: [
          {
            cells: [
              '1',
              '86888',
              'CZYŚCIK DO PIANY PU SILPAC 5',
              '1,000',
              'szt.',
              '19,24',
              '19,24',
              '23,66',
              '23,66',
              '4,42',
              '1,00',
            ].map((text) => ({ blocks: [{ textBlock: { text } }] })),
          },
        ],
      },
      pageSpan: { pageStart: 1, pageEnd: 1 },
    },
    // Table 3: Signatures table (Wystawił / Towar wydał / Towar odebrał)
    {
      blockId: '5',
      tableBlock: {
        headerRows: [],
        bodyRows: [
          {
            cells: [
              { blocks: [{ textBlock: { text: 'Wystawił: MAŁGORZATA MALINA' } }] },
              { blocks: [{ textBlock: { text: 'Towar wydał:' } }] },
              { blocks: [{ textBlock: { text: 'Towar odebrał:' } }] },
            ],
          },
        ],
      },
      pageSpan: { pageStart: 1, pageEnd: 1 },
    },
  ];

  const parsed = parseDocumentLayoutBlocks(blocks, { fallbackFileName: 'zrzut.png' });
  assert.equal(parsed.itemsTables.length, 1);
  assert.equal(parsed.auxiliaryTables.length, 2);
  assert.equal(parsed.primaryRawHeaders.length, 11);
  assert.equal(parsed.primaryRawHeaders[0], 'Lp');
  assert.equal(parsed.primaryRawHeaders[10], 'Brak');
  assert.equal(parsed.sellerNip, '8722386467');
});
