'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Loader2, ShieldAlert, Trash2, X } from 'lucide-react';
import { clearAllDocumentOriginalFiles } from '@/lib/fintable/documentImageStore';

interface AdminDataResetModalProps {
  getAuthToken: () => Promise<string | null>;
  onResetComplete: () => void;
  onClose: () => void;
}

interface ResetTargetMeta {
  id: string;
  label: string;
  description: string;
  dangerLevel: 'NORMAL' | 'HIGH';
  defaultChecked: boolean;
}

const RESET_TARGETS: ResetTargetMeta[] = [
  {
    id: 'ingest_tasks',
    label: 'Monitor zadań Android / Web (ingest_tasks)',
    description: 'Czyści historię zadań wgrywania oraz utknięte / błędne wpisy z Monitora zadań (nie usuwa poprawnych dokumentów WZ/FV).',
    dangerLevel: 'NORMAL',
    defaultChecked: true,
  },
  {
    id: 'fintable_exception_documents',
    label: 'Wyjątki odczytu / do Fiszek (fintable_documents — tylko wyjątki)',
    description: 'Usuwa wyłącznie dokumenty widoczne jako wyjątki (nowy schemat, błąd kwot/VAT, korekta księgowa, brak przypisanej budowy). Poprawne WZ/FV zostają.',
    dangerLevel: 'NORMAL',
    defaultChecked: false,
  },
  {
    id: 'os_messenger_messages',
    label: 'Wiadomości z Messengera (os_messenger_messages)',
    description: 'Usuwa wszystkie wątki rozmów, ponaglenia o podpis i testowe wiadomości (zostawia dokumenty WZ/FV).',
    dangerLevel: 'NORMAL',
    defaultChecked: true,
  },
  {
    id: 'doc_messenger_notes',
    label: 'Notatki Messengera w dokumentach WZ/FV (notatkiKomunikatora)',
    description: 'Czyści wyłącznie dopisane notatki z Messengera wewnątrz dokumentów — same WZ/FV zostają nietknięte!',
    dangerLevel: 'NORMAL',
    defaultChecked: false,
  },
  {
    id: 'doc_signatures',
    label: 'Podpisy i akceptacje na WZ/FV (obiegPodpisow / manager_signature)',
    description: 'Resetuje stan podpisu na dokumentach do ponownych testów — same WZ/FV zostają nietknięte!',
    dangerLevel: 'NORMAL',
    defaultChecked: false,
  },
  {
    id: 'site_dossier_ledger_only',
    label: 'Tylko Księga / Łańcuch Wiedzy SHA-256 (site_dossiers/*/ledger)',
    description: 'Usuwa wyłącznie wpisy Księgi (bloki SHA-256), zostawiając teczki JSON budów i dokumenty WZ/FV.',
    dangerLevel: 'NORMAL',
    defaultChecked: false,
  },
  {
    id: 'settlement_reports',
    label: 'Rozliczenia WZ ↔ FV i pieczątki (settlement_reports)',
    description: 'Historia parowań, pieczątek Biura/Dyrektora/Prezesa oraz powiadomień rozliczeniowych.',
    dangerLevel: 'NORMAL',
    defaultChecked: true,
  },
  {
    id: 'site_dossiers',
    label: 'Teczki JSON Budów i Łańcuch Wiedzy (site_dossiers + ledger)',
    description: 'Cała pamięć pochodna budów oraz bloki SHA-256 (przeliczą się na czysto po starcie).',
    dangerLevel: 'NORMAL',
    defaultChecked: true,
  },
  {
    id: 'executive_ai_reports',
    label: 'Historia Raportów AI (executive_ai_reports)',
    description: 'Wcześniej wygenerowane raporty zarządcze z wykresami.',
    dangerLevel: 'NORMAL',
    defaultChecked: true,
  },
  {
    id: 'executive_report_schemas',
    label: 'Zapisane Schematy Raportów AI (executive_report_schemas)',
    description: 'Własne szablony wymagań utworzone przez Dyrektora/Szefa.',
    dangerLevel: 'HIGH',
    defaultChecked: false,
  },
  {
    id: 'settlement_schemas',
    label: 'Schematy rozliczeń dostawców WZ ↔ FV (settlement_schemas)',
    description: 'Zapisane zasady parowania WZ ↔ FV i wyuczone aliasy nazw towarów (można je też usuwać pojedynczo w Kartoteki i OCR).',
    dangerLevel: 'HIGH',
    defaultChecked: false,
  },
  {
    id: 'site_dossier_taxonomy',
    label: 'Własne klucze taksonomii Teczki (site_dossier_taxonomy)',
    description: 'Resetuje słownik sekcji dodatkowych do 6 bazowych sekcji systemowych.',
    dangerLevel: 'HIGH',
    defaultChecked: false,
  },
  {
    id: 'fintable_documents',
    label: 'Dokumenty wgrane w QDŁATY OS (fintable_documents)',
    description: 'UWAGA: usuwa wgrane WZ/FV/Paragony z bazy JSON QDŁATY OS! Zostaw odznaczone, jeśli chcesz zachować WZ.',
    dangerLevel: 'HIGH',
    defaultChecked: false,
  },
  {
    id: 'fintable_context_documents',
    label: 'Umowy, aneksy i protokoły odbioru (fintable_context_documents)',
    description: 'UWAGA: usuwa wszystkie wgrane umowy podwykonawców, aneksy, zlecenia i protokoły odbioru (dokumenty niekosztowe z kreatora umów).',
    dangerLevel: 'HIGH',
    defaultChecked: false,
  },
  {
    id: 'document_links',
    label: 'Powiązania między dokumentami (document_links)',
    description: 'Czyści zapisane relacje i linki parujące faktury, WZ oraz rezerwacje.',
    dangerLevel: 'NORMAL',
    defaultChecked: false,
  },
  {
    id: 'biuro_originals_storage',
    label: 'Pliki skanów PDF/JPG/PNG w chmurze (Firebase Storage: biuro_originals/*)',
    description: 'UWAGA: usuwa fizyczne pliki wgranych skanów faktur, WZ, rezerwacji i umów z Firebase Storage.',
    dangerLevel: 'HIGH',
    defaultChecked: false,
  },
  {
    id: 'contractorTemplates',
    label: 'Testowe wzorce OCR dostawców (contractorTemplates + lokalna pamięć kategorii)',
    description: 'UWAGA: usuwa wyuczone wzorce dostawców (np. fikcyjne firmy testowe) oraz pamięć kategorii/zakładek Lupy w przeglądarce.',
    dangerLevel: 'HIGH',
    defaultChecked: false,
  },
  {
    id: 'documentAudits',
    label: 'Dokumenty / WZ z aplikacji kierowców (documentAudits)',
    description: 'UWAGA: usuwa dokumenty i WZ wgrane przez kierowców z aplikacji PESAM PLAC, widoczne w Dokumenty i Obieg oraz Koszty i Raporty!',
    dangerLevel: 'HIGH',
    defaultChecked: false,
  },
  {
    id: 'reconciled_deliveries',
    label: 'Starsza kolejka dostaw WZ (reconciled_deliveries)',
    description: 'UWAGA: usuwa historyczne rekordy dostaw WZ łączone z fakturami i wyświetlane w Dokumenty i Obieg oraz Koszty i Raporty!',
    dangerLevel: 'HIGH',
    defaultChecked: false,
  },
];

export const AdminDataResetModal: React.FC<AdminDataResetModalProps> = ({
  getAuthToken,
  onResetComplete,
  onClose,
}) => {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loadingCounts, setLoadingCounts] = useState(true);
  const [selected, setSelected] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(RESET_TARGETS.map((t) => [t.id, t.defaultChecked]))
  );
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [executing, setExecuting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const loadCounts = useCallback(async () => {
    setLoadingCounts(true);
    setErrorMsg(null);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/admin-reset', {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      const json = (await res.json()) as {
        success?: boolean;
        counts?: Record<string, number>;
        error?: string;
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Brak uprawnień lub błąd odczytu statystyk.');
      }
      setCounts(json.counts || {});
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd ładowania liczników.');
    } finally {
      setLoadingCounts(false);
    }
  }, [getAuthToken]);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts]);

  const activeTargets = RESET_TARGETS.filter((t) => selected[t.id]).map((t) => t.id);
  const canExecute =
    !executing &&
    activeTargets.length > 0 &&
    confirmPhrase.trim().toUpperCase() === 'WYCZYSC';

  const handleExecute = async () => {
    if (!canExecute) return;
    setExecuting(true);
    setErrorMsg(null);
    setResultMsg(null);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/admin-reset', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          targets: activeTargets,
          confirmPhrase: confirmPhrase.trim().toUpperCase(),
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        deletedCounts?: Record<string, number>;
        error?: string;
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się wyczyścić danych.');
      }
      const summary = Object.entries(json.deletedCounts || {})
        .map(([k, v]) => `${k}: ${v}`)
        .join(' · ');
      setResultMsg(`Wyczyszczono wybrane dane testowe (${summary}).`);
      setConfirmPhrase('');
      if (typeof window !== 'undefined') {
        if (activeTargets.includes('fintable_documents')) {
          try {
            localStorage.removeItem('fintable_incoming_documents_v1');
          } catch {
            // ignore storage quota/privacy errors
          }
          void clearAllDocumentOriginalFiles().catch(() => {});
        }
        if (activeTargets.includes('contractorTemplates')) {
          try {
            localStorage.removeItem('fintable_saved_templates_v2');
            localStorage.removeItem('fintable_category_memory_v1');
            localStorage.removeItem('fintable_visual_bookmarks_v1');
          } catch {
            // ignore
          }
        }
        if (activeTargets.includes('settlement_schemas')) {
          try {
            localStorage.removeItem('fintable_settlement_schemas_v1');
          } catch {
            // ignore
          }
        }
        window.dispatchEvent(
          new CustomEvent('pesam-admin-data-reset', { detail: { targets: activeTargets } })
        );
        window.dispatchEvent(new Event('pesam-acceptances-updated'));
      }
      await loadCounts();
      onResetComplete();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd podczas czyszczenia.');
    } finally {
      setExecuting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl max-h-[90vh] rounded-2xl bg-white border-2 border-rose-300 shadow-2xl overflow-hidden flex flex-col">
        <div className="bg-rose-900 text-white px-5 py-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-300" />
            <div>
              <h3 className="text-sm font-black">Strefa Admina: Wyczyść dane testowe</h3>
              <p className="text-[11px] text-rose-100">
                Przygotowanie systemu przed startem finalnym — operacja jest nieodwracalna.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-800">
              ❌ {errorMsg}
            </div>
          )}
          {resultMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-900">
              ✅ {resultMsg}
            </div>
          )}

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-950">
            <strong>🛡️ Zawsze chronione (NIGDY nie usuwane):</strong> Użytkownicy, Role, Budowy,
            Pracownicy oraz Ustawienia systemu.
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelected((prev) => ({
                  ...prev,
                  ingest_tasks: true,
                  os_messenger_messages: true,
                  settlement_reports: true,
                  site_dossiers: true,
                  executive_ai_reports: true,
                  fintable_documents: true,
                  fintable_context_documents: true,
                  document_links: true,
                  biuro_originals_storage: true,
                  documentAudits: true,
                  reconciled_deliveries: true,
                }));
              }}
              className="px-3 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-bold cursor-pointer"
            >
              Przygotuj czysty start (wszystkie dok., umowy, rezerwacje, skany i rozliczenia)
            </button>
            <button
              type="button"
              onClick={() => {
                setSelected((prev) => ({
                  ...prev,
                  contractorTemplates: !prev.contractorTemplates,
                  settlement_schemas: !prev.settlement_schemas,
                }));
              }}
              className="px-3 py-1.5 rounded-xl border border-rose-300 bg-white hover:bg-rose-50 text-rose-900 text-[11px] font-bold cursor-pointer"
            >
              + Zaznacz / odznacz wzorce OCR i schematy
            </button>
          </div>

          <div className="space-y-2">
            {RESET_TARGETS.map((t) => {
              const checked = Boolean(selected[t.id]);
              const count = counts[t.id];
              return (
                <label
                  key={t.id}
                  className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition ${
                    checked
                      ? t.dangerLevel === 'HIGH'
                        ? 'border-rose-400 bg-rose-50'
                        : 'border-amber-300 bg-amber-50/60'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setSelected((prev) => ({ ...prev, [t.id]: e.target.checked }))
                    }
                    className="mt-1"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-900">{t.label}</span>
                      <span className="font-mono text-[11px] font-black px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700">
                        {loadingCounts ? '...' : `${count ?? 0} dok.`}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">{t.description}</div>
                  </div>
                </label>
              );
            })}
          </div>

          <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-rose-900">
              <AlertTriangle className="h-4 w-4" />
              <span>Wpisz słowo <code className="bg-white px-1.5 py-0.5 rounded border border-rose-300">WYCZYSC</code> aby odblokować przycisk:</span>
            </div>
            <input
              type="text"
              value={confirmPhrase}
              onChange={(e) => setConfirmPhrase(e.target.value)}
              placeholder="WYCZYSC"
              className="w-full rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-mono font-bold uppercase tracking-wider"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 cursor-pointer"
          >
            Anuluj
          </button>
          <button
            type="button"
            disabled={!canExecute}
            onClick={() => void handleExecute()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 px-5 py-2 text-xs font-black text-white cursor-pointer disabled:opacity-40"
          >
            {executing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            <span>Wyczyść zaznaczone dane ({activeTargets.length})</span>
          </button>
        </div>
      </div>
    </div>
  );
};
