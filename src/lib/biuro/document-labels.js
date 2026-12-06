"use strict";
// src/lib/biuro/document-labels.ts
// Wspólne etykiety i klasy stylów dla typów dokumentów (Zakupowa/Usługowa) i statusów rozliczeń.
Object.defineProperty(exports, "__esModule", { value: true });
exports.isSubcontractorInvoice = isSubcontractorInvoice;
exports.isWithWzInvoice = isWithWzInvoice;
exports.isDirectNoWzInvoice = isDirectNoWzInvoice;
exports.isNeedsClassificationInvoice = isNeedsClassificationInvoice;
exports.getDocumentNatureMeta = getDocumentNatureMeta;
exports.getInvoiceStatusMeta = getInvoiceStatusMeta;
exports.getSiteConfidenceMeta = getSiteConfidenceMeta;
function isSubcontractorInvoice(inv) {
    return (inv.billing_bucket === 'SUBCONTRACTOR' ||
        inv.overall_status === 'SUBCONTRACTOR_SERVICE_PENDING' ||
        inv.overall_status === 'SUBCONTRACTOR_SERVICE_APPROVED' ||
        inv.invoice_category === 'SUBCONTRACTOR_SERVICE');
}
function isWithWzInvoice(inv) {
    if (isSubcontractorInvoice(inv))
        return false;
    if (inv.billing_bucket === 'WITH_WZ')
        return true;
    if (inv.billing_bucket === 'DIRECT_NO_WZ' || inv.billing_bucket === 'NEEDS_CLASSIFICATION') {
        return false;
    }
    return (inv.overall_status === 'FULLY_MATCHED' ||
        inv.overall_status === 'PARTIAL_MATCH' ||
        inv.overall_status === 'PRICE_DISCREPANCY');
}
function isDirectNoWzInvoice(inv) {
    if (isSubcontractorInvoice(inv))
        return false;
    if (inv.billing_bucket === 'DIRECT_NO_WZ')
        return true;
    if (inv.billing_bucket === 'WITH_WZ' || inv.billing_bucket === 'NEEDS_CLASSIFICATION') {
        return false;
    }
    return (inv.overall_status === 'DIRECT_INVOICE_VOICE_CONFIRMED' ||
        inv.overall_status === 'DIRECT_INVOICE_APPROVED');
}
function isNeedsClassificationInvoice(inv) {
    if (isSubcontractorInvoice(inv))
        return false;
    if (isWithWzInvoice(inv) || isDirectNoWzInvoice(inv))
        return false;
    return inv.billing_bucket === 'NEEDS_CLASSIFICATION' || inv.overall_status === 'MISSING_WZ_ITEMS';
}
function getDocumentNatureMeta(category) {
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
function getInvoiceStatusMeta(status, billingBucket) {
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
            if (billingBucket === 'WITH_WZ') {
                return {
                    shortLabel: '⏳ Oczekuje na WZ',
                    bannerLabel: '⏳ Dostawca wystawia WZ — w bazie brak jeszcze skanów WZ dla tej faktury',
                    pillClass: 'bg-amber-100 text-amber-900 border-amber-300',
                    bannerClass: 'bg-amber-50 border-amber-300 text-amber-950',
                    badgeClass: 'bg-amber-600 text-white',
                };
            }
            return {
                shortLabel: '❓ Do wyjaśnienia',
                bannerLabel: '❓ Do wyjaśnienia trybu (brak WZ i brak nagrania kierowcy)',
                pillClass: 'bg-rose-100 text-rose-800 border-rose-300',
                bannerClass: 'bg-rose-50 border-rose-300 text-rose-900',
                badgeClass: 'bg-rose-700 text-white',
            };
    }
}
function getSiteConfidenceMeta(confidence, method, resolutionSource) {
    if (confidence === undefined || confidence === null) {
        if (resolutionSource === 'MANUAL' || resolutionSource === 'DRIVER_VOICE_ANCHOR') {
            return {
                label: '100%',
                badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                tooltip: 'Pewne przypisanie (ręczne lub z nagrania kierowcy)',
            };
        }
        return null;
    }
    if (confidence <= 0)
        return null;
    if (confidence >= 90) {
        return {
            label: "".concat(Math.round(confidence), "%"),
            badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
            tooltip: resolutionSource === 'MANUAL'
                ? 'Przypisano ręcznie'
                : resolutionSource === 'DRIVER_VOICE_ANCHOR'
                    ? 'Potwierdzono z nagrania kierowcy'
                    : 'Dokładne dopasowanie nazwy budowy',
        };
    }
    if (confidence >= 75) {
        var suffix = method === 'ALIAS' ? 'Alias' : 'Odmiana';
        return {
            label: "".concat(Math.round(confidence), "% \u00B7 ").concat(suffix),
            badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
            tooltip: method === 'ALIAS'
                ? 'Dopasowano na podstawie zapamiętanego aliasu budowy'
                : 'Dopasowano przez polską odmianę lub przedrostek nazwy',
        };
    }
    var reason = method === 'REPEATER'
        ? 'Odzyskano w II przebiegu przez SiteRepeaterAgent — warto zweryfikować oryginał'
        : method === 'AMBIGUOUS'
            ? 'Niejednoznaczna nazwa budowy — wymaga wskazania z listy'
            : 'Dopasowano z literówki OCR — warto sprawdzić oryginał';
    return {
        label: "".concat(Math.round(confidence), "% \u00B7 Warto sprawdzi\u0107"),
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
        tooltip: reason,
    };
}
