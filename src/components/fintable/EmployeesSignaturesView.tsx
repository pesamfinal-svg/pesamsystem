'use client';
import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  Edit3,
  FileSignature,
  Laptop,
  Loader2,
  Mail,
  Phone,
  Search,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { captureCurrentDeviceOrigin } from '@/lib/fintable/deviceInfo';
import {
  buildSignatureVectorFromDataUrl,
  buildSvgMarkup,
  matchReferenceAgainstCandidateVector,
  type SignatureAlignmentMetrics,
} from '@/lib/fintable/signatureEngine';
import type {
  EmployeeProfile,
  EmployeeSignatureReference,
  OperatorRole,
  PesamOsUserSummary,
} from '@/lib/fintable/types';
import { PesamUserPicker } from './PesamUserPicker';

interface EmployeesSignaturesViewProps {
  employees: EmployeeProfile[];
  pesamUsers?: PesamOsUserSummary[];
  isAdmin?: boolean;
  onAddEmployee: (employee: Omit<EmployeeProfile, 'id' | 'signatureReferences' | 'createdAtIso'>) => void;
  onUpdateEmployee: (
    employeeId: string,
    patch: Partial<
      Pick<EmployeeProfile, 'pesamUid' | 'name' | 'role' | 'phone' | 'email' | 'deviceLabel' | 'deviceId'>
    >
  ) => void;
  onDeleteEmployee: (employeeId: string) => void;
  onAddSignatureToEmployee: (employeeId: string, ref: EmployeeSignatureReference) => void;
  onDeleteSignatureFromEmployee: (employeeId: string, signatureId: string) => void;
}

const ROLE_LABELS: Record<OperatorRole, string> = {
  SZEF: 'Szef / Właściciel',
  KIEROWNIK: 'Kierownik budowy',
  BIURO: 'Biuro / Księgowość',
  ZAOPATRZENIE: 'Zaopatrzenie / Magazyn',
  PRACOWNIK: 'Pracownik / Odbiorca',
};

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Nie udało się wczytać pliku podpisu.'));
    reader.readAsDataURL(file);
  });
}

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

interface BenchMatchRow {
  employee: EmployeeProfile;
  signature: EmployeeSignatureReference;
  metrics: SignatureAlignmentMetrics;
  candWidth: number;
  candHeight: number;
  candSvgPath: string;
}

export function EmployeesSignaturesView({
  employees,
  pesamUsers = [],
  isAdmin = false,
  onAddEmployee,
  onUpdateEmployee,
  onDeleteEmployee,
  onAddSignatureToEmployee,
  onDeleteSignatureFromEmployee,
}: EmployeesSignaturesViewProps) {
  const [searchQuery, setSearchQuery] = useState('');

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<OperatorRole>('PRACOWNIK');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editDeviceLabel, setEditDeviceLabel] = useState('');

  // Upload signature directly to an employee
  const [uploadingForEmployeeId, setUploadingForEmployeeId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const employeeSigInputRef = useRef<HTMLInputElement | null>(null);

  // Interactive ICP matching test bench
  const [isMatchingBench, setIsMatchingBench] = useState(false);
  const [benchResults, setBenchResults] = useState<BenchMatchRow[] | null>(null);
  const [benchFileName, setBenchFileName] = useState<string>('');
  const benchInputRef = useRef<HTMLInputElement | null>(null);

  const currentDevice = useMemo(() => captureCurrentDeviceOrigin(), []);

  const totalSignatures = useMemo(
    () => employees.reduce((acc, e) => acc + e.signatureReferences.length, 0),
    [employees]
  );

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        (e.phone ?? '').toLowerCase().includes(q) ||
        (e.email ?? '').toLowerCase().includes(q) ||
        (e.deviceLabel ?? '').toLowerCase().includes(q) ||
        ROLE_LABELS[e.role].toLowerCase().includes(q)
    );
  }, [employees, searchQuery]);

  const linkedPesamUids = useMemo(
    () =>
      new Set(
        employees
          .map((e) => e.pesamUid)
          .filter((uid): uid is string => Boolean(uid))
      ),
    [employees]
  );

  const handleSelectPesamUser = (u: PesamOsUserSummary) => {
    if (linkedPesamUids.has(u.uid)) {
      setErrorMessage(`Użytkownik „${u.displayName}” jest już dodany w kartotece podpisów.`);
      return;
    }
    onAddEmployee({
      pesamUid: u.uid,
      name: u.displayName,
      role: u.operatorRole,
      ...(u.email ? { email: u.email } : {}),
    });
    setStatusMessage(
      `Dodano pracownika „${u.displayName}” z listy PESAM (rola: ${ROLE_LABELS[u.operatorRole]}).`
    );
    setErrorMessage(null);
  };

  const startEdit = (emp: EmployeeProfile) => {
    setEditingId(emp.id);
    setEditName(emp.name);
    setEditRole(emp.role);
    setEditPhone(emp.phone ?? '');
    setEditEmail(emp.email ?? '');
    setEditDeviceLabel(emp.deviceLabel ?? '');
  };

  const saveEdit = (empId: string) => {
    const clean = editName.trim();
    if (!clean) return;
    onUpdateEmployee(empId, {
      name: clean,
      role: editRole,
      phone: editPhone.trim() || undefined,
      email: editEmail.trim() || undefined,
      deviceLabel: editDeviceLabel.trim() || undefined,
    });
    setEditingId(null);
    setStatusMessage(`Zapisano dane pracownika „${clean}”.`);
  };

  const handleUploadEmployeeSignature = async (file: File | null) => {
    if (!file || !uploadingForEmployeeId) return;
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const dataUrl = await fileToDataUrl(file);
      const vec = await buildSignatureVectorFromDataUrl(dataUrl);
      if (vec.points.length < 15) {
        throw new Error('Nie wykryto wyraźnego podpisu atramentowego na tym obrazie.');
      }
      const ref: EmployeeSignatureReference = {
        id: `sig_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        label: `Wzór z pliku (${file.name.slice(0, 28)})`,
        width: vec.width,
        height: vec.height,
        svgPath: vec.svgPath,
        points: vec.points,
        createdAtIso: new Date().toISOString(),
      };
      onAddSignatureToEmployee(uploadingForEmployeeId, ref);
      const emp = employees.find((e) => e.id === uploadingForEmployeeId);
      setStatusMessage(
        `Zwektoryzowano i przypisano podpis (${vec.points.length} pkt SVG) do pracownika „${emp?.name ?? ''}”.`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Błąd wektoryzacji podpisu.');
    } finally {
      setUploadingForEmployeeId(null);
    }
  };

  const handleBenchMatchFile = async (file: File | null) => {
    if (!file) return;
    setErrorMessage(null);
    setIsMatchingBench(true);
    setBenchFileName(file.name);
    try {
      const dataUrl = await fileToDataUrl(file);
      const candVec = await buildSignatureVectorFromDataUrl(dataUrl);
      if (candVec.points.length < 15) {
        throw new Error('Nie udało się wyodrębnić podpisu z wgranego obrazu.');
      }
      const rows: BenchMatchRow[] = [];
      for (const emp of employees) {
        for (const sig of emp.signatureReferences) {
          const metrics = matchReferenceAgainstCandidateVector(sig, candVec);
          rows.push({
            employee: emp,
            signature: sig,
            metrics,
            candWidth: candVec.width,
            candHeight: candVec.height,
            candSvgPath: candVec.svgPath,
          });
        }
      }
      rows.sort((a, b) => b.metrics.score - a.metrics.score);
      setBenchResults(rows);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Błąd dopasowania ICP podpisu.');
      setBenchResults(null);
    } finally {
      setIsMatchingBench(false);
    }
  };

  return (
    <div className="space-y-4">
      <input
        ref={employeeSigInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/*"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0] ?? null;
          void handleUploadEmployeeSignature(picked);
          e.target.value = '';
        }}
      />
      <input
        ref={benchInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/*"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0] ?? null;
          void handleBenchMatchFile(picked);
          e.target.value = '';
        }}
      />

      {/* Top header & KPI summary */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-700" />
              Pracownicy, urządzenia i baza wektorów podpisów (SVG + ICP)
            </h2>
            <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
              Każdemu pracownikowi przypiszesz numer telefonu, urządzenie oraz wektorowe wzorce
              podpisu (z Lupy AI lub pliku PNG/JPG). Dopasowanie działa lokalnie za 0 zł AI
              (Otsu + usuwanie kropek + dopasowanie podobieństwa ICP w dowolnej skali i obrocie).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <div>
              Pracownicy:{' '}
              <strong className="font-mono tabular-nums text-slate-900">{employees.length}</strong>
            </div>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <div>
              Wzory podpisów SVG:{' '}
              <strong className="font-mono tabular-nums text-blue-700">{totalSignatures}</strong>
            </div>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <div className="font-mono text-[11px] text-slate-500">
              To urządzenie: {currentDevice.deviceId}
            </div>
          </div>
        </div>

        {/* Add Employee via PESAM Users List (no manual free-text user creation) */}
        <div className="pt-3 border-t border-slate-100">
          {isAdmin && pesamUsers.length > 0 ? (
            <PesamUserPicker
              users={pesamUsers}
              existingUids={linkedPesamUids}
              title="Dodaj osobę z listy użytkowników PESAM (rola przypisuje się automatycznie)"
              actionLabel="Dodaj do kartoteki"
              onSelectUser={handleSelectPesamUser}
            />
          ) : (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
              <span>
                Nowych pracowników i role zakłada administrator w module{' '}
                <strong className="text-slate-800">Zarządzanie Pracownikami</strong>.
              </span>
              <a
                href="/dashboard/admin/users"
                className="font-semibold text-blue-700 hover:underline"
              >
                Otwórz listę pracowników PESAM →
              </a>
            </div>
          )}
        </div>

        {statusMessage && (
          <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
            {statusMessage}
          </div>
        )}
        {errorMessage && (
          <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            {errorMessage}
          </div>
        )}
      </section>

      {/* Signature ICP Verification Test Bench */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <FileSignature className="w-4 h-4 text-violet-700" />
              Szybka weryfikacja podpisu z pliku (czarny = badany, czerwony = dopasowana referencja)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Wgraj wycinek podpisu, aby sprawdzić dopasowanie ICP wobec wszystkich zapisanych
              pracowników. Możesz to też robić bezpośrednio z wycinków w modalu Lupy AI.
            </p>
          </div>
          <button
            type="button"
            disabled={isMatchingBench || totalSignatures === 0}
            onClick={() => benchInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-violet-300 bg-violet-50 px-3.5 py-2 text-xs font-semibold text-violet-900 hover:bg-violet-100 disabled:opacity-50 whitespace-nowrap"
          >
            {isMatchingBench ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            Sprawdź podpis z pliku ({totalSignatures} wzorów)
          </button>
        </div>

        {benchResults && (
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>
                Wyniki dopasowania dla pliku <strong className="text-slate-900">{benchFileName}</strong>
              </span>
              <button
                type="button"
                onClick={() => setBenchResults(null)}
                className="text-slate-500 hover:text-slate-800 underline"
              >
                Zamknij wyniki
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {benchResults.slice(0, 6).map((row, idx) => (
                <div
                  key={`${row.employee.id}_${row.signature.id}`}
                  className={`rounded-lg border p-3 space-y-2 text-xs ${
                    idx === 0 && row.metrics.score >= 0.6
                      ? 'border-emerald-300 bg-emerald-50/30'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-slate-900 truncate">
                      {idx + 1}. {row.employee.name}
                    </div>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        row.metrics.score >= 0.65
                          ? 'text-emerald-700'
                          : row.metrics.score >= 0.45
                            ? 'text-amber-700'
                            : 'text-slate-500'
                      }`}
                    >
                      score {row.metrics.score.toFixed(3)}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                    skala {row.metrics.scale.toFixed(2)}× · obrót {row.metrics.angleDeg.toFixed(1)}°
                    · błąd {row.metrics.errorPercent.toFixed(1)}%
                  </div>
                  <div className="h-28 w-full rounded border border-slate-200 bg-white p-1.5 flex items-center justify-center overflow-hidden">
                    <svg
                      viewBox={`0 0 ${row.candWidth} ${row.candHeight}`}
                      className="max-h-full max-w-full h-auto w-auto"
                      role="img"
                      aria-label={`Dopasowanie podpisu: ${row.employee.name}`}
                    >
                      <path
                        d={row.candSvgPath}
                        fill="#0f172a"
                        fillOpacity={0.62}
                        fillRule="evenodd"
                      />
                      <path
                        d={row.signature.svgPath}
                        transform={`matrix(${row.metrics.a.re.toFixed(5)} ${row.metrics.a.im.toFixed(5)} ${(-row.metrics.a.im).toFixed(5)} ${row.metrics.a.re.toFixed(5)} ${row.metrics.t.re.toFixed(2)} ${row.metrics.t.im.toFixed(2)})`}
                        fill="#dc2626"
                        fillOpacity={0.48}
                        fillRule="evenodd"
                      />
                    </svg>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span className="truncate">{row.signature.label}</span>
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile(
                          `dopasowanie_${row.employee.name.replace(/\s+/g, '_')}.svg`,
                          row.metrics.overlaySvg,
                          'image/svg+xml'
                        )
                      }
                      className="inline-flex items-center gap-1 text-blue-700 hover:underline shrink-0"
                    >
                      <Download className="w-3 h-3" />
                      wynik.svg
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Employees Directory List */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Rejestr pracowników ({filteredEmployees.length})
          </h3>
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Szukaj po nazwisku, telefonie, urządzeniu..."
              className="w-full rounded-md border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className="divide-y divide-slate-200">
          {filteredEmployees.map((emp) => {
            const isEditing = editingId === emp.id;
            return (
              <div key={emp.id} className="p-5 space-y-3">
                {isEditing ? (
                  <div className="grid grid-cols-1 md:grid-cols-6 gap-2 text-xs">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="Imię i nazwisko"
                      className="md:col-span-2 rounded border border-slate-300 px-2.5 py-1.5"
                    />
                    <select
                      value={editRole}
                      onChange={(e) => setEditRole(e.target.value as OperatorRole)}
                      className="rounded border border-slate-300 px-2 py-1.5"
                    >
                      {(Object.keys(ROLE_LABELS) as OperatorRole[]).map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                    <input
                      type="tel"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      placeholder="Telefon"
                      className="rounded border border-slate-300 px-2.5 py-1.5"
                    />
                    <input
                      type="email"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      placeholder="Email"
                      className="rounded border border-slate-300 px-2.5 py-1.5"
                    />
                    <input
                      type="text"
                      value={editDeviceLabel}
                      onChange={(e) => setEditDeviceLabel(e.target.value)}
                      placeholder="Urządzenie"
                      className="rounded border border-slate-300 px-2.5 py-1.5"
                    />
                    <div className="md:col-span-6 flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50"
                      >
                        <X className="w-3.5 h-3.5" />
                        Anuluj
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEdit(emp.id)}
                        className="inline-flex items-center gap-1 rounded bg-emerald-700 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Zapisz zmiany
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <UserCheck className="w-4 h-4 text-blue-700 shrink-0" />
                        <span className="text-sm font-semibold text-slate-900">{emp.name}</span>
                        <span className="text-xs text-slate-500">· {ROLE_LABELS[emp.role]}</span>
                        {emp.pesamUid ? (
                          <span className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                            PESAM
                          </span>
                        ) : isAdmin && pesamUsers.length > 0 ? (
                          <select
                            aria-label={`Powiąż ${emp.name} z użytkownikiem PESAM`}
                            value=""
                            onChange={(e) => {
                              const picked = pesamUsers.find((u) => u.uid === e.target.value);
                              if (!picked) return;
                              onUpdateEmployee(emp.id, {
                                pesamUid: picked.uid,
                                name: picked.displayName,
                                role: picked.operatorRole,
                                ...(picked.email ? { email: picked.email } : {}),
                              });
                              setStatusMessage(
                                `Powiązano profil „${emp.name}” z kontem PESAM (${picked.displayName}).`
                              );
                            }}
                            className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900"
                          >
                            <option value="">Powiąż z użytkownikiem PESAM…</option>
                            {pesamUsers.map((u) => (
                              <option key={u.uid} value={u.uid}>
                                {u.displayName} ({u.roleName})
                              </option>
                            ))}
                          </select>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          {emp.phone || 'brak telefonu'}
                        </span>
                        {emp.email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="w-3.5 h-3.5 text-slate-400" />
                            {emp.email}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Laptop className="w-3.5 h-3.5 text-slate-400" />
                          {emp.deviceLabel || 'brak przypisanego urządzenia'}
                          {emp.deviceId ? (
                            <span className="font-mono text-[11px] text-slate-400">
                              ({emp.deviceId})
                            </span>
                          ) : null}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateEmployee(emp.id, {
                            deviceId: currentDevice.deviceId,
                            deviceLabel: emp.deviceLabel || currentDevice.deviceLabel,
                          });
                          setStatusMessage(
                            `Przypisano bieżące urządzenie (${currentDevice.deviceId}) do konta „${emp.name}”.`
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                        title="Przypisz aktualną przeglądarkę/urządzenie do tego pracownika"
                      >
                        <Laptop className="w-3 h-3" />
                        Przypisz to urządzenie
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setUploadingForEmployeeId(emp.id);
                          employeeSigInputRef.current?.click();
                        }}
                        className="inline-flex items-center gap-1 rounded border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-900 hover:bg-violet-100 whitespace-nowrap"
                      >
                        <FileSignature className="w-3 h-3" />
                        Wgraj wzór podpisu
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(emp)}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600 hover:text-slate-900"
                        title="Edytuj dane pracownika"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edytuj
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEmployee(emp.id)}
                        className="rounded border border-slate-200 bg-white p-1 text-slate-400 hover:text-red-600"
                        title="Usuń pracownika"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Employee Saved Vector Signatures (SVG + Points) */}
                {emp.signatureReferences.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
                    {emp.signatureReferences.map((sig) => {
                      const svgMarkup = buildSvgMarkup(sig.width, sig.height, sig.svgPath, '#0f172a');
                      return (
                        <div
                          key={sig.id}
                          className="rounded-md border border-slate-200 bg-slate-50/50 p-2.5 space-y-1.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-medium text-slate-800">{sig.label}</span>
                            <button
                              type="button"
                              onClick={() => onDeleteSignatureFromEmployee(emp.id, sig.id)}
                              className="text-slate-400 hover:text-red-600 shrink-0"
                              title="Usuń ten wzór podpisu"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="h-20 w-full rounded border border-slate-200 bg-white p-1.5 flex items-center justify-center overflow-hidden">
                            <svg
                              viewBox={`0 0 ${sig.width} ${sig.height}`}
                              className="max-h-full max-w-full h-auto w-auto"
                              role="img"
                              aria-label={`Wzór podpisu: ${sig.label}`}
                            >
                              <path d={sig.svgPath} fill="#0f172a" fillRule="evenodd" />
                            </svg>
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span className="font-mono tabular-nums">
                              {sig.points.length} pkt · {sig.width}×{sig.height}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  downloadTextFile(
                                    `podpis_${emp.name.replace(/\s+/g, '_')}.svg`,
                                    svgMarkup,
                                    'image/svg+xml'
                                  )
                                }
                                className="text-blue-700 hover:underline"
                              >
                                SVG
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  downloadTextFile(
                                    `podpis_${emp.name.replace(/\s+/g, '_')}.json`,
                                    JSON.stringify(
                                      {
                                        employeeId: emp.id,
                                        employeeName: emp.name,
                                        width: sig.width,
                                        height: sig.height,
                                        svg_path: sig.svgPath,
                                        points: sig.points,
                                      },
                                      null,
                                      2
                                    ),
                                    'application/json'
                                  )
                                }
                                className="text-blue-700 hover:underline"
                              >
                                JSON
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    Brak zapisanych wzorów podpisu — wytnij podpis Lupą AI na dowolnym WZ/FV albo
                    kliknij „Wgraj wzór podpisu”.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
