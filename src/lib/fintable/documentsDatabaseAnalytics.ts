import Big from 'big.js';
import {
  CONSTRUCTION_DEPARTMENTS,
  getDepartmentById,
  getDepartmentIdFromCategory,
  getSubcategoryById,
  tryDeterministicConstructionCategory,
} from './categoryCatalog';
import { deduplicateIncomingDocuments } from './documentDeduplication';
import { mapRawHeaderToCanonical } from './templateSynthesizer';
import { compareDocumentDates } from '../shared/date-utils';
import type {
  BoundingBox,
  CanonicalColumnField,
  DocumentApprovalStatus,
  IncomingDocumentRecord,
  ItemKind,
  SiteRuleViolation,
} from './types';

export interface DatabaseKpiSummary {
  documentCount: number;
  verifiedCount: number;
  errorCount: number;
  verifiedPercent: number;
  fastPathCount: number;
  totalLineItems: number;
  totalNet: number;
  totalVat: number;
  totalGross: number;
  uniqueSuppliersCount: number;
  uniqueSitesCount: number;
  signedCount: number;
  pendingApprovalCount: number;
  ruleViolationDocsCount: number;
  uncategorizedItemsCount: number;
}

export interface CostBreakdownGroup {
  key: string;
  label: string;
  sublabel?: string;
  documentCount: number;
  verifiedCount: number;
  signedCount: number;
  pendingApprovalCount: number;
  ruleAlertCount: number;
  lineItemCount: number;
  totalNet: number;
  totalVat: number;
  totalGross: number;
  sharePercent: number;
  documents: IncomingDocumentRecord[];
}

export interface FlattenedLineRecord {
  id: string;
  documentId: string;
  documentNumber: string;
  documentType: string;
  issueDate: string;
  supplierName: string;
  supplierNip: string;
  siteName: string;
  lp: number;
  code: string;
  productName: string;
  unit: string;
  quantity: number | null;
  unitNetPrice: number | null;
  unitGrossPrice: number | null;
  netValue: number | null;
  vatRate: string;
  vatValue: number | null;
  grossValue: number | null;
  currency: string;
  categoryId: string;
  departmentId: string;
  categoryName: string;
  departmentName: string;
  itemType: ItemKind;
  usageTag?: string;
  alternativeCategoryId?: string;
  categorySource?: string;
  bbox?: BoundingBox;
  alertyZasad: SiteRuleViolation[];
  approvalStatus: DocumentApprovalStatus;
}

export interface AggregatedCatalogItem {
  key: string;
  productName: string;
  sampleCode: string;
  sampleSupplierNip: string;
  unit: string;
  suppliers: string[];
  deliveryCount: number;
  totalQuantity: number;
  minUnitNet: number | null;
  avgUnitNet: number | null;
  maxUnitNet: number | null;
  totalNet: number;
  totalGross: number;
  priceSpreadPercent: number | null;
  lastDate: string;
  currency: string;
  categoryId: string;
  departmentId: string;
  categoryName: string;
  departmentName: string;
  itemType: ItemKind;
  usageTag?: string;
  alertCount: number;
  sampleDocumentId: string;
  sampleDocumentNumber: string;
  sampleBbox?: BoundingBox;
}

export interface SiteSubcategoryNode {
  subcategoryId: string;
  name: string;
  itemCount: number;
  totalNet: number;
  totalGross: number;
  alertCount: number;
  items: FlattenedLineRecord[];
}

export interface SiteDepartmentNode {
  departmentId: string;
  name: string;
  shortName: string;
  isTechnical?: boolean;
  itemCount: number;
  totalNet: number;
  totalGross: number;
  sharePercent: number;
  alertCount: number;
  subcategories: SiteSubcategoryNode[];
}

function toBig(val: number | null | undefined): Big {
  if (typeof val !== 'number' || !Number.isFinite(val)) return new Big(0);
  return new Big(val);
}

function toNum2(b: Big): number {
  return Number(b.toFixed(2));
}

export function isDocumentSigned(rec: IncomingDocumentRecord): boolean {
  const st = rec.obiegPodpisow?.status;
  return st === 'PODPISANY_AUTOMATYCZNIE' || st === 'PODPISANY_RECZNIE';
}

export function getDocumentApprovalStatus(rec: IncomingDocumentRecord): DocumentApprovalStatus {
  return rec.obiegPodpisow?.status ?? 'OCZEKUJE_NA_PODPIS';
}

export function extractSiteLabel(rec: IncomingDocumentRecord): string {
  const extra = rec.polaDodatkowe ?? {};
  const priorityKeys = [
    'przypisanaBudowa',
    'budowa',
    'matchedSiteName',
    'siteName',
    'lokalizacjaBudowy',
    'constructionSite',
    'constructionSiteLocation',
    'lokalizacja',
  ];
  for (const key of priorityKeys) {
    const cand = extra[key];
    if (typeof cand === 'string' && cand.trim().length > 0) {
      return cand.trim();
    }
  }
  for (const [k, v] of Object.entries(extra)) {
    if (
      typeof v === 'string' &&
      v.trim().length > 0 &&
      /(budow|site|lokalizacj|przeznaczen)/i.test(k) &&
      !/(id|dopasowanie|status)$/i.test(k)
    ) {
      return v.trim();
    }
  }
  return 'Nieprzypisana budowa';
}

function resolveLineFields(
  row: IncomingDocumentRecord['tabelaPozycji'][number]
): Partial<Record<CanonicalColumnField, string | number | null>> {
  const resolved: Partial<Record<CanonicalColumnField, string | number | null>> = {};

  const assignFromDict = (dict: Record<string, string | number | null>) => {
    for (const [rawKey, val] of Object.entries(dict)) {
      if (val === null || val === undefined || val === '') continue;
      const directMap: Record<string, CanonicalColumnField> = {
        lineNo: 'lineNo',
        productName: 'productName',
        nazwa: 'productName',
        opis: 'productName',
        codePkwiu: 'codePkwiu',
        kod: 'codePkwiu',
        indeks: 'codePkwiu',
        quantity: 'quantity',
        ilosc: 'quantity',
        unit: 'unit',
        jm: 'unit',
        jednostka: 'unit',
        unitNetPrice: 'unitNetPrice',
        cenaNetto: 'unitNetPrice',
        unitGrossPrice: 'unitGrossPrice',
        cenaBrutto: 'unitGrossPrice',
        netValue: 'netValue',
        wartoscNetto: 'netValue',
        vatRateLabel: 'vatRate',
        vatRate: 'vatRate',
        stawkaVat: 'vatRate',
        vatValue: 'vatValue',
        kwotaVat: 'vatValue',
        grossValue: 'grossValue',
        wartoscBrutto: 'grossValue',
      };
      const canonical: CanonicalColumnField =
        directMap[rawKey] ?? mapRawHeaderToCanonical(rawKey).canonicalField;
      if (canonical && canonical !== 'custom' && resolved[canonical] === undefined) {
        resolved[canonical] = val;
      }
    }
  };

  assignFromDict(row.zWydruku ?? {});
  assignFromDict(row.wirtualneWyliczone ?? {});
  return resolved;
}

function asNumber(val: string | number | null): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/\s/g, '').replace(',', '.');
    const num = Number(cleaned);
    if (Number.isFinite(num)) return num;
  }
  return null;
}

export function computeDatabaseKpis(records: IncomingDocumentRecord[]): DatabaseKpiSummary {
  const uniqueRecords = deduplicateIncomingDocuments(records);
  let net = new Big(0);
  let vat = new Big(0);
  let gross = new Big(0);
  let verifiedCount = 0;
  let fastPathCount = 0;
  let totalLineItems = 0;
  let signedCount = 0;
  let pendingApprovalCount = 0;
  let ruleViolationDocsCount = 0;
  let uncategorizedItemsCount = 0;
  const suppliers = new Set<string>();
  const sites = new Set<string>();

  for (const rec of uniqueRecords) {
    net = net.plus(toBig(rec.podsumowanie.razemNetto));
    vat = vat.plus(toBig(rec.podsumowanie.razemVat));
    gross = gross.plus(toBig(rec.podsumowanie.razemBrutto));
    if (rec.audytMatematyczny.status === 'SPÓJNY_MATEMATYCZNIE') {
      verifiedCount += 1;
    }
    if (rec.meta.routingPath === 'FAST_PATH') {
      fastPathCount += 1;
    }
    if (isDocumentSigned(rec)) {
      signedCount += 1;
    } else if (getDocumentApprovalStatus(rec) === 'OCZEKUJE_NA_PODPIS') {
      pendingApprovalCount += 1;
    }
    if (rec.kontrolaZasadBudowy?.maNaruszenia) {
      ruleViolationDocsCount += 1;
    }

    totalLineItems += rec.tabelaPozycji.length;
    for (const row of rec.tabelaPozycji) {
      const catId = row.klasyfikacja?.categoryId;
      if (!catId || catId === '99.02') {
        const f = resolveLineFields(row);
        const auto = f.productName
          ? tryDeterministicConstructionCategory(String(f.productName))
          : null;
        if (!auto) uncategorizedItemsCount += 1;
      }
    }

    const supKey = (rec.dostawca.nip || rec.dostawca.nazwa || '').trim().toLowerCase();
    if (supKey) suppliers.add(supKey);
    const site = extractSiteLabel(rec);
    if (site !== 'Nieprzypisana budowa') sites.add(site.toLowerCase());
  }

  const documentCount = uniqueRecords.length;
  return {
    documentCount,
    verifiedCount,
    errorCount: documentCount - verifiedCount,
    verifiedPercent: documentCount > 0 ? Math.round((verifiedCount / documentCount) * 100) : 0,
    fastPathCount,
    totalLineItems,
    totalNet: toNum2(net),
    totalVat: toNum2(vat),
    totalGross: toNum2(gross),
    uniqueSuppliersCount: suppliers.size,
    uniqueSitesCount: sites.size,
    signedCount,
    pendingApprovalCount,
    ruleViolationDocsCount,
    uncategorizedItemsCount,
  };
}

export type CostGroupingDimension = 'supplier' | 'site' | 'docType';

export function buildCostBreakdown(
  records: IncomingDocumentRecord[],
  dimension: CostGroupingDimension
): CostBreakdownGroup[] {
  const buckets = new Map<
    string,
    {
      label: string;
      sublabel?: string;
      net: Big;
      vat: Big;
      gross: Big;
      verifiedCount: number;
      signedCount: number;
      pendingApprovalCount: number;
      ruleAlertCount: number;
      lineItemCount: number;
      documents: IncomingDocumentRecord[];
    }
  >();

  let grandGross = new Big(0);

  for (const rec of records) {
    let key: string;
    let label: string;
    let sublabel: string | undefined;

    if (dimension === 'supplier') {
      const nip = (rec.dostawca.nip || '').trim();
      const name = (rec.dostawca.nazwa || 'Nieznany dostawca').trim();
      key = nip && nip !== 'BRAK' ? `nip:${nip}` : `name:${name.toLowerCase()}`;
      label = name;
      sublabel = nip && nip !== 'BRAK' ? `NIP ${nip}` : 'Brak NIP';
    } else if (dimension === 'site') {
      const site = extractSiteLabel(rec);
      key = `site:${site.toLowerCase()}`;
      label = site;
      sublabel =
        site === 'Nieprzypisana budowa'
          ? 'Bez przypisania w polach dodatkowych'
          : 'Budowa / lokalizacja';
    } else {
      key = `type:${rec.dokument.typ}`;
      label = rec.dokument.typ;
      sublabel = 'Typ dokumentu';
    }

    const rowGross = toBig(rec.podsumowanie.razemBrutto);
    grandGross = grandGross.plus(rowGross);

    const signedInc = isDocumentSigned(rec) ? 1 : 0;
    const pendingInc = getDocumentApprovalStatus(rec) === 'OCZEKUJE_NA_PODPIS' ? 1 : 0;
    const alertInc = rec.kontrolaZasadBudowy?.naruszenia.length ?? 0;

    const existing = buckets.get(key);
    if (existing) {
      existing.net = existing.net.plus(toBig(rec.podsumowanie.razemNetto));
      existing.vat = existing.vat.plus(toBig(rec.podsumowanie.razemVat));
      existing.gross = existing.gross.plus(rowGross);
      if (rec.audytMatematyczny.status === 'SPÓJNY_MATEMATYCZNIE') existing.verifiedCount += 1;
      existing.signedCount += signedInc;
      existing.pendingApprovalCount += pendingInc;
      existing.ruleAlertCount += alertInc;
      existing.lineItemCount += rec.tabelaPozycji.length;
      existing.documents.push(rec);
    } else {
      buckets.set(key, {
        label,
        sublabel,
        net: toBig(rec.podsumowanie.razemNetto),
        vat: toBig(rec.podsumowanie.razemVat),
        gross: rowGross,
        verifiedCount: rec.audytMatematyczny.status === 'SPÓJNY_MATEMATYCZNIE' ? 1 : 0,
        signedCount: signedInc,
        pendingApprovalCount: pendingInc,
        ruleAlertCount: alertInc,
        lineItemCount: rec.tabelaPozycji.length,
        documents: [rec],
      });
    }
  }

  const totalGrossNum = Number(grandGross.toFixed(2));
  return Array.from(buckets.entries())
    .map(([key, b]): CostBreakdownGroup => {
      const grossNum = toNum2(b.gross);
      const sharePercent =
        totalGrossNum > 0 ? Math.round((grossNum / totalGrossNum) * 1000) / 10 : 0;
      return {
        key,
        label: b.label,
        sublabel: b.sublabel,
        documentCount: b.documents.length,
        verifiedCount: b.verifiedCount,
        signedCount: b.signedCount,
        pendingApprovalCount: b.pendingApprovalCount,
        ruleAlertCount: b.ruleAlertCount,
        lineItemCount: b.lineItemCount,
        totalNet: toNum2(b.net),
        totalVat: toNum2(b.vat),
        totalGross: grossNum,
        sharePercent,
        documents: b.documents,
      };
    })
    .sort((a, b) => b.totalGross - a.totalGross || b.documentCount - a.documentCount);
}

export function flattenIncomingLineItems(records: IncomingDocumentRecord[]): FlattenedLineRecord[] {
  const rows: FlattenedLineRecord[] = [];
  for (const rec of records) {
    const siteName = extractSiteLabel(rec);
    const approvalStatus = getDocumentApprovalStatus(rec);
    for (const item of rec.tabelaPozycji) {
      const f = resolveLineFields(item);
      const rawName = f.productName ?? null;
      const rawCode = f.codePkwiu ?? null;
      const rawUnit = f.unit ?? null;
      const rawQty = f.quantity ?? null;
      const rawUnitNet = f.unitNetPrice ?? null;
      const rawUnitGross = f.unitGrossPrice ?? null;
      const rawNetVal = f.netValue ?? null;
      const rawVatRate = f.vatRate ?? null;
      const rawVatVal = f.vatValue ?? null;
      const rawGrossVal = f.grossValue ?? null;

      const productName = rawName ? String(rawName) : `Pozycja #${item.lp}`;
      const effectiveCat =
        item.klasyfikacja ?? tryDeterministicConstructionCategory(productName) ?? null;
      const categoryId = effectiveCat?.categoryId ?? '99.02';
      const departmentId = getDepartmentIdFromCategory(categoryId);
      const subDef = getSubcategoryById(categoryId);
      const deptDef = getDepartmentById(departmentId);

      rows.push({
        id: `${rec.meta.documentId}_lp_${item.lp}`,
        documentId: rec.meta.documentId,
        documentNumber: rec.dokument.numer,
        documentType: rec.dokument.typ,
        issueDate: rec.dokument.dataWystawienia || '',
        supplierName: rec.dostawca.nazwa,
        supplierNip: rec.dostawca.nip,
        siteName,
        lp: item.lp,
        code: rawCode ? String(rawCode) : '',
        productName,
        unit: rawUnit ? String(rawUnit) : '',
        quantity: asNumber(rawQty),
        unitNetPrice: asNumber(rawUnitNet),
        unitGrossPrice: asNumber(rawUnitGross),
        netValue: asNumber(rawNetVal),
        vatRate: rawVatRate ? String(rawVatRate) : '—',
        vatValue: asNumber(rawVatVal),
        grossValue: asNumber(rawGrossVal),
        currency: rec.dokument.waluta || 'PLN',
        categoryId,
        departmentId,
        categoryName: subDef.name,
        departmentName: deptDef.name,
        itemType: effectiveCat?.itemType ?? 'TOWAR',
        usageTag: effectiveCat?.usageTag,
        alternativeCategoryId: effectiveCat?.alternativeCategoryId,
        categorySource: effectiveCat?.source ?? 'FALLBACK_REVIEW',
        bbox: item.bbox,
        alertyZasad: item.alertyZasad ?? [],
        approvalStatus,
      });
    }
  }
  return rows;
}

/**
 * Builds the 2-level construction budget tree (16+2 departments -> subcategories -> line items)
 * for scalable "Karta Budowy" drill-down even with 50-200+ WZ documents.
 */
export function buildSiteDepartmentTree(records: IncomingDocumentRecord[]): SiteDepartmentNode[] {
  const flat = flattenIncomingLineItems(records);
  if (flat.length === 0) return [];

  let grandGross = new Big(0);
  const deptBuckets = new Map<
    string,
    {
      net: Big;
      gross: Big;
      itemCount: number;
      alertCount: number;
      subs: Map<
        string,
        {
          net: Big;
          gross: Big;
          alertCount: number;
          items: FlattenedLineRecord[];
        }
      >;
    }
  >();

  for (const row of flat) {
    const rowNet = toBig(row.netValue);
    const rowGross = toBig(row.grossValue ?? row.netValue);
    grandGross = grandGross.plus(rowGross);

    let dBucket = deptBuckets.get(row.departmentId);
    if (!dBucket) {
      dBucket = {
        net: new Big(0),
        gross: new Big(0),
        itemCount: 0,
        alertCount: 0,
        subs: new Map(),
      };
      deptBuckets.set(row.departmentId, dBucket);
    }
    dBucket.net = dBucket.net.plus(rowNet);
    dBucket.gross = dBucket.gross.plus(rowGross);
    dBucket.itemCount += 1;
    dBucket.alertCount += row.alertyZasad.length;

    let sBucket = dBucket.subs.get(row.categoryId);
    if (!sBucket) {
      sBucket = {
        net: new Big(0),
        gross: new Big(0),
        alertCount: 0,
        items: [],
      };
      dBucket.subs.set(row.categoryId, sBucket);
    }
    sBucket.net = sBucket.net.plus(rowNet);
    sBucket.gross = sBucket.gross.plus(rowGross);
    sBucket.alertCount += row.alertyZasad.length;
    sBucket.items.push(row);
  }

  const grandGrossNum = Number(grandGross.toFixed(2));

  // Preserve canonical 01..16, 90, 99 department order (filtering to non-empty departments)
  const nodes: SiteDepartmentNode[] = [];
  for (const dept of CONSTRUCTION_DEPARTMENTS) {
    const b = deptBuckets.get(dept.id);
    if (!b) continue;

    const grossNum = toNum2(b.gross);
    const sharePercent =
      grandGrossNum > 0 ? Math.round((grossNum / grandGrossNum) * 1000) / 10 : 0;

    const subcategories: SiteSubcategoryNode[] = Array.from(b.subs.entries())
      .map(([subId, sb]): SiteSubcategoryNode => {
        const subDef = getSubcategoryById(subId);
        return {
          subcategoryId: subId,
          name: subDef.name,
          itemCount: sb.items.length,
          totalNet: toNum2(sb.net),
          totalGross: toNum2(sb.gross),
          alertCount: sb.alertCount,
          items: sb.items,
        };
      })
      .sort((a, z) => z.totalGross - a.totalGross || a.subcategoryId.localeCompare(z.subcategoryId));

    nodes.push({
      departmentId: dept.id,
      name: dept.name,
      shortName: dept.shortName,
      isTechnical: dept.isTechnical,
      itemCount: b.itemCount,
      totalNet: toNum2(b.net),
      totalGross: grossNum,
      sharePercent,
      alertCount: b.alertCount,
      subcategories,
    });
  }

  return nodes;
}

export function aggregateProductCatalog(rows: FlattenedLineRecord[]): AggregatedCatalogItem[] {
  const map = new Map<
    string,
    {
      productName: string;
      sampleCode: string;
      sampleSupplierNip: string;
      unit: string;
      suppliers: Set<string>;
      deliveryCount: number;
      totalQty: Big;
      unitNetPrices: number[];
      totalNet: Big;
      totalGross: Big;
      lastDate: string;
      currency: string;
      categoryId: string;
      departmentId: string;
      categoryName: string;
      departmentName: string;
      itemType: ItemKind;
      usageTag?: string;
      alertCount: number;
      sampleDocumentId: string;
      sampleDocumentNumber: string;
      sampleBbox?: BoundingBox;
    }
  >();

  for (const row of rows) {
    const normName = row.productName.trim().replace(/\s+/g, ' ').toLowerCase();
    const key = normName || `lp_${row.id}`;
    const existing = map.get(key);
    if (existing) {
      if (row.supplierName) existing.suppliers.add(row.supplierName);
      existing.deliveryCount += 1;
      if (row.quantity !== null) existing.totalQty = existing.totalQty.plus(toBig(row.quantity));
      if (row.unitNetPrice !== null) existing.unitNetPrices.push(row.unitNetPrice);
      existing.totalNet = existing.totalNet.plus(toBig(row.netValue));
      existing.totalGross = existing.totalGross.plus(toBig(row.grossValue));
      existing.alertCount += row.alertyZasad.length;
      if (compareDocumentDates(row.issueDate, existing.lastDate) >= 0) {
        existing.lastDate = row.issueDate;
        existing.sampleDocumentId = row.documentId;
        existing.sampleDocumentNumber = row.documentNumber;
        if (row.bbox) existing.sampleBbox = row.bbox;
      }
      if (existing.categoryId === '99.02' && row.categoryId !== '99.02') {
        existing.categoryId = row.categoryId;
        existing.departmentId = row.departmentId;
        existing.categoryName = row.categoryName;
        existing.departmentName = row.departmentName;
        existing.itemType = row.itemType;
        existing.usageTag = row.usageTag;
      }
    } else {
      map.set(key, {
        productName: row.productName.trim(),
        sampleCode: row.code,
        sampleSupplierNip: row.supplierNip,
        unit: row.unit,
        suppliers: new Set(row.supplierName ? [row.supplierName] : []),
        deliveryCount: 1,
        totalQty: row.quantity !== null ? toBig(row.quantity) : new Big(0),
        unitNetPrices: row.unitNetPrice !== null ? [row.unitNetPrice] : [],
        totalNet: toBig(row.netValue),
        totalGross: toBig(row.grossValue),
        lastDate: row.issueDate,
        currency: row.currency,
        categoryId: row.categoryId,
        departmentId: row.departmentId,
        categoryName: row.categoryName,
        departmentName: row.departmentName,
        itemType: row.itemType,
        usageTag: row.usageTag,
        alertCount: row.alertyZasad.length,
        sampleDocumentId: row.documentId,
        sampleDocumentNumber: row.documentNumber,
        sampleBbox: row.bbox,
      });
    }
  }

  return Array.from(map.entries())
    .map(([key, item]): AggregatedCatalogItem => {
      const prices = item.unitNetPrices;
      const minUnitNet = prices.length > 0 ? Math.min(...prices) : null;
      const maxUnitNet = prices.length > 0 ? Math.max(...prices) : null;
      const avgUnitNet =
        prices.length > 0
          ? Number((prices.reduce((acc, p) => acc + p, 0) / prices.length).toFixed(2))
          : null;
      const priceSpreadPercent =
        minUnitNet !== null && maxUnitNet !== null && minUnitNet > 0 && maxUnitNet > minUnitNet
          ? Math.round(((maxUnitNet - minUnitNet) / minUnitNet) * 1000) / 10
          : null;

      return {
        key,
        productName: item.productName,
        sampleCode: item.sampleCode,
        sampleSupplierNip: item.sampleSupplierNip,
        unit: item.unit,
        suppliers: Array.from(item.suppliers),
        deliveryCount: item.deliveryCount,
        totalQuantity: Number(item.totalQty.toFixed(3)),
        minUnitNet,
        avgUnitNet,
        maxUnitNet,
        totalNet: toNum2(item.totalNet),
        totalGross: toNum2(item.totalGross),
        priceSpreadPercent,
        lastDate: item.lastDate,
        currency: item.currency,
        categoryId: item.categoryId,
        departmentId: item.departmentId,
        categoryName: item.categoryName,
        departmentName: item.departmentName,
        itemType: item.itemType,
        usageTag: item.usageTag,
        alertCount: item.alertCount,
        sampleDocumentId: item.sampleDocumentId,
        sampleDocumentNumber: item.sampleDocumentNumber,
        sampleBbox: item.sampleBbox,
      };
    })
    .sort((a, b) => b.totalGross - a.totalGross || b.deliveryCount - a.deliveryCount);
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[;"\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildLedgerCsv(records: IncomingDocumentRecord[]): string {
  const header = [
    'Data wystawienia',
    'Typ',
    'Numer dokumentu',
    'Dostawca',
    'NIP dostawcy',
    'Budowa',
    'Pozycje',
    'Razem Netto',
    'Razem VAT',
    'Razem Brutto',
    'Waluta',
    'Status audytu',
    'Status podpisu',
    'Wprowadził',
    'Alerty zasad budowy',
    'Ścieżka przetwarzania',
    'Wzorzec',
  ];

  const lines = records.map((rec) =>
    [
      rec.dokument.dataWystawienia,
      rec.dokument.typ,
      rec.dokument.numer,
      rec.dostawca.nazwa,
      rec.dostawca.nip,
      extractSiteLabel(rec),
      rec.tabelaPozycji.length,
      rec.podsumowanie.razemNetto !== null ? rec.podsumowanie.razemNetto.toFixed(2) : '',
      rec.podsumowanie.razemVat !== null ? rec.podsumowanie.razemVat.toFixed(2) : '',
      rec.podsumowanie.razemBrutto !== null ? rec.podsumowanie.razemBrutto.toFixed(2) : '',
      rec.dokument.waluta,
      rec.audytMatematyczny.status,
      getDocumentApprovalStatus(rec),
      rec.obiegPodpisow?.wprowadzil.osoba ?? '',
      rec.kontrolaZasadBudowy?.naruszenia.length ?? 0,
      rec.meta.routingPath,
      `${rec.meta.templateName} v${rec.meta.templateVersion}`,
    ]
      .map(escapeCsvCell)
      .join(';')
  );

  return `\uFEFF${[header.map(escapeCsvCell).join(';'), ...lines].join('\r\n')}`;
}

export function buildCatalogLinesCsv(rows: FlattenedLineRecord[]): string {
  const header = [
    'Data',
    'Numer dokumentu',
    'Typ',
    'Dostawca',
    'NIP',
    'Budowa',
    'Lp',
    'Kod',
    'Nazwa towaru / usługi',
    'Kod kategorii',
    'Dział',
    'Podkategoria',
    'Rodzaj',
    'Ilość',
    'J.m.',
    'Cena jedn. netto',
    'Wartość netto',
    'Stawka VAT',
    'Kwota VAT',
    'Wartość brutto',
    'Waluta',
  ];

  const lines = rows.map((r) =>
    [
      r.issueDate,
      r.documentNumber,
      r.documentType,
      r.supplierName,
      r.supplierNip,
      r.siteName,
      r.lp,
      r.code,
      r.productName,
      r.categoryId,
      r.departmentName,
      r.categoryName,
      r.itemType,
      r.quantity ?? '',
      r.unit,
      r.unitNetPrice !== null ? r.unitNetPrice.toFixed(2) : '',
      r.netValue !== null ? r.netValue.toFixed(2) : '',
      r.vatRate,
      r.vatValue !== null ? r.vatValue.toFixed(2) : '',
      r.grossValue !== null ? r.grossValue.toFixed(2) : '',
      r.currency,
    ]
      .map(escapeCsvCell)
      .join(';')
  );

  return `\uFEFF${[header.map(escapeCsvCell).join(';'), ...lines].join('\r\n')}`;
}
