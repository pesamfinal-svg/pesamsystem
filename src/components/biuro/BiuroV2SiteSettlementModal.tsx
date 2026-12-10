// src/components/biuro/BiuroV2SiteSettlementModal.tsx
//
// Modal „Rozlicz budowę (Tryb V2 — Cebula A2A)”:
// - Krok 0: wyświetla się WYŁĄCZNIE wtedy, gdy na Fakturze Końcowej dostawcy widnieje
//   nowa, niepotwierdzona jeszcze przez Biuro nazwa budowy (z podpowiedzią z WZ kierowców).
// - Po potwierdzeniu uruchamia Cebulę A2A (Warstwa 0 zł -> Pracownicy Flash -> Mózg 3.1 Pro / 4 Carbon -> Krytyk 0 zł)
//   i prezentuje podsumowanie: zamknięte automatycznie na zielono, gotowe do 1-kliku w Messengerze oraz blokady cenowe.

'use client';

import React, { useEffect, useState } from 'react';
import type {
  SettleSiteV2Response,
  UnconfirmedInvoiceSiteAliasItem,
} from '@/types/biuro/knowledgeGraph.types';

interface SiteOption {
  id: string;
  name: string;
  location?: string;
}

interface Props {
  isOpen: boolean;
  siteId: string;
  siteName: string;
  sites: SiteOption[];
  onClose: () => void;
  onCompleted: () => void;
  onOpenMessenger?: () => void;
  getIdToken?: () => Promise<string | null>;
}

export default function BiuroV2SiteSettlementModal({
  isOpen,
  siteId,
  siteName,
  sites,
  onClose,
  onCompleted,
  onOpenMessenger,
  getIdToken,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [bootstrapping, setBootstrapping] = useState(false);
  const [bootstrapMsg, setBootstrapMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SettleSiteV2Response | null>(null);
  const [selectedAliasTargets, setSelectedAliasTargets] = useState<Record<string, string>>({});

  const runBootstrapExistingDocs = async () => {
    setBootstrapping(true);
    setBootstrapMsg(null);
    setError(null);
    try {
      const token = getIdToken ? await getIdToken() : null;
      const res = await fetch('/api/biuro/v2/bootstrap-graph', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          siteId,
          maxDocs: 25,
          forceRefresh: false,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        enrichedCount?: number;
        alreadyInGraphCount?: number;
        skippedCount?: number;
        error?: string;
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się zaindeksować istniejących dokumentów do V2.');
      }
      setBootstrapMsg(
        `⚡ Wzbogacono ze zdjęć/bazy do Grafu V2: ${json.enrichedCount ?? 0} nowych (już w Grafie: ${
          json.alreadyInGraphCount ?? 0
        }).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd indeksowania dokumentów do V2.');
    } finally {
      setBootstrapping(false);
    }
  };

  const runSettlement = async (
    confirmedAliases?: Array<{
      vendorNip: string;
      vendorName?: string | null;
      rawVendorPhrase: string;
      targetSiteId: string;
      targetSiteName: string;
    }>
  ) => {
    setLoading(true);
    setError(null);
    try {
      const token = getIdToken ? await getIdToken() : null;
      const res = await fetch('/api/biuro/v2/settle-site', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          siteId,
          confirmedInvoiceAliases: confirmedAliases,
        }),
      });
      const json = (await res.json()) as SettleSiteV2Response;
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Błąd rozliczania budowy w Trybie V2.');
      }
      setResult(json);

      if (json.step === 'NEEDS_FINAL_INVOICE_SITE_ALIAS_CONFIRMATION' && json.unconfirmedInvoiceSiteAliases) {
        const initMap: Record<string, string> = {};
        for (const item of json.unconfirmedInvoiceSiteAliases) {
          initMap[`${item.vendorNip}__${item.printedInvoiceSitePhrase}`] =
            item.suggestedSiteId || siteId;
        }
        setSelectedAliasTargets(initMap);
      } else if (json.step === 'SETTLEMENT_COMPLETED') {
        onCompleted();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nieznany błąd rozliczania V2.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !siteId) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      setResult(null);
      setError(null);
      setBootstrapMsg(null);
      void runSettlement();
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, siteId]);

  if (!isOpen) return null;

  const handleConfirmAliasesAndRun = () => {
    const items: UnconfirmedInvoiceSiteAliasItem[] = result?.unconfirmedInvoiceSiteAliases || [];
    const payload = items
      .map(item => {
        const key = `${item.vendorNip}__${item.printedInvoiceSitePhrase}`;
        const chosenId = selectedAliasTargets[key] || item.suggestedSiteId || siteId;
        const chosenSite = sites.find(s => s.id === chosenId);
        return {
          vendorNip: item.vendorNip,
          vendorName: item.vendorName,
          rawVendorPhrase: item.printedInvoiceSitePhrase,
          targetSiteId: chosenId,
          targetSiteName: chosenSite?.name || item.suggestedSiteName || siteName,
        };
      })
      .filter(x => Boolean(x.targetSiteId));

    void runSettlement(payload);
  };

  const greenList = result?.autoClosedGreenInvoices || [];
  const oneClickList = result?.needsOneClickMessengerInvoices || [];
  const blockedList = result?.blockedPriceIncreaseInvoices || [];
  const openList = result?.openUnmatchedInvoices || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Nagłówek */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-black uppercase">
                Tryb Alternatywny V2 · Cebula A2A
              </span>
              <h2 className="text-base font-black text-slate-900">Rozlicz budowę: {siteName}</h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Pierścień Budowy + Pierścień Kontrahenta (WZ, Rezerwacje i Umowy) · Warstwa 0 zł → Pracownicy Flash → Mózg 3.1 Pro / 4 Carbon → Krytyk 0 zł
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading || bootstrapping}
              onClick={async () => {
                await runBootstrapExistingDocs();
                await runSettlement();
              }}
              className="px-3 py-1.5 rounded-lg border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 text-xs font-bold text-indigo-900 cursor-pointer"
              title="Dociąga stare dokumenty i zdjęcia ze Storage dla tej budowy do Grafu V2 i uruchamia rozliczenie"
            >
              {bootstrapping ? 'Indeksuję zdjęcia/baze...' : '⚡ Dociągnij istniejące dokumenty + Odśwież'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Zamknij
            </button>
          </div>
        </div>

        {/* Treść */}
        <div className="p-5 overflow-y-auto space-y-4">
          {loading && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-6 text-center space-y-2">
              <div className="text-sm font-black text-indigo-900">
                Trwa analiza Grafu Wiedzy i rozliczanie budowy (V2)...
              </div>
              <p className="text-xs text-indigo-700">
                Dociągam istniejące dokumenty z bazy i zdjęć (WZ, Faktury, Umowy), sprawdzam aliasy budów Faktur Końcowych oraz uruchamiam Cebulę A2A.
              </p>
            </div>
          )}

          {bootstrapMsg && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-900">
              {bootstrapMsg}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-800">
              {error}
            </div>
          )}

          {/* KROK 0: Bramka Aliasów wyłącznie dla Faktur Końcowych */}
          {!loading && result?.step === 'NEEDS_FINAL_INVOICE_SITE_ALIAS_CONFIRMATION' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-1">
                <div className="font-black">
                  Krok 0: Potwierdź nazwy budów nadane przez dostawców na Fakturach Końcowych
                </div>
                <p>
                  Dokumenty WZ od kierowców mają już wybraną budowę z naszej listy — wykorzystaliśmy je poniżej jako podpowiedź. Po potwierdzeniu system zapamięta te nazwy na stałe dla danego kontrahenta.
                </p>
              </div>

              <div className="space-y-2.5">
                {(result.unconfirmedInvoiceSiteAliases || []).map(item => {
                  const key = `${item.vendorNip}__${item.printedInvoiceSitePhrase}`;
                  return (
                    <div
                      key={`${item.invoiceId}-${key}`}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-bold text-slate-900">
                          {item.vendorName}{' '}
                          <span className="font-mono text-slate-500">({item.invoiceNumber})</span>
                        </div>
                        <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-mono text-xs font-black text-indigo-700">
                          Opis na FV: „{item.printedInvoiceSitePhrase}”
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600">{item.suggestionEvidence}</p>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold text-slate-700">Nasza budowa:</span>
                        <select
                          value={selectedAliasTargets[key] || ''}
                          onChange={e =>
                            setSelectedAliasTargets(prev => ({ ...prev, [key]: e.target.value }))
                          }
                          className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                        >
                          <option value="">— Wybierz oficjalną budowę —</option>
                          {sites.map(s => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleConfirmAliasesAndRun}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer"
                >
                  Zatwierdź aliasy dostawców i uruchom Cebulę A2A →
                </button>
              </div>
            </div>
          )}

          {/* WYNIK ROZLICZENIA */}
          {!loading && result?.step === 'SETTLEMENT_COMPLETED' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <div className="text-[10px] font-black uppercase text-emerald-700">Zielony Automat</div>
                  <div className="text-xl font-black font-mono text-emerald-900">{greenList.length}</div>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <div className="text-[10px] font-black uppercase text-amber-700">Do 1-kliku (Messenger)</div>
                  <div className="text-xl font-black font-mono text-amber-900">{oneClickList.length}</div>
                </div>
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3">
                  <div className="text-[10px] font-black uppercase text-rose-700">Blokada ceny (+0,01 zł)</div>
                  <div className="text-xl font-black font-mono text-rose-900">{blockedList.length}</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[10px] font-black uppercase text-slate-600">Otwarte / Brak WZ</div>
                  <div className="text-xl font-black font-mono text-slate-800">{openList.length}</div>
                </div>
              </div>

              {greenList.length > 0 && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs font-semibold text-emerald-900">
                  ✅ Zielone rozliczenia ({greenList.length}) zostały automatycznie zapisane w bazie (Graf V2 + rozliczenie WZ/Faktur).
                </div>
              )}

              {typeof result.enrichedBeforeRunCount === 'number' && result.enrichedBeforeRunCount > 0 && (
                <div className="text-[11px] text-slate-500">
                  Przed rozliczeniem dociągnięto w locie {result.enrichedBeforeRunCount} dokument(ów) do Grafu V2.
                </div>
              )}

              {[...oneClickList, ...blockedList, ...greenList, ...openList].map(item => (
                <div
                  key={item.invoiceNodeId}
                  className={`rounded-xl border p-3.5 space-y-1.5 ${
                    item.status === 'AUTO_CLOSED_GREEN'
                      ? 'border-emerald-200 bg-emerald-50/40'
                      : item.status === 'NEEDS_ONE_CLICK_MESSENGER'
                      ? 'border-amber-200 bg-amber-50/50'
                      : item.status === 'BLOCKED_PRICE_INCREASE'
                      ? 'border-rose-200 bg-rose-50/50'
                      : 'border-slate-200 bg-slate-50/50'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-black text-slate-900">
                      {item.invoiceNumber}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {item.brainModelUsed && (
                        <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-mono text-slate-600">
                          {item.brainModelUsed}
                          {item.escalatedToCarbon ? ' (asekuracja Carbon)' : ''}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-white border border-slate-200 text-slate-800">
                        {item.status}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">{item.humanExplanationPl}</p>
                </div>
              ))}

              {oneClickList.length > 0 && onOpenMessenger && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenMessenger();
                    }}
                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black cursor-pointer"
                  >
                    Otwórz sprawy 1-kliku w Messengerze Decyzji →
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
