import type { ContractorTemplate } from './types';

/**
 * Saved contractor templates persisted in the workspace.
 * Automatically merged into the template library unless explicitly deleted by the user.
 */
export const PRESET_CONTRACTOR_TEMPLATES: ContractorTemplate[] = [
  {
    id: 'tpl_8722386467_INNY',
    contractorNip: '8722386467',
    contractorName: 'Ogrodnik Ruciak i Wspólnicy Sp.J.',
    documentType: 'WZ',
    templateName: 'Ogrodnik Ruciak i Wspólnicy Sp.J. (WZ / WZP)',
    verbalDescription:
      'Wzorzec dla kontrahenta Ogrodnik Ruciak i Wspólnicy Sp.J. (NIP: 8722386467) dla dokumentów magazynowych WZ / WZP („WYDANIE - PRZELEW”). Układ kolumn w tabeli: Lp | Kod | Nazwa towaru | Ilość | jm. | Cena sprzed. netto | Wartość w cenach sprzed. netto | Cena sprzed. brutto | Wartość w cenach sprzed. brutto | Odchyl. na VAT. Tabela liczona od cen netto z zaokrągloną ceną jednostkową brutto do 2 miejsc po przecinku (np. 0,31 × 1,23 = 0,38). Wartość brutto pozycji = Ilość × zaokrąglona cena jednostkowa brutto, a kolumna „Odchyl. na VAT” / kwota VAT stanowi różnicę między wartością brutto a wartością netto pozycji.',
    mathMode: 'NETTO_DRIVEN',
    vatAggregationMode: 'PER_LINE',
    columns: [
      {
        sourceHeader: 'Lp',
        canonicalField: 'lineNo',
        dataType: 'integer',
        required: false,
        verbalRule: 'Numer porządkowy pozycji w tabeli kosztowej.',
        columnSource: 'PRINTED',
      },
      {
        sourceHeader: 'Kod',
        canonicalField: 'codePkwiu',
        dataType: 'string',
        required: false,
        verbalRule: 'Kod towarowy / indeks magazynowy dostawcy.',
        columnSource: 'PRINTED',
      },
      {
        sourceHeader: 'Nazwa towaru',
        canonicalField: 'productName',
        dataType: 'string',
        required: true,
        verbalRule: 'Pełna nazwa produktu, indeksu magazynowego lub usługi.',
        columnSource: 'PRINTED',
      },
      {
        sourceHeader: 'Ilość',
        canonicalField: 'quantity',
        dataType: 'decimal',
        required: true,
        verbalRule: 'Ilość rozliczeniowa pozycji (przecinek jako separator dziesiętny).',
        columnSource: 'PRINTED',
      },
      {
        sourceHeader: 'jm.',
        canonicalField: 'unit',
        dataType: 'string',
        required: true,
        verbalRule: 'Jednostka miary pozycji (np. szt., szt, op, mb, kg).',
        columnSource: 'PRINTED',
      },
      {
        sourceHeader: 'Cena sprzed. netto',
        canonicalField: 'unitNetPrice',
        dataType: 'currency',
        required: true,
        verbalRule: 'Cena jednostkowa netto za zadeklarowaną jednostkę miary.',
        columnSource: 'PRINTED',
      },
      {
        sourceHeader: 'Wartość w cenach sprzed. netto',
        canonicalField: 'netValue',
        dataType: 'currency',
        required: true,
        verbalRule: 'Wartość netto pozycji = round2(Ilość × Cena sprzed. netto).',
        columnSource: 'PRINTED',
      },
      {
        sourceHeader: 'Cena sprzed. brutto',
        canonicalField: 'unitGrossPrice',
        dataType: 'currency',
        required: false,
        verbalRule: 'Zaokrąglona do 2 miejsc cena jednostkowa brutto = round2(Cena sprzed. netto × (1 + VAT)).',
        columnSource: 'PRINTED',
      },
      {
        sourceHeader: 'Wartość w cenach sprzed. brutto',
        canonicalField: 'grossValue',
        dataType: 'currency',
        required: false,
        verbalRule: 'Wartość brutto pozycji = round2(Ilość × Cena sprzed. brutto).',
        columnSource: 'PRINTED',
      },
      {
        sourceHeader: 'Odchyl. na VAT',
        canonicalField: 'vatValue',
        dataType: 'currency',
        required: false,
        verbalRule: 'Kwota VAT / odchylenie na VAT pozycji wyliczone jako Wartość brutto − Wartość netto.',
        columnSource: 'PRINTED',
      },
      {
        sourceHeader: 'Stawka VAT (wirtualna)',
        canonicalField: 'vatRate',
        dataType: 'percent',
        required: false,
        verbalRule: 'Kolumna wirtualna — brak kolumny VAT % na wydruku; wyznaczana deterministycznie w JS z relacji Netto/VAT/Brutto pozycji.',
        columnSource: 'VIRTUAL',
        formulaExpression: 'inferExactVatRateFromRow(netValue, grossValue, quantity)',
      },
    ],
    mathProfile: {
      proposedByModel: 'gemini-4-hydrogen',
      pricingBasis: 'NET_UNIT_TO_NET_AND_VAT',
      vatAggregationMode: 'PER_LINE',
      roundingPolicy: 'GROSS_UNIT_ROUNDING_ALLOWED',
      scaledVatTolerancePerUnit: 0.005,
      auditSkillIds: [
        'LINE_NET_QTY_X_PRICE',
        'LINE_GROSS_QTY_X_PRICE',
        'LINE_IDENTITY_NET_PLUS_VAT_EQ_GROSS',
        'LINE_VAT_ROUNDED_UNIT_GROSS_PAIR',
        'DOC_SUM_NET_EQ_TOTAL_NET',
        'DOC_SUM_VAT_EQ_TOTAL_VAT',
        'DOC_SUM_GROSS_EQ_TOTAL_GROSS',
        'DOC_IDENTITY_TOTAL_NET_PLUS_VAT_EQ_GROSS',
      ],
      usesCustomFallbackFormula: false,
      hardInvariants: [
        'lineItems[].netValue + lineItems[].vatValue == lineItems[].grossValue',
        'SUM(lineItems[].netValue) == summary.totalNet',
        'SUM(lineItems[].vatValue) == summary.totalVat',
        'SUM(lineItems[].grossValue) == summary.totalGross',
        'summary.totalNet + summary.totalVat == summary.totalGross',
      ],
      lineFormulas: [
        {
          targetField: 'lineItems[].unitGrossPrice',
          sourceHeader: 'Cena sprzed. brutto',
          expression: 'round2(unitNetPrice * (1 + vatRateDecimal))',
          verbalExplanation:
            'Cena jednostkowa brutto jako cena jednostkowa netto powiększona o stawkę VAT i zaokrąglona do 2 miejsc po przecinku.',
        },
        {
          targetField: 'lineItems[].netValue',
          sourceHeader: 'Wartość w cenach sprzed. netto',
          expression: 'round2(quantity * unitNetPrice)',
          verbalExplanation:
            'Wartość netto pozycji jako iloczyn ilości i ceny jednostkowej netto zaokrąglony do 2 miejsc po przecinku.',
        },
        {
          targetField: 'lineItems[].grossValue',
          sourceHeader: 'Wartość w cenach sprzed. brutto',
          expression: 'round2(quantity * unitGrossPrice)',
          verbalExplanation:
            'Wartość brutto pozycji jako iloczyn ilości i zaokrąglonej ceny jednostkowej brutto.',
        },
        {
          targetField: 'lineItems[].vatValue',
          sourceHeader: 'Odchyl. na VAT',
          expression: 'round2(grossValue - netValue)',
          verbalExplanation:
            'Kwota VAT pozycji wyliczona jako różnica między wartością brutto a wartością netto pozycji.',
        },
      ],
      summaryFormulas: [
        {
          targetField: 'summary.totalNet',
          expression: 'round2(SUM(lineItems[].netValue))',
          verbalExplanation: 'Suma wartości netto wszystkich pozycji dokumentu.',
        },
        {
          targetField: 'summary.totalVat',
          expression: 'round2(SUM(lineItems[].vatValue))',
          verbalExplanation: 'Suma kwot VAT wszystkich pozycji dokumentu.',
        },
        {
          targetField: 'summary.totalGross',
          expression: 'round2(SUM(lineItems[].grossValue))',
          verbalExplanation: 'Suma wartości brutto wszystkich pozycji dokumentu.',
        },
      ],
      aiRationale:
        'Dokument liczony od cen jednostkowych netto (NETTO_DRIVEN), jednak z zaokrągloną ceną jednostkową brutto do 2 miejsc po przecinku (0.31 * 1.23 = 0.38). Wartość brutto pozycji jest iloczynem ilości i zaokrąglonej ceny jednostkowej brutto, a kwota VAT stanowi różnicę między wartością brutto a wartością netto pozycji.',
    },
    extractionRules: {
      headerKeywords: [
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
      ],
      unitMultipliers: {
        szt: 1,
        'szt.': 1,
      },
      priceBasisPerUnit: 'PER_STATED_UNIT',
      discountHandling: 'NONE',
      currencyDefault: 'PLN',
      summaryKeywords: ['Razem:', 'Wart. w cenach sprzed. brutto:', 'Razem', 'Do zapłaty'],
      layoutBlueprint: {
        tableStartAnchor:
          'Lp | Kod | Nazwa towaru | Ilość | jm. | Cena sprzed. netto | Wartość w cenach sprzed. netto | Cena sprzed. brutto | Wartość w cenach sprzed. brutto | Odchyl. na VAT',
        tableEndAnchor: 'Razem:',
        rowReadingOrder:
          'Czytaj każdy wiersz pozycji dokładnie od lewej do prawej: 1) Lp (liczba porządkowa 1, 2, 3...), 2) Kod (kod towaru), 3) Nazwa towaru, 4) Ilość (liczba dziesiętna np. 1,000) oraz jm. (np. szt.), 5) Cena sprzed. netto (unitNetPrice), 6) Wartość w cenach sprzed. netto (netValue), 7) Cena sprzed. brutto (unitGrossPrice), 8) Wartość w cenach sprzed. brutto (grossValue), 9) Odchyl. na VAT (vatValue).',
        summaryReadingGuide:
          'Zaraz pod ostatnią pozycją znajduje się wiersz "Razem:" zawierający kolejno: sumę ilości, Razem Netto (totalNet), Razem Brutto (totalGross) oraz Razem VAT (totalVat). Poniżej w osobnej linii "Wart. w cenach sprzed. brutto:" powtórzona jest łączna kwota brutto (totalGross) — zawsze odczytaj wszystkie 3 pola: totalNet, totalVat, totalGross.',
      },
      classificationProfile: {
        documentType: 'WZ',
        documentSubtype: 'WZ — Wydanie Zewnętrzne z odroczoną płatnością (WZP / WYDANIE - PRZELEW)',
        confidence: 99,
        evidencePhrases: ['WYDANIE - PRZELEW', 'prefiks numeru: WZP/...', 'Towar wydał:', 'Towar odebrał:'],
        detectedErpSoftware: 'Polski system handlowo-magazynowy (układ kolumn „Odchyl. na VAT” / „Wart. w cenach sprzed. brutto” typowy dla PC-Market / Small Business / WF-Mag)',
        accountingMeaning:
          'Dokument magazynowy WZ (seria WZP = Wydanie Zewnętrzne z formą rozliczenia Przelew). Potwierdza fizyczne wydanie towaru z magazynu dostawcy; sam w sobie nie jest fakturą VAT i zazwyczaj stanowi podstawę do wystawienia faktury sprzedaży (jednostkowej lub zbiorczej).',
      },
    },
    sampleCount: 1,
    source: 'builtin',
  },
];

/**
 * Merges persisted templates (Firestore or localStorage) with built-in PRESET_CONTRACTOR_TEMPLATES.
 * Upgrades legacy copies of preset templates that lack layoutBlueprint, classificationProfile,
 * virtual columns, or auditSkillIds, and appends any missing presets not in deletedIds.
 */
export function mergeWithPresetTemplates(
  existing: ContractorTemplate[],
  deletedIds?: ReadonlySet<string>
): ContractorTemplate[] {
  const deleted = deletedIds ?? new Set<string>();
  const presetById = new Map(PRESET_CONTRACTOR_TEMPLATES.map((p) => [p.id, p]));
  const merged = existing.map((tpl) => {
    const preset = presetById.get(tpl.id);
    if (!preset) return tpl;
    const needsBlueprint = Boolean(
      preset.extractionRules.layoutBlueprint && !tpl.extractionRules.layoutBlueprint
    );
    const needsClassification = Boolean(
      preset.extractionRules.classificationProfile && !tpl.extractionRules.classificationProfile
    );
    const needsDocTypeUpgrade = tpl.documentType === 'INNY' && preset.documentType !== 'INNY';
    const needsVirtualColsUpgrade =
      preset.columns.some((c) => c.columnSource === 'VIRTUAL') &&
      !tpl.columns.some((c) => c.columnSource === 'VIRTUAL');
    const needsAuditSkillsUpgrade = Boolean(
      preset.mathProfile?.auditSkillIds?.length && !tpl.mathProfile?.auditSkillIds?.length
    );
    if (
      needsBlueprint ||
      needsClassification ||
      needsDocTypeUpgrade ||
      needsVirtualColsUpgrade ||
      needsAuditSkillsUpgrade
    ) {
      return {
        ...tpl,
        documentType: needsDocTypeUpgrade ? preset.documentType : tpl.documentType,
        templateName: needsDocTypeUpgrade ? preset.templateName : tpl.templateName,
        ...(needsVirtualColsUpgrade ? { columns: preset.columns } : {}),
        ...(needsAuditSkillsUpgrade && tpl.mathProfile && preset.mathProfile
          ? {
              mathProfile: {
                ...tpl.mathProfile,
                auditSkillIds: preset.mathProfile.auditSkillIds,
                usesCustomFallbackFormula: preset.mathProfile.usesCustomFallbackFormula ?? false,
              },
            }
          : {}),
        extractionRules: {
          ...tpl.extractionRules,
          ...(needsBlueprint ? { layoutBlueprint: preset.extractionRules.layoutBlueprint } : {}),
          ...(needsClassification
            ? { classificationProfile: preset.extractionRules.classificationProfile }
            : {}),
        },
      };
    }
    return tpl;
  });
  const byId = new Map(merged.map((t) => [t.id, t]));
  for (const preset of PRESET_CONTRACTOR_TEMPLATES) {
    if (!byId.has(preset.id) && !deleted.has(preset.id)) {
      merged.push(preset);
    }
  }
  return merged;
}
