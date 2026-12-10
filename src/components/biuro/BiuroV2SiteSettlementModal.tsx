// src/components/biuro/BiuroV2SiteSettlementModal.tsx
//
// Modal „Rozlicz budowę (Tryb V2 — Cebula A2A)”:
// - Krok 0: wyświetla się WYŁĄCZNIE wtedy, gdy na Fakturze Końcowej dostawcy widnieje
//   nowa, niepotwierdzona jeszcze przez Biuro nazwa budowy (z podpowiedzią z WZ kierowców).
// - Po potwierdzeniu uruchamia Cebulę A2A (Warstwa 0 zł -> Pracownicy Flash -> Mózg 3.1 Pro / 4 Carbon -> Krytyk 0 zł)
//   i prezentuje podsumowanie: zamknięte automatycznie na zielono, gotowe do 1-kliku w Messengerze oraz blokady cenowe.

'use client';

import React, { useEffect, useRef, useState } from 'react';
import type {
  SettleSiteV2Response,
  UnconfirmedInvoiceSiteAliasItem,
} from '@/types/biuro/knowledgeGraph.types';

interface ProgressLogEntry {
  time: string;
  message: string;
}

function formatElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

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
  const [elapsedSec, setElapsedSec] = useState(0);
  const [currentStage, setCurrentStage] = useState<string | null>(null);
  const [progressLogs, setProgressLogs] = useState<ProgressLogEntry[]>([]);
  const [lastPingSecAgo, setLastPingSecAgo] = useState(0);
  const lastPingMsRef = useRef<number>(Date.now());
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!loading && !bootstrapping) {
      setElapsedSec(0);
      setLastPingSecAgo(0);
      return;
    }
    const started = Date.now();
    lastPingMsRef.current = started;
    setElapsedSec(0);
    setLastPingSecAgo(0);
    const id = setInterval(() => {
      const now = Date.now();
      setElapsedSec(Math.floor((now - started) / 1000));
      setLastPingSecAgo(Math.floor((now - lastPingMsRef.current) / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, [loading, bootstrapping]);

  const appendProgressLog = (message: string) => {
    const now = new Date();
    const time = now.toLocaleTimeString('pl-PL', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setCurrentStage(message);
    setProgressLogs(prev => [...prev.slice(-14), { time, message }]);
  };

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
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 295_000);

    setLoading(true);
    setError(null);
    setProgressLogs([]);
    setCurrentStage('Łączę z serwerem V2...');

    try {
      const token = getIdToken ? await getIdToken() : null;
      const res = await fetch('/api/biuro/v2/settle-site', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          siteId,
          stream: true,
          skipBootstrap: Boolean(confirmedAliases && confirmedAliases.length > 0),
          confirmedInvoiceAliases: confirmedAliases,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/x-ndjson') || !res.body) {
        const json = (await res.json().catch(() => null)) as SettleSiteV2Response | null;
        if (!res.ok || !json?.success) {
          throw new Error(json?.error || `Błąd serwera (${res.status}) podczas rozliczania V2.`);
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
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalResult: SettleSiteV2Response | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        lastPingMsRef.current = Date.now();
        setLastPingSecAgo(0);
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          let evt: {
            type?: string;
            message?: string;
            data?: SettleSiteV2Response;
            error?: string;
          };
          try {
            evt = JSON.parse(trimmed);
          } catch {
            continue;
          }
          if (evt.type === 'progress' && evt.message) {
            appendProgressLog(evt.message);
          } else if (evt.type === 'error') {
            throw new Error(evt.error || 'Błąd rozliczania budowy w Trybie V2.');
          } else if (evt.type === 'result' && evt.data) {
            finalResult = evt.data;
          }
        }
      }

      if (!finalResult) {
        throw new Error('Połączenie ze strumieniem V2 zostało przerwane przed otrzymaniem wyniku.');
      }
      if (!finalResult.success) {
        throw new Error(finalResult.error || 'Błąd rozliczania budowy w Trybie V2.');
      }

      setResult(finalResult);
      if (
        finalResult.step === 'NEEDS_FINAL_INVOICE_SITE_ALIAS_CONFIRMATION' &&
        finalResult.unconfirmedInvoiceSiteAliases
      ) {
        const initMap: Record<string, string> = {};
        for (const item of finalResult.unconfirmedInvoiceSiteAliases) {
          initMap[`${item.vendorNip}__${item.printedInvoiceSitePhrase}`] =
            item.suggestedSiteId || siteId;
        }
        setSelectedAliasTargets(initMap);
      } else if (finalResult.step === 'SETTLEMENT_COMPLETED') {
        onCompleted();
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setError(
          timedOut
            ? 'Przekroczono limit czasu (ok. 5 min) oczekiwania na odpowiedź serwera. Spróbuj ponownie lub rozlicz pojedynczą fakturę.'
            : 'Analiza została przerwana.'
        );
      } else {
        setError(err instanceof Error ? err.message : 'Nieznany błąd rozliczania V2.');
      }
    } finally {
      clearTimeout(timeoutId);
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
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
      abortRef.current?.abort();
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
              onClick={() => {
                abortRef.current?.abort();
                onClose();
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Zamknij
            </button>
          </div>
        </div>

        {/* Treść */}
        <div className="p-5 overflow-y-auto space-y-4">
          {loading && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="inline-block h-3.5 w-3.5 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin" />
                  <span className="text-sm font-black text-indigo-900">
                    Trwa analiza Grafu Wiedzy i rozliczanie budowy (V2)...
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-white border border-indigo-200 font-mono text-xs font-bold text-indigo-800">
                    ⏱ {formatElapsed(elapsedSec)}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                      lastPingSecAgo > 20
                        ? 'bg-amber-50 border-amber-300 text-amber-800'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    }`}
                  >
                    {lastPingSecAgo > 20
                      ? `Brak sygnału od ${lastPingSecAgo}s`
                      : 'Połączenie aktywne'}
                  </span>
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="px-2.5 py-0.5 rounded-md border border-rose-300 bg-white hover:bg-rose-50 text-[11px] font-bold text-rose-700 cursor-pointer"
                  >
                    Przerwij
                  </button>
                </div>
              </div>

              <div className="rounded-lg bg-white/80 border border-indigo-100 px-3 py-2 text-xs font-semibold text-indigo-900">
                {currentStage || 'Inicjalizacja analizy...'}
              </div>

              {progressLogs.length > 0 && (
                <div className="max-h-36 overflow-y-auto rounded-lg bg-slate-900/95 px-3 py-2 font-mono text-[11px] text-slate-200 space-y-1">
                  {progressLogs.map((entry, idx) => (
                    <div key={`${entry.time}-${idx}`} className="flex gap-2">
                      <span className="text-slate-400 shrink-0">[{entry.time}]</span>
                      <span className="break-words">{entry.message}</span>
                    </div>
                  ))}
                </div>
              )}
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
