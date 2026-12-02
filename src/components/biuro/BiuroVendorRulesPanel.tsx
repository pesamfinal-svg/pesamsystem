// src/components/biuro/BiuroVendorRulesPanel.tsx
'use client';

import React, { useEffect, useState } from 'react';
import type { VendorBillingMode, VendorNaturalRule } from '@/types/biuro/vendorRule.types';

const MODE_META: Record<VendorBillingMode, { label: string; badgeClass: string }> = {
  REQUIRE_WZ_REF: {
    label: '📦 WZ na fakturze (wymagane numery WZ)',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  },
  AGGREGATE_WZ_NO_REF: {
    label: '🧮 Zbiorcza do WZ (bez numerów WZ na FV)',
    badgeClass: 'bg-sky-100 text-sky-900 border-sky-300',
  },
  DIRECT_NO_WZ: {
    label: '🎙️ Zakup bezpośredni (bez WZ)',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
  },
  SUBCONTRACTOR_SERVICE: {
    label: '👷 Usługa podwykonawcy (bez WZ)',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-300',
  },
};

const EXAMPLES = [
  'CMB wystawia WZ, a później fakturę do WZ i wypisuje numery WZ na fakturze.',
  'Ogrodnik wystawia WZ, a później fakturę zbiorczą nie wyszczególniając numerów WZ, tylko sumuje pozycje z podziałem na budowy.',
  'Orlen — zakupy paliwa bezpośrednio na fakturę, nigdy nie ma dokumentu WZ.',
];

export default function BiuroVendorRulesPanel() {
  const [rules, setRules] = useState<VendorNaturalRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [ruleText, setRuleText] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [vendorNip, setVendorNip] = useState('');
  const [wzMode, setWzMode] = useState<VendorBillingMode | ''>('');
  const [splitBySite, setSplitBySite] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRules = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/biuro/vendor-rules');
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setRules(json.data);
      }
    } catch {
      setRules([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRules();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleText.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/biuro/vendor-rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rule_text_pl: ruleText.trim(),
          vendor_name_pattern: vendorName.trim() || undefined,
          vendor_nip: vendorNip.trim() || undefined,
          wz_mode: wzMode || undefined,
          split_by_site: splitBySite,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się zapisać reguły.');
      }
      setRuleText('');
      setVendorName('');
      setVendorNip('');
      setWzMode('');
      setSplitBySite(false);
      await loadRules();
    } catch (err: any) {
      setError(err?.message || 'Błąd zapisu.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Usunąć tę regułę dostawcy?')) return;
    await fetch(`/api/biuro/vendor-rules?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadRules();
  };

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
      <div>
        <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
          <span>🧠</span> Reguły Rozliczania Dostawców (Język Naturalny dla AI)
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Opisz zwykłym językiem polskim, jak dany dostawca wystawia WZ i faktury. System automatycznie przekaże tę wiedzę agentom czytającym PDF oraz silnikowi parowania faktur z WZ.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700 block">
            Instrukcja w języku naturalnym *
          </label>
          <textarea
            rows={3}
            value={ruleText}
            onChange={(e) => setRuleText(e.target.value)}
            placeholder="Np. Ogrodnik wystawia WZ, a później fakturę zbiorczą nie wyszczególniając WZ, tylko sumuje wszystkie pozycje z podziałem na budowy."
            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 outline-none"
          />
          <div className="flex flex-wrap gap-1.5 pt-1">
            <span className="text-[11px] text-slate-500 font-semibold">Przykłady:</span>
            {EXAMPLES.map((ex, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setRuleText(ex)}
                className="px-2 py-0.5 bg-white hover:bg-blue-50 border border-slate-200 rounded-lg text-[10px] text-slate-600 cursor-pointer transition"
              >
                + {ex.slice(0, 42)}...
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="text-[11px] font-bold text-slate-600 block mb-1">Dostawca (opcjonalnie — AI wykryje)</label>
            <input
              type="text"
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
              placeholder="np. CMB, OGRODNIK"
              className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-600 block mb-1">NIP (opcjonalnie)</label>
            <input
              type="text"
              value={vendorNip}
              onChange={(e) => setVendorNip(e.target.value)}
              placeholder="np. 8722410651"
              className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-mono"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-600 block mb-1">Tryb rozliczenia (opcjonalnie)</label>
            <select
              value={wzMode}
              onChange={(e) => setWzMode(e.target.value as VendorBillingMode | '')}
              className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs"
            >
              <option value="">✨ Wykryj automatycznie z tekstu</option>
              <option value="REQUIRE_WZ_REF">📦 WZ wypisane na fakturze</option>
              <option value="AGGREGATE_WZ_NO_REF">🧮 Zbiorcza do WZ (bez nr WZ)</option>
              <option value="DIRECT_NO_WZ">🎙️ Zakup bezpośredni (bez WZ)</option>
              <option value="SUBCONTRACTOR_SERVICE">👷 Usługa podwykonawcy (bez WZ)</option>
            </select>
          </div>
          <div className="flex items-end pb-1">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={splitBySite}
                onChange={(e) => setSplitBySite(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Podział na budowy na FV</span>
            </label>
          </div>
        </div>

        {error && (
          <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl font-semibold">
            ⚠️ {error}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || !ruleText.trim()}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer transition"
          >
            {saving ? '⏳ Zapisywanie i analiza AI...' : '➕ Zapisz regułę dostawcy'}
          </button>
        </div>
      </form>

      <div className="space-y-2">
        <div className="text-xs font-extrabold text-slate-800">
          Aktywne reguły dostawców ({rules.length})
        </div>
        {loading ? (
          <p className="text-xs text-slate-400">Ładowanie reguł...</p>
        ) : rules.length === 0 ? (
          <div className="p-6 text-center bg-slate-50 border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
            Brak zdefiniowanych reguł. Dodaj pierwszą instrukcję powyżej (np. dla CMB lub Ogrodnika).
          </div>
        ) : (
          <div className="space-y-2">
            {rules.map((r) => {
              const meta = MODE_META[r.wz_mode] || MODE_META.AGGREGATE_WZ_NO_REF;
              return (
                <div
                  key={r.id}
                  className="p-3.5 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-black text-xs text-slate-900 px-2 py-0.5 bg-slate-100 rounded">
                        {r.vendor_name_pattern}
                      </span>
                      {r.vendor_nip && (
                        <span className="font-mono text-[11px] text-slate-500">NIP: {r.vendor_nip}</span>
                      )}
                      <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${meta.badgeClass}`}>
                        {meta.label}
                      </span>
                      {r.split_by_site && (
                        <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200 text-[10px] font-bold">
                          📍 Podział na budowy
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-700">{r.rule_text_pl}</p>
                  </div>

                  {r.id && (
                    <button
                      type="button"
                      onClick={() => handleDelete(r.id!)}
                      className="px-2.5 py-1 bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 rounded-lg text-[11px] font-bold cursor-pointer transition shrink-0"
                    >
                      🗑️ Usuń
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
