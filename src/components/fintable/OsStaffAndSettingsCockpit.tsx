'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Check,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSignature,
  Laptop,
  Loader2,
  Lock,
  Monitor,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Search,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { captureCurrentDeviceOrigin } from '@/lib/fintable/deviceInfo';
import {
  OS_FUNCTIONAL_ROLE_LABELS,
  computePermissionsFromOsRoles,
  deriveInitialOsRolesFromPesam,
  deriveOsRolesFromOperatorRole,
} from '@/lib/fintable/osAccess';
import {
  BUILTIN_WIDGET_CATALOG,
  OS_DESKTOP_LAYOUT_VERSION,
  PERMISSION_DESCRIPTORS,
  buildDefaultPagesForOsRoles,
  getDefaultPermissionsForRole,
  resolveOsDesktopPages,
  setWidgetPresenceOnDesktop,
} from '@/lib/fintable/osDesktopEngine';
import {
  buildSignatureVectorFromDataUrl,
  buildSvgMarkup,
  matchReferenceAgainstCandidateVector,
  type SignatureAlignmentMetrics,
} from '@/lib/fintable/signatureEngine';
import type {
  EmployeeProfile,
  EmployeeSignatureReference,
  OperatorPermissions,
  OperatorProfile,
  OsDesktopPage,
  OsDesktopWidgetKind,
  OsFunctionalRole,
  OsVisibleTabs,
  PesamOsUserSummary,
  SignaturePolicyConfig,
  UserOsSettings,
} from '@/lib/fintable/types';

interface SiteOption {
  id: string;
  name: string;
}

interface OsStaffAndSettingsCockpitProps {
  pesamUsers: PesamOsUserSummary[];
  availableSites: SiteOption[];
  employees: EmployeeProfile[];
  allUserSettings: Record<string, UserOsSettings>;
  loggedInOperator: OperatorProfile;
  selectedUid: string;
  onSelectUid: (uid: string) => void;
  isAdmin: boolean;
  canManagePermissions: boolean;
  signaturePolicy: SignaturePolicyConfig;
  onUpdateSignaturePolicy: (policy: SignaturePolicyConfig) => void;
  onUpdateTargetUserPages: (uid: string, pages: OsDesktopPage[]) => void;
  onUpdateTargetUserOsRoles: (uid: string, roles: OsFunctionalRole[]) => void;
  onUpdateUserPermissions: (uid: string, permissions: OperatorPermissions) => void;
  onUpdateUserVisibleTabs: (uid: string, visibleTabs: OsVisibleTabs) => void;
  onUpdateUserLocked: (uid: string, locked: boolean) => void;
  resetPersonalOnSave: boolean;
  onChangeResetPersonalOnSave: (val: boolean) => void;
  onSaveUserSettingsToCloud: (uid: string) => Promise<void> | void;
  onUpdateUserManagedSites: (uid: string, managedSiteIds: string[]) => Promise<void>;
  onRefreshPesamUsers?: () => Promise<number>;
  isRefreshingPesamUsers?: boolean;
  isSavingUserSettings?: boolean;
  onUpsertEmployeeForPesamUser: (
    pesamUser: PesamOsUserSummary,
    patch: Partial<Pick<EmployeeProfile, 'phone' | 'email' | 'deviceLabel' | 'deviceId'>>
  ) => void;
  onAddSignatureToEmployee: (employeeId: string, ref: EmployeeSignatureReference) => void;
  onEnsureEmployeeForPesamUser: (pesamUser: PesamOsUserSummary) => EmployeeProfile;
  onDeleteSignatureFromEmployee: (employeeId: string, signatureId: string) => void;
}

type RightTab = 'desktops' | 'permissions' | 'signatures';
type RoleFilter = 'ALL' | 'ADMIN' | 'BIURO' | 'KIEROWNIK' | 'PLAC';

const ALL_OS_ROLES: OsFunctionalRole[] = [
  'ADMIN',
  'SZEF',
  'DYREKTOR',
  'BIURO',
  'KIEROWNIK',
  'MAGAZYNIER',
  'KIEROWCA',
];

const DESKTOP_WIDGET_DOMAINS: Record<string, OsDesktopWidgetKind[]> = {
  page_ingest: [
    'HERO_UPLOAD_DROPZONE',
    'INGEST_COUNTER_KPI',
    'MOBILE_TASK_MONITOR',
    'OCR_EXCEPTIONS_QUEUE',
  ],
  page_documents: [
    'LIVE_QUEUES_BAR',
    'APP_DOCUMENT_EXPLORER',
    'OPEN_DOCS_AGING_KPI',
    'ITEM_CATALOG',
    'SIGNATURE_APPROVALS',
    'APPROVAL_CORRECTIONS',
    'INCOMING_FEED',
    'APP_DATABASE',
  ],
  page_sites: [
    'SITES_OVERVIEW_GRID',
    'SITE_SETTINGS_AND_RULES',
    'RULE_ALERTS',
    'SITE_SETTLEMENT_STATUS',
    'APP_SETTLEMENTS',
    'APP_SITES',
  ],
  page_settlements: [
    'SITE_SETTLEMENT_STATUS',
    'SETTLEMENT_AI_QUALITY_KPI',
  ],
  page_director: [
    'APP_DIRECTOR_DESK',
  ],
  page_analytics: [
    'APP_MONTHLY_REPORT',
    'COMPLIANCE_AND_SOD_KPI',
    'SITE_COSTS',
    'SUPPLIER_COSTS',
  ],
  page_registry: [
    'APP_TEMPLATES',
    'APP_UPLOAD',
    'APP_MATH_SKILLS',
    'APP_GATEKEEPERS',
    'APP_ANDROID_APK',
  ],
  page_messenger: ['OS_MESSENGER'],
  page_staff_settings: ['OS_STAFF_AND_SETTINGS'],
};

const CANONICAL_PAGE_META: Array<{ id: string; name: string; shortDesc: string }> = [
  { id: 'page_ingest', name: 'Wgrywanie i Potok', shortDesc: 'Dropzone, Ctrl+V, zadania Android/Web' },
  { id: 'page_documents', name: 'Dokumenty i Obieg', shortDesc: 'Kolejki, wyszukiwarka, podpisy Tak/Nie' },
  { id: 'page_sites', name: 'Budowy i Zasady', shortDesc: 'Inwestycje, reguły zakupowe, WZ ↔ FV' },
  { id: 'page_settlements', name: 'Rozliczenia', shortDesc: 'Stan rozliczeń WZ ↔ FV oraz skuteczność AI (Match Rate)' },
  { id: 'page_director', name: 'Dyrekcja', shortDesc: 'Arkusz Dyrekcji, kategorie, przepisywanie budów i podpis do Szefa' },
  { id: 'page_analytics', name: 'Koszty i Raporty', shortDesc: 'Raport miesięczny, rankingi wydatków' },
  { id: 'page_registry', name: 'Kartoteki i OCR', shortDesc: 'Wzorce dostawców, fiszki OCR, APK' },
  { id: 'page_messenger', name: 'Messenger', shortDesc: 'Komunikator z budowami i biurem' },
  { id: 'page_staff_settings', name: 'Pracownicy i Ustawienia', shortDesc: 'Ten panel administracyjny' },
];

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

export function OsStaffAndSettingsCockpit({
  pesamUsers,
  availableSites,
  employees,
  allUserSettings,
  loggedInOperator,
  selectedUid,
  onSelectUid,
  isAdmin,
  canManagePermissions,
  signaturePolicy,
  onUpdateSignaturePolicy,
  onUpdateTargetUserPages,
  onUpdateTargetUserOsRoles,
  onUpdateUserPermissions,
  onUpdateUserVisibleTabs,
  onUpdateUserLocked,
  resetPersonalOnSave,
  onChangeResetPersonalOnSave,
  onSaveUserSettingsToCloud,
  onUpdateUserManagedSites,
  onRefreshPesamUsers,
  isRefreshingPesamUsers = false,
  isSavingUserSettings = false,
  onUpsertEmployeeForPesamUser,
  onAddSignatureToEmployee,
  onEnsureEmployeeForPesamUser,
  onDeleteSignatureFromEmployee,
}: OsStaffAndSettingsCockpitProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');
  const [rightTab, setRightTab] = useState<RightTab>('desktops');
  const [showPolicyModal, setShowPolicyModal] = useState(false);

  // Managed sites draft for quick add/remove (saved directly via PATCH /api/fintable/os/users)
  const [siteSearch, setSiteSearch] = useState('');
  const [siteDropdownOpen, setSiteDropdownOpen] = useState(false);
  const [savingSites, setSavingSites] = useState(false);

  // Status feedback
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Contact / device draft for selected employee
  const [phoneDraft, setPhoneDraft] = useState('');
  const [deviceLabelDraft, setDeviceLabelDraft] = useState('');

  // Signature upload & ICP test modal
  const sigInputRef = useRef<HTMLInputElement | null>(null);
  const benchInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploadingSig, setIsUploadingSig] = useState(false);
  const [isMatchingBench, setIsMatchingBench] = useState(false);
  const [benchModal, setBenchModal] = useState<{
    fileName: string;
    rows: BenchMatchRow[];
  } | null>(null);

  const currentDevice = useMemo(() => captureCurrentDeviceOrigin(), []);

  // Build effective user list (fallback to logged-in user if pesamUsers not yet loaded)
  const directoryUsers = useMemo<PesamOsUserSummary[]>(() => {
    if (pesamUsers.length > 0) return pesamUsers;
    return [
      {
        uid: loggedInOperator.id,
        email: loggedInOperator.email ?? '',
        firstName: '',
        lastName: '',
        displayName: loggedInOperator.name,
        roleId: loggedInOperator.role.toLowerCase(),
        roleName: loggedInOperator.role,
        operatorRole: loggedInOperator.role,
        isAdmin,
        hasDesktop: true,
        managedSiteIds: [],
        managedSiteNames: [],
      },
    ];
  }, [pesamUsers, loggedInOperator, isAdmin]);

  const selectedUser = useMemo(
    () => directoryUsers.find((u) => u.uid === selectedUid) ?? directoryUsers[0],
    [directoryUsers, selectedUid]
  );

  // Lookup matching employee record by pesamUid or email
  const findEmployeeForUser = (u: PesamOsUserSummary | undefined): EmployeeProfile | undefined => {
    if (!u) return undefined;
    return employees.find(
      (e) =>
        e.pesamUid === u.uid ||
        (u.email && e.email && e.email.toLowerCase() === u.email.toLowerCase())
    );
  };

  const selectedEmployee = useMemo(
    () => findEmployeeForUser(selectedUser),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [employees, selectedUser?.uid, selectedUser?.email]
  );

  useEffect(() => {
    setPhoneDraft(selectedEmployee?.phone ?? '');
    setDeviceLabelDraft(selectedEmployee?.deviceLabel ?? '');
    setSiteSearch('');
    setSiteDropdownOpen(false);
  }, [selectedUser?.uid, selectedEmployee?.phone, selectedEmployee?.deviceLabel]);

  const totalSignatures = useMemo(
    () => employees.reduce((acc, e) => acc + e.signatureReferences.length, 0),
    [employees]
  );

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return directoryUsers.filter((u) => {
      if (roleFilter === 'ADMIN' && !u.isAdmin && u.operatorRole !== 'SZEF') return false;
      if (roleFilter === 'BIURO' && u.operatorRole !== 'BIURO') return false;
      if (roleFilter === 'KIEROWNIK' && u.operatorRole !== 'KIEROWNIK') return false;
      if (
        roleFilter === 'PLAC' &&
        u.operatorRole !== 'ZAOPATRZENIE' &&
        u.operatorRole !== 'PRACOWNIK'
      ) {
        return false;
      }
      if (!q) return true;
      const emp = findEmployeeForUser(u);
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.roleName.toLowerCase().includes(q) ||
        (u.managedSiteNames ?? []).some((n) => n.toLowerCase().includes(q)) ||
        (emp?.phone ?? '').toLowerCase().includes(q) ||
        (emp?.deviceLabel ?? '').toLowerCase().includes(q)
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [directoryUsers, searchQuery, roleFilter, employees]);

  // Settings & canonical 7 pages for selected user
  const targetSettings = selectedUser ? allUserSettings[selectedUser.uid] : undefined;
  const targetPerms: OperatorPermissions = useMemo(() => {
    if (!selectedUser) return getDefaultPermissionsForRole('PRACOWNIK');
    return targetSettings?.permissions ?? getDefaultPermissionsForRole(selectedUser.operatorRole);
  }, [selectedUser, targetSettings]);

  const targetVisibleTabs: OsVisibleTabs = useMemo(() => {
    if (!selectedUser) return { settlements: false, monthlyReports: false };
    return (
      targetSettings?.visibleTabs ?? {
        settlements: selectedUser.isAdmin || selectedUser.operatorRole === 'SZEF',
        monthlyReports:
          selectedUser.isAdmin ||
          selectedUser.operatorRole === 'SZEF' ||
          selectedUser.operatorRole === 'BIURO',
      }
    );
  }, [selectedUser, targetSettings]);

  const targetLocked = Boolean(targetSettings?.locked);

  const targetOsRoles: OsFunctionalRole[] = useMemo(() => {
    if (!selectedUser) return ['KIEROWCA'];
    if (Array.isArray(targetSettings?.osRoles) && targetSettings.osRoles.length > 0) {
      return targetSettings.osRoles;
    }
    return deriveInitialOsRolesFromPesam({
      uid: selectedUser.uid,
      email: selectedUser.email,
      firstName: selectedUser.firstName,
      lastName: selectedUser.lastName,
      roleId: selectedUser.roleId,
      roleName: selectedUser.roleName,
      rolePermissions: selectedUser.isAdmin ? { manageRoles: true } : {},
    });
  }, [selectedUser, targetSettings]);

  // Build full 7-page matrix so Admin can toggle ANY desktop ON/OFF
  const matrixPages = useMemo<OsDesktopPage[]>(() => {
    if (!selectedUser) return [];
    const existingResolved = resolveOsDesktopPages(
      {
        operatorId: selectedUser.uid,
        widgets: targetSettings?.widgets ?? [],
        pages: targetSettings?.pages,
        layoutVersion: targetSettings?.layoutVersion ?? OS_DESKTOP_LAYOUT_VERSION,
        osRoles: targetOsRoles,
        permissions: targetPerms,
        visibleTabs: targetVisibleTabs,
        updatedAtIso: targetSettings?.updatedAtIso ?? '',
      },
      selectedUser.operatorRole
    );
    const defaultsAll = buildDefaultPagesForOsRoles(['ADMIN']);
    const existingById = new Map(existingResolved.map((p) => [p.id, p]));

    return CANONICAL_PAGE_META.map((meta) => {
      const existing = existingById.get(meta.id);
      if (existing) {
        return {
          ...existing,
          name: meta.name,
          enabled: existing.enabled !== false,
        };
      }
      const def = defaultsAll.find((d) => d.id === meta.id);
      return {
        id: meta.id,
        name: meta.name,
        enabled: false,
        widgets: def?.widgets ?? [],
      };
    });
  }, [selectedUser, targetSettings, targetOsRoles, targetPerms, targetVisibleTabs]);

  const countVisiblePagesForUser = (u: PesamOsUserSummary): number => {
    const s = allUserSettings[u.uid];
    const resolved = resolveOsDesktopPages(
      {
        operatorId: u.uid,
        widgets: s?.widgets ?? [],
        pages: s?.pages,
        layoutVersion: s?.layoutVersion,
        osRoles: s?.osRoles,
        permissions: s?.permissions ?? getDefaultPermissionsForRole(u.operatorRole),
        visibleTabs: s?.visibleTabs,
        updatedAtIso: s?.updatedAtIso ?? '',
      },
      u.operatorRole
    );
    return resolved.filter((p) => p.enabled !== false).length;
  };

  const flashStatus = (msg: string) => {
    setErrorMsg(null);
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 4000);
  };

  const flashError = (msg: string) => {
    setStatusMsg(null);
    setErrorMsg(msg);
  };

  const commitMatrixPages = (nextPages: OsDesktopPage[]) => {
    if (!selectedUser) return;
    onUpdateTargetUserPages(selectedUser.uid, nextPages);
  };

  const handleToggleRoleChip = (role: OsFunctionalRole) => {
    if (!selectedUser || !canManagePermissions) return;
    const exists = targetOsRoles.includes(role);
    const next = exists
      ? targetOsRoles.filter((r) => r !== role)
      : [...targetOsRoles, role];
    onUpdateTargetUserOsRoles(selectedUser.uid, next.length > 0 ? next : ['KIEROWCA']);
  };

  const handleApplyPresetForRoles = () => {
    if (!selectedUser || !canManagePermissions) return;
    const nextPages = buildDefaultPagesForOsRoles(targetOsRoles);
    const nextPerms = computePermissionsFromOsRoles(targetOsRoles);
    const isOfficeOrAdmin = targetOsRoles.includes('ADMIN') || targetOsRoles.includes('BIURO');
    onUpdateTargetUserPages(selectedUser.uid, nextPages);
    onUpdateUserPermissions(selectedUser.uid, nextPerms);
    onUpdateUserVisibleTabs(selectedUser.uid, {
      settlements: isOfficeOrAdmin,
      monthlyReports: isOfficeOrAdmin,
    });
    flashStatus(
      `Zastosowano domyślne pulpity i uprawnienia dla ról: ${targetOsRoles
        .map((r) => OS_FUNCTIONAL_ROLE_LABELS[r])
        .join(', ')}. Kliknij „Zapisz ustawienia”, aby wysłać do chmury.`
    );
  };

  const handleTogglePageEnabled = (pageId: string) => {
    if (!canManagePermissions) return;
    const next = matrixPages.map((p) =>
      p.id === pageId ? { ...p, enabled: p.enabled === false } : p
    );
    commitMatrixPages(next);
  };

  const handleToggleWidgetOnPage = (
    pageId: string,
    kind: Exclude<OsDesktopWidgetKind, 'CUSTOM_FUNCTION'>
  ) => {
    if (!canManagePermissions) return;
    const next = matrixPages.map((p) => {
      if (p.id !== pageId) return p;
      const hasKind = p.widgets.some((w) => w.kind === kind);
      return {
        ...p,
        enabled: true,
        widgets: setWidgetPresenceOnDesktop(p.widgets, kind, !hasKind),
      };
    });
    commitMatrixPages(next);
  };

  const handleAddManagedSite = async (siteId: string) => {
    if (!selectedUser || !isAdmin) return;
    const current = selectedUser.managedSiteIds ?? [];
    if (current.includes(siteId)) return;
    const nextIds = [...current, siteId];
    setSavingSites(true);
    try {
      await onUpdateUserManagedSites(selectedUser.uid, nextIds);
      const siteName = availableSites.find((s) => s.id === siteId)?.name ?? siteId;
      flashStatus(`Przypisano budowę „${siteName}” w PESAM (pole managedSiteIds).`);
      setSiteSearch('');
      setSiteDropdownOpen(false);
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Nie udało się zapisać budowy.');
    } finally {
      setSavingSites(false);
    }
  };

  const handleRemoveManagedSite = async (siteId: string) => {
    if (!selectedUser || !isAdmin) return;
    const nextIds = (selectedUser.managedSiteIds ?? []).filter((id) => id !== siteId);
    setSavingSites(true);
    try {
      await onUpdateUserManagedSites(selectedUser.uid, nextIds);
      flashStatus('Usunięto przypisanie budowy w PESAM (pole managedSiteIds).');
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Nie udało się usunąć budowy.');
    } finally {
      setSavingSites(false);
    }
  };

  const handleSaveContactAndDevice = (assignCurrent = false) => {
    if (!selectedUser) return;
    onUpsertEmployeeForPesamUser(selectedUser, {
      phone: phoneDraft.trim() || undefined,
      email: selectedUser.email || undefined,
      deviceLabel: assignCurrent
        ? deviceLabelDraft.trim() || currentDevice.deviceLabel
        : deviceLabelDraft.trim() || undefined,
      ...(assignCurrent ? { deviceId: currentDevice.deviceId } : {}),
    });
    if (assignCurrent && !deviceLabelDraft.trim()) {
      setDeviceLabelDraft(currentDevice.deviceLabel);
    }
    flashStatus(
      assignCurrent
        ? `Przypisano to urządzenie (${currentDevice.deviceId}) dla ${selectedUser.displayName}.`
        : `Zapisano dane kontaktowe i urządzenie dla ${selectedUser.displayName}.`
    );
  };

  const handleUploadSignature = async (file: File | null) => {
    if (!file || !selectedUser) return;
    setIsUploadingSig(true);
    setErrorMsg(null);
    try {
      const dataUrl = await fileToDataUrl(file);
      const vec = await buildSignatureVectorFromDataUrl(dataUrl);
      if (vec.points.length < 15) {
        throw new Error('Nie wykryto wyraźnego podpisu atramentowego na obrazie.');
      }
      const emp = onEnsureEmployeeForPesamUser(selectedUser);
      const nextVersion =
        emp.signatureReferences.reduce((max, s) => Math.max(max, s.versionNumber ?? 0), 0) + 1;
      const ref: EmployeeSignatureReference = {
        id: `sig_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        label:
          nextVersion === 1
            ? `v1 (Oryginał · ${file.name.slice(0, 22)})`
            : `v${nextVersion} (${file.name.slice(0, 22)})`,
        versionNumber: nextVersion,
        isOriginal: nextVersion === 1,
        width: vec.width,
        height: vec.height,
        svgPath: vec.svgPath,
        points: vec.points,
        createdAtIso: new Date().toISOString(),
      };
      onAddSignatureToEmployee(emp.id, ref);
      flashStatus(
        `Zwektoryzowano i zapisano wzór podpisu (${vec.points.length} pkt SVG) dla ${selectedUser.displayName}.`
      );
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Błąd wektoryzacji podpisu.');
    } finally {
      setIsUploadingSig(false);
    }
  };

  const handleBenchTest = async (file: File | null) => {
    if (!file) return;
    setIsMatchingBench(true);
    setErrorMsg(null);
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
      setBenchModal({ fileName: file.name, rows });
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Błąd testowania podpisu ICP.');
    } finally {
      setIsMatchingBench(false);
    }
  };

  const managedSiteIds = selectedUser?.managedSiteIds ?? [];
  const availableSitesToAdd = useMemo(() => {
    const q = siteSearch.trim().toLowerCase();
    return availableSites.filter(
      (s) =>
        !managedSiteIds.includes(s.id) &&
        (!q || s.name.toLowerCase().includes(q) || s.id.toLowerCase().includes(q))
    );
  }, [availableSites, managedSiteIds, siteSearch]);

  const roleSummaryTag = (u: PesamOsUserSummary): string => {
    const s = allUserSettings[u.uid];
    const roles =
      Array.isArray(s?.osRoles) && s.osRoles.length > 0
        ? s.osRoles
        : deriveOsRolesFromOperatorRole(u.operatorRole);
    return roles
      .map((r) => {
        if (r === 'ADMIN') return 'Admin';
        if (r === 'BIURO') return 'Biuro';
        if (r === 'KIEROWNIK') return 'Kier.';
        if (r === 'MAGAZYNIER') return 'Mag.';
        return 'Kierow.';
      })
      .join('+');
  };

  if (!selectedUser) return null;

  return (
    <div className="h-full min-h-[500px] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
      <input
        ref={sigInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/*"
        className="hidden"
        onChange={(e) => {
          void handleUploadSignature(e.target.files?.[0] ?? null);
          e.target.value = '';
        }}
      />
      <input
        ref={benchInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/*"
        className="hidden"
        onChange={(e) => {
          void handleBenchTest(e.target.files?.[0] ?? null);
          e.target.value = '';
        }}
      />

      {/* TOP BAR */}
      <header className="shrink-0 px-4 py-2.5 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-slate-900 leading-tight truncate">
              Pracownicy i Ustawienia OS
            </h2>
            <div className="text-[11px] text-slate-500 flex items-center gap-2">
              <span>
                PESAM: <strong className="font-mono text-slate-800">{directoryUsers.length}</strong> osób
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Podpisy SVG: <strong className="font-mono text-blue-700">{totalSignatures}</strong>
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {statusMsg && (
            <span className="hidden xl:inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-900 max-w-[320px] truncate">
              <Check className="w-3 h-3 text-emerald-700 shrink-0" />
              <span className="truncate">{statusMsg}</span>
            </span>
          )}
          {errorMsg && (
            <span className="hidden xl:inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-800 max-w-[320px] truncate">
              <X className="w-3 h-3 shrink-0" />
              <span className="truncate">{errorMsg}</span>
            </span>
          )}

          {onRefreshPesamUsers && (
            <button
              type="button"
              disabled={isRefreshingPesamUsers}
              onClick={async () => {
                const count = await onRefreshPesamUsers();
                if (count > 0) {
                  flashStatus(`Odświeżono listę z PESAM (${count} osób).`);
                } else {
                  flashError('Nie udało się odświeżyć listy z PESAM.');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-blue-900 cursor-pointer whitespace-nowrap"
              title="Pobierz aktualną listę użytkowników i budów bezpośrednio z głównego systemu PESAM"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-blue-700 ${isRefreshingPesamUsers ? 'animate-spin' : ''}`} />
              {isRefreshingPesamUsers ? 'Wczytuję…' : 'Odśwież z PESAM'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowPolicyModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-violet-700" />
            Progi ICP: {signaturePolicy.autoApproveThreshold.toFixed(2)} /{' '}
            {signaturePolicy.reviewMinThreshold.toFixed(2)}
          </button>

          {canManagePermissions && (
            <button
              type="button"
              disabled={isSavingUserSettings}
              onClick={async () => {
                await onSaveUserSettingsToCloud(selectedUser.uid);
                flashStatus(`Zapisano ustawienia w chmurze dla ${selectedUser.displayName}.`);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap shadow-xs"
            >
              {isSavingUserSettings ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              {isSavingUserSettings ? 'Zapisywanie…' : 'Zapisz ustawienia'}
            </button>
          )}
        </div>
      </header>

      {/* INLINE MOBILE/SMALL-SCREEN FEEDBACK */}
      {(statusMsg || errorMsg) && (
        <div
          className={`xl:hidden shrink-0 px-4 py-1.5 text-xs border-b ${
            errorMsg
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          {errorMsg || statusMsg}
        </div>
      )}

      {/* SPLIT ZERO-SCROLL BODY */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* LEFT PANE: Automatic PESAM Users List */}
        <aside className="w-[270px] xl:w-[300px] shrink-0 border-r border-slate-200 bg-slate-50/50 flex flex-col min-h-0">
          <div className="p-2.5 border-b border-slate-200 space-y-2 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Szukaj osoby z PESAM..."
                className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'ALL', label: 'Wszyscy' },
                  { id: 'ADMIN', label: 'Admin' },
                  { id: 'BIURO', label: 'Biuro' },
                  { id: 'KIEROWNIK', label: 'Kier.' },
                  { id: 'PLAC', label: 'Plac' },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setRoleFilter(chip.id)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition cursor-pointer ${
                    roleFilter === chip.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100">
            {filteredUsers.map((u) => {
              const isSelected = u.uid === selectedUser.uid;
              const emp = findEmployeeForUser(u);
              const sigCount = emp?.signatureReferences.length ?? 0;
              const visibleDeskCount = countVisiblePagesForUser(u);
              const siteCount = u.managedSiteIds?.length ?? 0;

              return (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => onSelectUid(u.uid)}
                  className={`w-full text-left px-3 py-2.5 transition cursor-pointer flex items-start justify-between gap-2 ${
                    isSelected
                      ? 'bg-blue-50 border-l-4 border-l-blue-700'
                      : 'hover:bg-white border-l-4 border-l-transparent'
                  }`}
                >
                  <div className="min-w-0">
                    <div
                      className={`text-xs font-bold truncate ${
                        isSelected ? 'text-blue-950' : 'text-slate-900'
                      }`}
                    >
                      {u.displayName}
                    </div>
                    <div className="flex flex-wrap items-center gap-1 mt-0.5">
                      <span className="text-[10px] text-slate-500 truncate max-w-[110px]">
                        {u.roleName}
                      </span>
                      <span className="text-[9px] font-semibold px-1 py-0.2 rounded bg-slate-200/80 text-slate-700">
                        {roleSummaryTag(u)}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-0.5 shrink-0 font-mono text-[10px] text-slate-600">
                    <span title="Widoczne pulpity OS" className="inline-flex items-center gap-0.5">
                      <Monitor className="w-2.5 h-2.5 text-slate-400" />
                      {visibleDeskCount}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {siteCount > 0 && (
                        <span
                          title="Przypisane budowy (managedSiteIds)"
                          className="inline-flex items-center gap-0.5 text-emerald-700 font-semibold"
                        >
                          <Building2 className="w-2.5 h-2.5" />
                          {siteCount}
                        </span>
                      )}
                      {sigCount > 0 && (
                        <span
                          title="Zapisane wzory podpisów SVG"
                          className="inline-flex items-center gap-0.5 text-violet-700 font-semibold"
                        >
                          <FileSignature className="w-2.5 h-2.5" />
                          {sigCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
            {filteredUsers.length === 0 && (
              <div className="p-4 text-xs text-slate-500 text-center">
                Brak osób pasujących do filtra.
              </div>
            )}
          </div>
        </aside>

        {/* RIGHT PANE: Selected Employee Details & 3 Zero-Scroll Tabs */}
        <section className="flex-1 min-w-0 min-h-0 flex flex-col bg-white overflow-hidden">
          {/* Selected user identity strip + tabs */}
          <div className="shrink-0 px-4 pt-3 pb-0 border-b border-slate-200 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <h3 className="text-base font-extrabold text-slate-900 truncate">
                  {selectedUser.displayName}
                </h3>
                {selectedUser.email && (
                  <span className="text-xs text-slate-500 truncate">{selectedUser.email}</span>
                )}
                <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                  PESAM: {selectedUser.roleName}
                </span>
                {selectedUser.isAdmin && (
                  <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                    Admin OS
                  </span>
                )}
              </div>

              <a
                href="/dashboard/admin/users"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline shrink-0"
                title="Otwórz główny moduł użytkowników PESAM (tylko do odczytu ról)"
              >
                Otwórz w PESAM
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <nav className="flex items-center gap-1" aria-label="Zakładki karty pracownika">
              {(
                [
                  { id: 'desktops', label: '1. Pulpity, Role i Budowy', icon: Monitor },
                  { id: 'permissions', label: '2. Uprawnienia akcji', icon: Shield },
                  {
                    id: 'signatures',
                    label: `3. Podpisy SVG, Telefon i Urządzenie (${selectedEmployee?.signatureReferences.length ?? 0})`,
                    icon: FileSignature,
                  },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = rightTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRightTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 transition cursor-pointer whitespace-nowrap ${
                      active
                        ? 'border-blue-700 text-blue-800 bg-blue-50/40 rounded-t-lg'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* TAB CONTENT */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5">
            {/* TAB 1: PULPITY, ROLE I BUDOWY */}
            {rightTab === 'desktops' && (
              <>
                {/* Multi-role selector + Lock layout */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
                      Role w QDŁATY OS (możesz zaznaczyć kilka jednocześnie)
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!canManagePermissions}
                        onClick={() => onUpdateUserLocked(selectedUser.uid, !targetLocked)}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                          targetLocked
                            ? 'border-amber-300 bg-amber-50 text-amber-900'
                            : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {targetLocked ? (
                          <Lock className="w-3 h-3" />
                        ) : (
                          <Unlock className="w-3 h-3" />
                        )}
                        {targetLocked ? 'Układ zablokowany' : 'Może edytować układ'}
                      </button>
                      <button
                        type="button"
                        disabled={!canManagePermissions}
                        onClick={handleApplyPresetForRoles}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-900 hover:bg-slate-800 disabled:opacity-50 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" />
                        Zastosuj domyślne pulpity dla ról
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_OS_ROLES.map((r) => {
                      const active = targetOsRoles.includes(r);
                      return (
                        <button
                          key={r}
                          type="button"
                          disabled={!canManagePermissions}
                          onClick={() => handleToggleRoleChip(r)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                            active
                              ? 'border-blue-600 bg-blue-600 text-white shadow-2xs'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'
                          }`}
                        >
                          {active && <Check className="w-3 h-3" />}
                          {OS_FUNCTIONAL_ROLE_LABELS[r]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Managed Sites Editor (surgical PATCH managedSiteIds only) */}
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-900 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5" />
                      Faktycznie zarządza budowami (PESAM — podpisy, dokumenty i domyślna budowa przy wgrywaniu)
                    </div>
                    {savingSites && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-800 font-medium">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Zapisuję w PESAM…
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {managedSiteIds.length === 0 ? (
                      <span className="text-xs text-slate-500 italic">
                        Brak przypisanych budów (użytkownik wybiera ręcznie przy wgrywaniu).
                      </span>
                    ) : (
                      managedSiteIds.map((siteId) => {
                        const siteName =
                          availableSites.find((s) => s.id === siteId)?.name ??
                          selectedUser.managedSiteNames?.[managedSiteIds.indexOf(siteId)] ??
                          siteId;
                        return (
                          <span
                            key={siteId}
                            className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-950"
                          >
                            {siteName}
                            {isAdmin && (
                              <button
                                type="button"
                                disabled={savingSites}
                                onClick={() => void handleRemoveManagedSite(siteId)}
                                className="hover:text-red-700 cursor-pointer disabled:opacity-40"
                                title="Usuń przypisanie budowy"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </span>
                        );
                      })
                    )}

                    {isAdmin && availableSites.length > 0 && (
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setSiteDropdownOpen((v) => !v)}
                          className="inline-flex items-center gap-1 rounded-full border border-dashed border-emerald-500 bg-white px-2.5 py-0.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          Dodaj budowę
                        </button>
                        {siteDropdownOpen && (
                          <div className="absolute left-0 top-full mt-1 w-64 rounded-xl border border-slate-200 bg-white shadow-xl z-30 p-2 space-y-1.5">
                            <input
                              autoFocus
                              type="text"
                              value={siteSearch}
                              onChange={(e) => setSiteSearch(e.target.value)}
                              placeholder="Szukaj budowy..."
                              className="w-full rounded-md border border-slate-200 px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                            />
                            <div className="max-h-44 overflow-y-auto divide-y divide-slate-100">
                              {availableSitesToAdd.map((s) => (
                                <button
                                  key={s.id}
                                  type="button"
                                  disabled={savingSites}
                                  onClick={() => void handleAddManagedSite(s.id)}
                                  className="w-full text-left px-2 py-1.5 text-xs text-slate-800 hover:bg-emerald-50 rounded cursor-pointer"
                                >
                                  {s.name}
                                </button>
                              ))}
                              {availableSitesToAdd.length === 0 && (
                                <div className="px-2 py-2 text-[11px] text-slate-400 text-center">
                                  Brak kolejnych budów do dodania.
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Desktop & Widget Visibility Matrix */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-slate-700 px-0.5">
                    Widoczne pulpity i klocki tego pracownika (wyłączony pulpit znika z paska pracownika)
                  </div>
                  <div className="rounded-xl border border-slate-200 divide-y divide-slate-200 overflow-hidden">
                    {matrixPages.map((page, idx) => {
                      const meta = CANONICAL_PAGE_META.find((m) => m.id === page.id);
                      const isEnabled = page.enabled !== false;
                      const domainKinds = DESKTOP_WIDGET_DOMAINS[page.id] ?? [];

                      return (
                        <div
                          key={page.id}
                          className={`px-3 py-2 flex flex-col lg:flex-row lg:items-center gap-2 transition ${
                            isEnabled ? 'bg-white' : 'bg-slate-50/80'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 lg:w-[240px] shrink-0">
                            <button
                              type="button"
                              disabled={!canManagePermissions}
                              onClick={() => handleTogglePageEnabled(page.id)}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide transition cursor-pointer shrink-0 w-[82px] justify-center ${
                                isEnabled
                                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                  : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                              }`}
                              title={isEnabled ? 'Ukryj cały pulpit' : 'Pokaż pulpit'}
                            >
                              {isEnabled ? (
                                <>
                                  <Eye className="w-3 h-3" />
                                  ON
                                </>
                              ) : (
                                <>
                                  <EyeOff className="w-3 h-3" />
                                  OFF
                                </>
                              )}
                            </button>
                            <div className="min-w-0">
                              <div
                                className={`text-xs font-bold truncate ${
                                  isEnabled ? 'text-slate-900' : 'text-slate-400 line-through'
                                }`}
                              >
                                {idx + 1}. {page.name}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {meta?.shortDesc}
                              </div>
                            </div>
                          </div>

                          <div className="flex-1 flex flex-wrap gap-1">
                            {!isEnabled ? (
                              <span className="text-[11px] italic text-slate-400">
                                Pulpit całkowicie ukryty u tego pracownika
                              </span>
                            ) : (
                              domainKinds.map((kind) => {
                                const wMeta = BUILTIN_WIDGET_CATALOG.find((c) => c.kind === kind);
                                if (!wMeta) return null;
                                const active = page.widgets.some((w) => w.kind === kind);
                                return (
                                  <button
                                    key={kind}
                                    type="button"
                                    disabled={!canManagePermissions}
                                    onClick={() =>
                                      handleToggleWidgetOnPage(
                                        page.id,
                                        kind as Exclude<OsDesktopWidgetKind, 'CUSTOM_FUNCTION'>
                                      )
                                    }
                                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition cursor-pointer ${
                                      active
                                        ? 'border-blue-300 bg-blue-50 text-blue-900 font-semibold'
                                        : 'border-slate-200 bg-white text-slate-400 hover:text-slate-700'
                                    }`}
                                    title={wMeta.description}
                                  >
                                    {active && <Check className="w-2.5 h-2.5 text-blue-700" />}
                                    {wMeta.defaultTitle}
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {/* TAB 2: UPRAWNIENIA AKCJI */}
            {rightTab === 'permissions' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <label className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/50 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!canManagePermissions}
                      checked={Boolean(targetVisibleTabs.settlements)}
                      onChange={(e) =>
                        onUpdateUserVisibleTabs(selectedUser.uid, {
                          ...targetVisibleTabs,
                          settlements: e.target.checked,
                        })
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700"
                    />
                    <div className="text-xs">
                      <div className="font-bold text-slate-900">Rozliczenia budów (WZ ↔ FV)</div>
                      <div className="text-[11px] text-slate-600">
                        Odblokowuje silnik parowania WZ z fakturami.
                      </div>
                    </div>
                  </label>
                  <label className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/50 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!canManagePermissions}
                      checked={Boolean(
                        targetVisibleTabs.monthlyReports ?? targetVisibleTabs.settlements
                      )}
                      onChange={(e) =>
                        onUpdateUserVisibleTabs(selectedUser.uid, {
                          ...targetVisibleTabs,
                          monthlyReports: e.target.checked,
                        })
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700"
                    />
                    <div className="text-xs">
                      <div className="font-bold text-slate-900">Raport Miesięczny Szefa</div>
                      <div className="text-[11px] text-slate-600">
                        Podsumowania miesiąca i eksport PDF A4.
                      </div>
                    </div>
                  </label>
                  <label className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!canManagePermissions}
                      checked={resetPersonalOnSave}
                      onChange={(e) => onChangeResetPersonalOnSave(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-700"
                    />
                    <div className="text-xs">
                      <div className="font-bold text-slate-900">Nadpisz układ pracownika</div>
                      <div className="text-[11px] text-slate-600">
                        Zmiany pojawią się od razu po zapisie.
                      </div>
                    </div>
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {PERMISSION_DESCRIPTORS.map((desc) => {
                    const checked = Boolean(targetPerms[desc.key]);
                    return (
                      <label
                        key={desc.key}
                        className={`flex items-start justify-between gap-3 rounded-xl border p-3 cursor-pointer transition ${
                          checked
                            ? 'border-blue-300 bg-white shadow-2xs'
                            : 'border-slate-200 bg-slate-50/60'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900">{desc.label}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {desc.description}
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          disabled={!canManagePermissions}
                          checked={checked}
                          onChange={(e) =>
                            onUpdateUserPermissions(selectedUser.uid, {
                              ...targetPerms,
                              [desc.key]: e.target.checked,
                            })
                          }
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 shrink-0"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 3: PODPISY SVG, TELEFON I URZĄDZENIE */}
            {rightTab === 'signatures' && (
              <div className="space-y-3.5">
                {/* Contact + Device row */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-wrap items-end gap-2.5">
                  <label className="flex-1 min-w-[140px] space-y-1">
                    <span className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
                      <Phone className="w-3 h-3" />
                      Telefon
                    </span>
                    <input
                      type="tel"
                      value={phoneDraft}
                      onChange={(e) => setPhoneDraft(e.target.value)}
                      placeholder="np. 600 123 456"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </label>
                  <label className="flex-1 min-w-[160px] space-y-1">
                    <span className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
                      <Laptop className="w-3 h-3" />
                      Urządzenie
                    </span>
                    <input
                      type="text"
                      value={deviceLabelDraft}
                      onChange={(e) => setDeviceLabelDraft(e.target.value)}
                      placeholder="np. Tablet budowy / Biuro PC"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => handleSaveContactAndDevice(false)}
                    className="rounded-lg bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                  >
                    Zapisz dane
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveContactAndDevice(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 text-xs font-semibold text-blue-900 cursor-pointer whitespace-nowrap"
                    title={`Bieżące urządzenie: ${currentDevice.deviceId}`}
                  >
                    <Laptop className="w-3.5 h-3.5" />
                    Przypisz to urządzenie
                  </button>
                </div>

                {selectedEmployee?.deviceId && (
                  <div className="text-[11px] font-mono text-slate-500 px-0.5">
                    Przypisane ID urządzenia:{' '}
                    <strong className="text-slate-800">{selectedEmployee.deviceId}</strong>
                  </div>
                )}

                {selectedUser?.registeredDevices &&
                  selectedUser.registeredDevices.length > 0 && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-2.5 space-y-1.5 text-[11px]">
                      <div className="font-bold text-emerald-950">
                        Zarejestrowane urządzenia Push / Android ({selectedUser.registeredDevices.length}):
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedUser.registeredDevices.map((dev, idx) => (
                          <button
                            key={`${dev.label}-${idx}`}
                            type="button"
                            onClick={() => setDeviceLabelDraft(dev.label)}
                            title="Kliknij, aby wstawić jako etykietę urządzenia"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-100 text-emerald-900 font-semibold cursor-pointer"
                          >
                            <span>{dev.label}</span>
                            {dev.platform && (
                              <span className="text-[9px] font-mono text-emerald-700/80 uppercase">
                                {dev.platform}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                {/* Signature actions bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="text-xs font-bold text-slate-900">
                    Wzory podpisów SVG ({selectedEmployee?.signatureReferences.length ?? 0})
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isUploadingSig}
                      onClick={() => sigInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-violet-700 hover:bg-violet-800 disabled:opacity-50 px-3 py-1.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                    >
                      {isUploadingSig ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      Wgraj wzór podpisu (PNG/JPG)
                    </button>
                    <button
                      type="button"
                      disabled={isMatchingBench || totalSignatures === 0}
                      onClick={() => benchInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-violet-300 bg-violet-50 hover:bg-violet-100 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-violet-900 cursor-pointer whitespace-nowrap"
                    >
                      {isMatchingBench ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      Testuj podpis z pliku (ICP)
                    </button>
                  </div>
                </div>

                {/* Signatures gallery */}
                {selectedEmployee && selectedEmployee.signatureReferences.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {selectedEmployee.signatureReferences.map((sig) => {
                      const svgMarkup = buildSvgMarkup(sig.width, sig.height, sig.svgPath, '#0f172a');
                      return (
                        <div
                          key={sig.id}
                          className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-bold text-slate-900">{sig.label}</span>
                            <button
                              type="button"
                              onClick={() => onDeleteSignatureFromEmployee(selectedEmployee.id, sig.id)}
                              className="text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                              title="Usuń ten wzór podpisu"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="h-24 w-full rounded-lg border border-slate-200 bg-white p-2 flex items-center justify-center overflow-hidden">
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
                            <div className="flex items-center gap-2 font-semibold">
                              <button
                                type="button"
                                onClick={() =>
                                  downloadTextFile(
                                    `podpis_${selectedUser.displayName.replace(/\s+/g, '_')}.svg`,
                                    svgMarkup,
                                    'image/svg+xml'
                                  )
                                }
                                className="text-blue-700 hover:underline cursor-pointer"
                              >
                                SVG
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  downloadTextFile(
                                    `podpis_${selectedUser.displayName.replace(/\s+/g, '_')}.json`,
                                    JSON.stringify(
                                      {
                                        employeeId: selectedEmployee.id,
                                        employeeName: selectedUser.displayName,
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
                                className="text-blue-700 hover:underline cursor-pointer"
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
                  <div className="rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/50 p-8 text-center text-xs text-slate-500">
                    Brak zapisanych wzorów podpisu dla <strong>{selectedUser.displayName}</strong>.
                    Wgraj wycinek PNG/JPG powyżej albo wytnij podpis Lupą AI na dowolnym WZ/FV —
                    wszystkie wzory zapisują się automatycznie w chmurze Firestore.
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* MODAL: Progi podpisów ICP */}
      {showPolicyModal && (
        <div
          className="fixed inset-0 z-[1060] bg-slate-950/60 backdrop-blur-xs p-4 flex items-center justify-center"
          onClick={() => setShowPolicyModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">
                Polityka rozpoznawania podpisów (SVG / ICP)
              </h3>
              <button
                type="button"
                onClick={() => setShowPolicyModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">
                    Próg automatycznego dopasowania (Strefa zielona)
                  </span>
                  <span className="font-mono font-bold text-emerald-700">
                    ≥ {signaturePolicy.autoApproveThreshold.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={0.98}
                  step={0.01}
                  value={signaturePolicy.autoApproveThreshold}
                  onChange={(e) => {
                    const nextAuto = Number(e.target.value);
                    onUpdateSignaturePolicy({
                      ...signaturePolicy,
                      autoApproveThreshold: nextAuto,
                      reviewMinThreshold: Math.min(
                        signaturePolicy.reviewMinThreshold,
                        Number((nextAuto - 0.05).toFixed(2))
                      ),
                    });
                  }}
                  className="w-full accent-emerald-700"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">
                    Dolny próg kolejki decyzyjnej Tak / Nie (Strefa żółta)
                  </span>
                  <span className="font-mono font-bold text-amber-700">
                    {signaturePolicy.reviewMinThreshold.toFixed(2)} –{' '}
                    {signaturePolicy.autoApproveThreshold.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.45}
                  max={Number((signaturePolicy.autoApproveThreshold - 0.03).toFixed(2))}
                  step={0.01}
                  value={signaturePolicy.reviewMinThreshold}
                  onChange={(e) =>
                    onUpdateSignaturePolicy({
                      ...signaturePolicy,
                      reviewMinThreshold: Number(e.target.value),
                    })
                  }
                  className="w-full accent-amber-600"
                />
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={signaturePolicy.autoAddApprovedAsNewVersion}
                  onChange={(e) =>
                    onUpdateSignaturePolicy({
                      ...signaturePolicy,
                      autoAddApprovedAsNewVersion: e.target.checked,
                    })
                  }
                  className="mt-0.5 rounded border-slate-300 text-blue-700"
                />
                <div className="text-xs">
                  <div className="font-bold text-slate-900">
                    Automatycznie dopisuj zatwierdzone podpisy jako v2, v3…
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Oryginał v1 pozostaje nienaruszony. Kolejne warianty zwiększają trafność za 0 zł AI.
                  </div>
                </div>
              </label>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setShowPolicyModal(false)}
                  className="rounded-lg bg-slate-900 hover:bg-slate-800 px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  Gotowe
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Wyniki testu ICP podpisu z pliku */}
      {benchModal && (
        <div
          className="fixed inset-0 z-[1060] bg-slate-950/60 backdrop-blur-xs p-4 flex items-center justify-center"
          onClick={() => setBenchModal(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[85vh] rounded-2xl border border-slate-200 bg-white shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div className="text-sm font-extrabold text-slate-900">
                Dopasowanie ICP dla pliku: <span className="text-violet-700">{benchModal.fileName}</span>
              </div>
              <button
                type="button"
                onClick={() => setBenchModal(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {benchModal.rows.slice(0, 6).map((row, idx) => (
                <div
                  key={`${row.employee.id}_${row.signature.id}`}
                  className={`rounded-xl border p-3 space-y-2 text-xs ${
                    idx === 0 && row.metrics.score >= 0.6
                      ? 'border-emerald-300 bg-emerald-50/30'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 truncate">
                      {idx + 1}. {row.employee.name}
                    </span>
                    <span
                      className={`font-mono font-bold ${
                        row.metrics.score >= signaturePolicy.autoApproveThreshold
                          ? 'text-emerald-700'
                          : row.metrics.score >= signaturePolicy.reviewMinThreshold
                            ? 'text-amber-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {row.metrics.score.toFixed(3)}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">
                    skala {row.metrics.scale.toFixed(2)}× · obrót {row.metrics.angleDeg.toFixed(1)}°
                    · błąd {row.metrics.errorPercent.toFixed(1)}%
                  </div>
                  <div className="h-28 w-full rounded-lg border border-slate-200 bg-white p-1.5 flex items-center justify-center overflow-hidden">
                    <svg
                      viewBox={`0 0 ${row.candWidth} ${row.candHeight}`}
                      className="max-h-full max-w-full h-auto w-auto"
                    >
                      <path d={row.candSvgPath} fill="#0f172a" fillOpacity={0.62} fillRule="evenodd" />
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
                      className="inline-flex items-center gap-1 text-blue-700 hover:underline shrink-0 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      wynik.svg
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
