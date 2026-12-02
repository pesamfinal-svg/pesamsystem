// src/lib/biuro/document-labels.ts
// Wspólne etykiety i klasy stylów dla typów dokumentów (Zakupowa/Usługowa) i statusów rozliczeń.

import type { KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';

export type DocumentNature = 'MATERIAL_PURCHASE' | 'SUBCONTRACTOR_SERVICE' | 'MIXED' | 'UNKNOWN';

export function getDocumentNatureMeta(category?: DocumentNature | string | null) {
  if (category === 'SUBCONTRACTOR_SERVICE') {
    return {
      isService: true,
      shortLabel: 'Usługowa',
      invoiceBadgeLabel: '👷 Usługowa (Podwykonawca)',
      wzBadgeLabel: '🛠️ Usługowa',
      badgeClass: 'bg-indigo-100 text-indigo-800 border border-indigo-300',
    };
  }
  return {
    isService: false,
    shortLabel: 'Zakupowa',
    invoiceBadgeLabel: '📦 Zakupowa (Materiały)',
    wzBadgeLabel: '📦 Materiałowa',
    badgeClass: 'bg-sky-100 text-sky-900 border border-sky-300',
  };
}

export function getInvoiceStatusMeta(status: KSeFMatchResult['overall_status'] | string) {
  switch (status) {
    case 'FULLY_MATCHED':
      return {
        shortLabel: '✅ Rozliczona z WZ',
        bannerLabel: '✅ W pełni rozliczona z dokumentami WZ',
        pillClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
        bannerClass: 'bg-emerald-50 border-emerald-300 text-emerald-900',
        badgeClass: 'bg-emerald-600 text-white',
      };
    case 'DIRECT_INVOICE_VOICE_CONFIRMED':
      return {
        shortLabel: '🎙️ Zakup kierowcy (potw. głosem)',
        bannerLabel: '🎙️ Zakup bezpośredni bez WZ — potwierdzony meldunkiem kierowcy',
        pillClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
        bannerClass: 'bg-emerald-50 border-emerald-400 text-emerald-950',
        badgeClass: 'bg-emerald-700 text-white',
      };
    case 'DIRECT_INVOICE_APPROVED':
      return {
        shortLabel: '✅ Zakup bezpośredni (zatw.)',
        bannerLabel: '✅ Zatwierdzono ręcznie jako zakup bezpośredni na fakturę (bez WZ)',
        pillClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
        bannerClass: 'bg-emerald-50 border-emerald-300 text-emerald-900',
        badgeClass: 'bg-emerald-600 text-white',
      };
    case 'SUBCONTRACTOR_SERVICE_PENDING':
      return {
        shortLabel: '⏳ Usługa — do zatwierdzenia',
        bannerLabel: '👷 Faktura Podwykonawcy (Usługa — nie wymaga dokumentu WZ)',
        pillClass: 'bg-indigo-100 text-indigo-800 border-indigo-300',
        bannerClass: 'bg-indigo-50 border-indigo-300 text-indigo-950',
        badgeClass: 'bg-indigo-600 text-white',
      };
    case 'SUBCONTRACTOR_SERVICE_APPROVED':
      return {
        shortLabel: '✅ Usługa zatwierdzona',
        bannerLabel: '👷✅ Faktura Podwykonawcy zatwierdzona na budowę (bez WZ)',
        pillClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
        bannerClass: 'bg-emerald-50 border-emerald-300 text-emerald-900',
        badgeClass: 'bg-emerald-600 text-white',
      };
    case 'PARTIAL_MATCH':
      return {
        shortLabel: '⚠️ Częściowe WZ',
        bannerLabel: '⚠️ Częściowe pokrycie WZ — brakuje części dostaw',
        pillClass: 'bg-amber-100 text-amber-900 border-amber-300',
        bannerClass: 'bg-amber-50 border-amber-400 text-amber-950',
        badgeClass: 'bg-amber-600 text-white',
      };
    case 'PRICE_DISCREPANCY':
      return {
        shortLabel: '🚨 Różnica cenowa',
        bannerLabel: '🚨 Wykryto przekroczenie tolerancji cenowej względem WZ',
        pillClass: 'bg-rose-100 text-rose-800 border-rose-300',
        bannerClass: 'bg-rose-50 border-rose-400 text-rose-950',
        badgeClass: 'bg-rose-600 text-white',
      };
    default:
      return {
        shortLabel: '❌ Brak WZ',
        bannerLabel: '❌ Brak pasujących WZ i brak meldunku kierowcy w bazie',
        pillClass: 'bg-rose-100 text-rose-800 border-rose-300',
        bannerClass: 'bg-rose-50 border-rose-300 text-rose-900',
        badgeClass: 'bg-rose-700 text-white',
      };
  }
}
