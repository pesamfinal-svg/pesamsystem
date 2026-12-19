import {
  evaluateSitePurchaseRules,
  tryDeterministicConstructionCategory,
} from './categoryCatalog';
import {
  normalizeNip,
  parsePolishNumber,
  parseVatRate,
  verifyDocumentMath,
} from './mathEngine';
import type {
  CanonicalColumnField,
  ConstructionSite,
  ContractorTemplate,
  DocumentCorrectionHistoryEntry,
  DocumentCorrectionWorkflow,
  EmployeeProfile,
  EmployeeSignatureReference,
  ExtractedFinancialDocument,
  FinancialLineItem,
  IncomingDocumentLineRow,
  IncomingDocumentRecord,
  MathVerificationReport,
  OperatorPermissions,
  OperatorProfile,
  OperatorRole,
  OsDesktopPage,
  OsDesktopWidgetConfig,
  OsDesktopWidgetKind,
  OsVisibleTabs,
  OsWidgetGridRect,
  OsWidgetSortField,
  PhysicalSignatureVerification,
  SignaturePolicyConfig,
  UserOsSettings,
  VirtualColumnMapping,
} from './types';
import { DEFAULT_SIGNATURE_POLICY } from './osCapabilityManual';

export interface PermissionMeta {
  key: keyof OperatorPermissions;
  label: string;
  description: string;
}

export const PERMISSION_DESCRIPTORS: PermissionMeta[] = [
  {
    key: 'canUploadDocuments',
    label: 'Wgrywanie dokumentów',
    description: 'Dodawanie skanów PDF/JPG i uruchamianie odczytu AI.',
  },
  {
    key: 'canSignDocuments',
    label: 'Podpisywanie / odbiór WZ',
    description: 'Zatwierdzanie odbioru towaru i akceptacja dokumentu w obiegu.',
  },
  {
    key: 'canApproveSignatures',
    label: 'Zatwierdzanie fizycznych podpisów',
    description:
      'Decyzje Tak/Nie dla odręcznych podpisów ze strefy niepewności oraz dopisywanie nowych wersji wzorca pracownika.',
  },
  {
    key: 'canSendToAccountingReview',
    label: 'Wysyłanie do korekty księgowej',
    description: 'Kierowanie dokumentu z uwagami do Księgowości do poprawy i zatwierdzenia.',
  },
  {
    key: 'canEditAmounts',
    label: 'Edycja kwot i pozycji',
    description: 'Ręczna zmiana cen, ilości, VAT i podsumowań na odczytanych dokumentach.',
  },
  {
    key: 'canApproveCorrections',
    label: 'Zatwierdzanie korekt księgowych',
    description: 'Zapis poprawionych kwot w bazie i zamykanie zgłoszeń korekty.',
  },
  {
    key: 'canManageTemplates',
    label: 'Zarządzanie wzorcami i regułami',
    description: 'Zapisywanie wzorców dostawców, zasad budowy i zakładek Lupy AI.',
  },
  {
    key: 'canDeleteDocuments',
    label: 'Usuwanie dokumentów z bazy',
    description: 'Trwałe usuwanie wpisów oraz ich skanów z rejestru.',
  },
  {
    key: 'canManagePermissions',
    label: 'Zmiana uprawnień użytkowników',
    description: 'Konfiguracja ról i dostępów dla pozostałych pracowników w QDŁATY OS.',
  },
];

export function isSystemAppKind(kind: OsDesktopWidgetKind): boolean {
  return kind.startsWith('APP_');
}

export type WidgetTier = 'HERO' | 'PRIMARY_APP' | 'SECONDARY_APP' | 'WIDGET';
export type WidgetRequiredPermission =
  | keyof OperatorPermissions
  | 'ADMIN_ONLY'
  | 'SETTLEMENTS_TAB'
  | 'MONTHLY_REPORTS_TAB';

export const BUILTIN_WIDGET_CATALOG: {
  kind: Exclude<OsDesktopWidgetKind, 'CUSTOM_FUNCTION'>;
  category: 'APP' | 'WIDGET';
  tier?: WidgetTier;
  requiredPermission?: WidgetRequiredPermission;
  defaultTileMode: 'ICON' | 'EXPANDED';
  defaultTitle: string;
  description: string;
  defaultColSpan: 1 | 2;
  defaultSortBy: OsWidgetSortField;
}[] = [
  {
    kind: 'HERO_UPLOAD_DROPZONE',
    category: 'WIDGET',
    tier: 'HERO',
    requiredPermission: 'canUploadDocuments',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Wgraj dokument (Dropzone)',
    description: 'Strefa szybkiego przeciągania PDF, skanów i zdjęć WZ/FV z licznikiem ostatnich plików.',
    defaultColSpan: 2,
    defaultSortBy: 'date',
  },
  {
    kind: 'LIVE_QUEUES_BAR',
    category: 'WIDGET',
    tier: 'HERO',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Kolejki dnia na żywo',
    description: '4 klikalne kolejki: do księgowej, od kierowcy (czeka na kierownika), podpisy Tak/Nie i otwarte WZ ↔ FV.',
    defaultColSpan: 2,
    defaultSortBy: 'date',
  },
  {
    kind: 'APP_DOCUMENT_EXPLORER',
    category: 'APP',
    tier: 'PRIMARY_APP',
    defaultTileMode: 'ICON',
    defaultTitle: 'Przeglądarka i Obieg Dokumentów',
    description: '3-kolumnowy eksplorator z folderami obiegu/budów, podglądem skanu, Messengerem i drzewkiem JSON.',
    defaultColSpan: 1,
    defaultSortBy: 'date',
  },
  {
    kind: 'APP_MONTHLY_REPORT',
    category: 'APP',
    tier: 'PRIMARY_APP',
    requiredPermission: 'MONTHLY_REPORTS_TAB',
    defaultTileMode: 'ICON',
    defaultTitle: 'Raport Miesięczny Szefa',
    description: 'Interaktywny raport zamknięcia miesiąca (budowa / podwykonawca), podpis cyfrowy, PDF A4 i czat AI.',
    defaultColSpan: 1,
    defaultSortBy: 'date',
  },
  {
    kind: 'APP_UPLOAD',
    category: 'APP',
    tier: 'SECONDARY_APP',
    requiredPermission: 'canUploadDocuments',
    defaultTileMode: 'ICON',
    defaultTitle: 'Analizator OCR i Fiszki',
    description: 'Pełny analizator PDF i skanów z kartką dokumentu oraz kolorowymi fiszkami.',
    defaultColSpan: 1,
    defaultSortBy: 'date',
  },
  {
    kind: 'APP_DATABASE',
    category: 'APP',
    tier: 'SECONDARY_APP',
    defaultTileMode: 'ICON',
    defaultTitle: 'Baza dokumentów (tabele)',
    description: 'Spływające dokumenty, rejestr, rozliczenia, koszty i katalog pozycji.',
    defaultColSpan: 1,
    defaultSortBy: 'date',
  },
  {
    kind: 'APP_SETTLEMENTS',
    category: 'APP',
    tier: 'PRIMARY_APP',
    requiredPermission: 'SETTLEMENTS_TAB',
    defaultTileMode: 'ICON',
    defaultTitle: 'Rozliczenia budów (WZ ↔ FV)',
    description: 'Parowanie dokumentów WZ z fakturami VAT, rabaty i otwarte pozycje.',
    defaultColSpan: 1,
    defaultSortBy: 'date',
  },
  {
    kind: 'APP_EMPLOYEES',
    category: 'APP',
    tier: 'SECONDARY_APP',
    defaultTileMode: 'ICON',
    defaultTitle: 'Pracownicy i Podpisy',
    description: 'Kartoteka pracowników, wzory podpisów SVG (v1, v2…) i akceptacje.',
    defaultColSpan: 1,
    defaultSortBy: 'name',
  },
  {
    kind: 'APP_SITES',
    category: 'APP',
    tier: 'SECONDARY_APP',
    defaultTileMode: 'ICON',
    defaultTitle: 'Budowy i Zasady',
    description: 'Lista inwestycji, aliasy dopasowania oraz zasady zakupowe szefa.',
    defaultColSpan: 1,
    defaultSortBy: 'name',
  },
  {
    kind: 'APP_TEMPLATES',
    category: 'APP',
    tier: 'SECONDARY_APP',
    requiredPermission: 'canManageTemplates',
    defaultTileMode: 'ICON',
    defaultTitle: 'Wzorce Kontrahentów',
    description: 'Szablony OCR dostawców, reguły matematyczne i mapowanie kolumn.',
    defaultColSpan: 1,
    defaultSortBy: 'name',
  },
  {
    kind: 'APP_MATH_SKILLS',
    category: 'APP',
    tier: 'SECONDARY_APP',
    requiredPermission: 'canManageTemplates',
    defaultTileMode: 'ICON',
    defaultTitle: 'Matematyka i Skille',
    description: 'Zamrożone reguły audytu matematycznego big.js i weryfikacja VAT.',
    defaultColSpan: 1,
    defaultSortBy: 'name',
  },
  {
    kind: 'APP_ANDROID_APK',
    category: 'APP',
    tier: 'SECONDARY_APP',
    requiredPermission: 'ADMIN_ONLY',
    defaultTileMode: 'ICON',
    defaultTitle: 'Aplikacja Android (APK)',
    description: 'Pobierz aktualną wersję PESAM PLAC (.apk) lub wgraj nowe wydanie.',
    defaultColSpan: 1,
    defaultSortBy: 'date',
  },
  {
    kind: 'INCOMING_FEED',
    category: 'WIDGET',
    tier: 'WIDGET',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Spływające dokumenty',
    description: 'Pełna lista WZ i faktur z sortowaniem, skanem i otwieraniem fiszek.',
    defaultColSpan: 2,
    defaultSortBy: 'date',
  },
  {
    kind: 'SIGNATURE_APPROVALS',
    category: 'WIDGET',
    tier: 'WIDGET',
    requiredPermission: 'canApproveSignatures',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Weryfikacja podpisów fizycznych (Tak / Nie)',
    description:
      'Kolejka podpisów odręcznych wymagających decyzji i dopisywania kolejnych wersji wzorca (v2, v3…).',
    defaultColSpan: 1,
    defaultSortBy: 'date',
  },
  {
    kind: 'APPROVAL_CORRECTIONS',
    category: 'WIDGET',
    tier: 'WIDGET',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Obieg podpisów i korekt księgowych',
    description: 'Dokumenty wysłane do weryfikacji księgowej oraz WZ czekające na podpis.',
    defaultColSpan: 2,
    defaultSortBy: 'date',
  },
  {
    kind: 'SITE_COSTS',
    category: 'WIDGET',
    tier: 'WIDGET',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Koszty według budów',
    description: 'Zestawienie netto/brutto, wykres rankingowy oraz alerty dla każdej inwestycji.',
    defaultColSpan: 1,
    defaultSortBy: 'gross',
  },
  {
    kind: 'SUPPLIER_COSTS',
    category: 'WIDGET',
    tier: 'WIDGET',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Wydatki u dostawców i podwykonawców',
    description: 'Podsumowanie zakupów i wykres porównawczy w hurtowniach i usługach.',
    defaultColSpan: 1,
    defaultSortBy: 'gross',
  },
  {
    kind: 'ITEM_CATALOG',
    category: 'WIDGET',
    tier: 'WIDGET',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Katalog pozycji i cen',
    description: 'Wyszukiwarka materiałów, kodów GTIN i cen jednostkowych ze wszystkich dokumentów.',
    defaultColSpan: 2,
    defaultSortBy: 'gross',
  },
  {
    kind: 'RULE_ALERTS',
    category: 'WIDGET',
    tier: 'WIDGET',
    defaultTileMode: 'EXPANDED',
    defaultTitle: 'Alerty zasad budowy',
    description: 'Pozycje naruszające wytyczne zakupowe przypisane do budów.',
    defaultColSpan: 1,
    defaultSortBy: 'date',
  },
];

export function isWidgetAllowedForOperator(
  kind: OsDesktopWidgetKind,
  permissions: OperatorPermissions,
  isAdmin: boolean,
  visibleTabs?: OsVisibleTabs
): boolean {
  if (kind === 'CUSTOM_FUNCTION') return true;
  const meta = BUILTIN_WIDGET_CATALOG.find((c) => c.kind === kind);
  if (!meta) return true;
  if (!meta.requiredPermission) return true;
  if (isAdmin) return true;

  switch (meta.requiredPermission) {
    case 'ADMIN_ONLY':
      return false;
    case 'SETTLEMENTS_TAB':
      return Boolean(visibleTabs?.settlements);
    case 'MONTHLY_REPORTS_TAB':
      return Boolean(visibleTabs?.monthlyReports || visibleTabs?.settlements);
    default:
      return Boolean(permissions[meta.requiredPermission]);
  }
}

export function getDefaultPermissionsForRole(role: OperatorRole): OperatorPermissions {
  switch (role) {
    case 'BIURO':
      return {
        canUploadDocuments: true,
        canSignDocuments: true,
        canApproveSignatures: true,
        canEditAmounts: true,
        canApproveCorrections: true,
        canSendToAccountingReview: true,
        canManageTemplates: true,
        canDeleteDocuments: true,
        canManagePermissions: false,
      };
    case 'SZEF':
      return {
        canUploadDocuments: true,
        canSignDocuments: true,
        canApproveSignatures: true,
        canEditAmounts: false,
        canApproveCorrections: false,
        canSendToAccountingReview: true,
        canManageTemplates: true,
        canDeleteDocuments: true,
        canManagePermissions: true,
      };
    case 'KIEROWNIK':
      return {
        canUploadDocuments: true,
        canSignDocuments: true,
        canApproveSignatures: true,
        canEditAmounts: false,
        canApproveCorrections: false,
        canSendToAccountingReview: true,
        canManageTemplates: false,
        canDeleteDocuments: false,
        canManagePermissions: false,
      };
    case 'ZAOPATRZENIE':
    default:
      return {
        canUploadDocuments: true,
        canSignDocuments: false,
        canApproveSignatures: false,
        canEditAmounts: false,
        canApproveCorrections: false,
        canSendToAccountingReview: true,
        canManageTemplates: false,
        canDeleteDocuments: false,
        canManagePermissions: false,
      };
  }
}

function makeAppShortcutWidget(
  id: string,
  kind: Exclude<OsDesktopWidgetKind, 'CUSTOM_FUNCTION'>
): OsDesktopWidgetConfig {
  const meta = BUILTIN_WIDGET_CATALOG.find((c) => c.kind === kind);
  return {
    id,
    kind,
    title: meta?.defaultTitle ?? kind,
    colSpan: 1,
    sortBy: meta?.defaultSortBy ?? 'date',
    sortDir: 'desc',
    tileMode: 'ICON',
  };
}

export function getDefaultOsWidgetsForRole(role: OperatorRole): OsDesktopWidgetConfig[] {
  switch (role) {
    case 'SZEF':
      return [
        makeAppShortcutWidget('app_szef_upload', 'APP_UPLOAD'),
        makeAppShortcutWidget('app_szef_db', 'APP_DATABASE'),
        makeAppShortcutWidget('app_szef_settlements', 'APP_SETTLEMENTS'),
        makeAppShortcutWidget('app_szef_employees', 'APP_EMPLOYEES'),
        makeAppShortcutWidget('app_szef_sites', 'APP_SITES'),
        makeAppShortcutWidget('app_szef_templates', 'APP_TEMPLATES'),
        makeAppShortcutWidget('app_szef_math', 'APP_MATH_SKILLS'),
        makeAppShortcutWidget('app_szef_apk', 'APP_ANDROID_APK'),
        {
          id: 'w_szef_sites',
          kind: 'SITE_COSTS',
          title: 'Koszty według budów',
          colSpan: 1,
          sortBy: 'gross',
          sortDir: 'desc',
          tileMode: 'EXPANDED',
        },
        {
          id: 'w_szef_approvals',
          kind: 'APPROVAL_CORRECTIONS',
          title: 'Obieg podpisów i korekt księgowych',
          colSpan: 1,
          sortBy: 'date',
          sortDir: 'desc',
          tileMode: 'EXPANDED',
        },
      ];

    case 'BIURO':
      return [
        makeAppShortcutWidget('app_biuro_upload', 'APP_UPLOAD'),
        makeAppShortcutWidget('app_biuro_db', 'APP_DATABASE'),
        makeAppShortcutWidget('app_biuro_settlements', 'APP_SETTLEMENTS'),
        makeAppShortcutWidget('app_biuro_templates', 'APP_TEMPLATES'),
        makeAppShortcutWidget('app_biuro_employees', 'APP_EMPLOYEES'),
        makeAppShortcutWidget('app_biuro_sites', 'APP_SITES'),
        {
          id: 'w_biuro_corrections',
          kind: 'APPROVAL_CORRECTIONS',
          title: 'Kolejka korekt księgowych i podpisów',
          colSpan: 1,
          sortBy: 'date',
          sortDir: 'desc',
          tileMode: 'EXPANDED',
        },
        {
          id: 'w_biuro_suppliers',
          kind: 'SUPPLIER_COSTS',
          title: 'Wydatki u dostawców',
          colSpan: 1,
          sortBy: 'gross',
          sortDir: 'desc',
          tileMode: 'EXPANDED',
        },
      ];

    case 'KIEROWNIK':
      return [
        makeAppShortcutWidget('app_kier_upload', 'APP_UPLOAD'),
        makeAppShortcutWidget('app_kier_db', 'APP_DATABASE'),
        makeAppShortcutWidget('app_kier_employees', 'APP_EMPLOYEES'),
        makeAppShortcutWidget('app_kier_apk', 'APP_ANDROID_APK'),
        {
          id: 'w_kier_approvals',
          kind: 'APPROVAL_CORRECTIONS',
          title: 'WZ do podpisu i korekty',
          colSpan: 2,
          sortBy: 'date',
          sortDir: 'desc',
          tileMode: 'EXPANDED',
        },
      ];

    case 'ZAOPATRZENIE':
    default:
      return [
        makeAppShortcutWidget('app_zaop_upload', 'APP_UPLOAD'),
        makeAppShortcutWidget('app_zaop_db', 'APP_DATABASE'),
        makeAppShortcutWidget('app_zaop_apk', 'APP_ANDROID_APK'),
        {
          id: 'w_zaop_suppliers',
          kind: 'SUPPLIER_COSTS',
          title: 'Wydatki u dostawców',
          colSpan: 1,
          sortBy: 'gross',
          sortDir: 'desc',
          tileMode: 'EXPANDED',
        },
      ];
  }
}

function makeExpandedWidget(
  id: string,
  kind: Exclude<OsDesktopWidgetKind, 'CUSTOM_FUNCTION'>,
  colSpan: 1 | 2
): OsDesktopWidgetConfig {
  const meta = BUILTIN_WIDGET_CATALOG.find((c) => c.kind === kind);
  return {
    id,
    kind,
    title: meta?.defaultTitle ?? kind,
    colSpan,
    sortBy: meta?.defaultSortBy ?? 'date',
    sortDir: 'desc',
    tileMode: 'EXPANDED',
  };
}

/**
 * Domyślne nazwane pulpity (styl Android) dla każdej roli — bez APP_ANDROID_APK (przeniesionego do menu użytkownika)
 * i z czytelnym rozdzieleniem pracy dziennej od wykresów i raportów.
 */
export function getDefaultOsPagesForRole(role: OperatorRole): OsDesktopPage[] {
  const heroAndQueues: OsDesktopWidgetConfig[] = [
    makeExpandedWidget('w_hero_dropzone', 'HERO_UPLOAD_DROPZONE', 2),
    makeExpandedWidget('w_hero_queues', 'LIVE_QUEUES_BAR', 2),
  ];

  const primaryWorkApps: OsDesktopWidgetConfig[] = [
    makeAppShortcutWidget('app_explorer', 'APP_DOCUMENT_EXPLORER'),
    ...(role === 'SZEF' || role === 'BIURO'
      ? [makeAppShortcutWidget('app_settlements', 'APP_SETTLEMENTS')]
      : []),
    ...(role === 'SZEF' || role === 'BIURO'
      ? [makeAppShortcutWidget('app_monthly_report', 'APP_MONTHLY_REPORT')]
      : []),
  ];

  const secondaryCarts: OsDesktopWidgetConfig[] = [
    makeAppShortcutWidget('app_sites', 'APP_SITES'),
    makeAppShortcutWidget('app_employees', 'APP_EMPLOYEES'),
    ...(role === 'SZEF' || role === 'BIURO'
      ? [makeAppShortcutWidget('app_templates', 'APP_TEMPLATES')]
      : []),
    ...(role === 'SZEF' ? [makeAppShortcutWidget('app_math_skills', 'APP_MATH_SKILLS')] : []),
  ];

  return [
    {
      id: 'page_daily',
      name: 'Codzienna praca',
      widgets: [...heroAndQueues, ...primaryWorkApps, ...secondaryCarts],
    },
    {
      id: 'page_analytics',
      name: 'Koszty i wykresy',
      widgets: [
        makeExpandedWidget('w_an_sites', 'SITE_COSTS', 1),
        makeExpandedWidget('w_an_suppliers', 'SUPPLIER_COSTS', 1),
        makeExpandedWidget('w_an_approvals', 'APPROVAL_CORRECTIONS', 2),
        ...(role === 'SZEF' || role === 'BIURO' || role === 'KIEROWNIK'
          ? [makeExpandedWidget('w_an_signatures', 'SIGNATURE_APPROVALS', 1)]
          : []),
        makeExpandedWidget('w_an_alerts', 'RULE_ALERTS', 1),
      ],
    },
  ];
}

/**
 * Zwraca aktywne nazwane pulpity użytkownika, płynnie migrując starsze konta z płaską listą `widgets`.
 */
export function resolveOsDesktopPages(
  settings: UserOsSettings,
  role: OperatorRole
): OsDesktopPage[] {
  if (Array.isArray(settings.pages) && settings.pages.length > 0) {
    return settings.pages.map((p, idx) => ({
      id: p.id || `page_${idx + 1}`,
      name: (p.name || `Pulpit ${idx + 1}`).trim(),
      widgets: Array.isArray(p.widgets) ? p.widgets : [],
    }));
  }

  // Migracja: zachowaj niestandardowe widżety / funkcje AI przypięte w starszym widoku,
  // odrzucając przeniesiony kafelek APP_ANDROID_APK
  const defaults = getDefaultOsPagesForRole(role);
  const legacyCustom = (settings.widgets ?? []).filter(
    (w) => w.kind === 'CUSTOM_FUNCTION'
  );
  if (legacyCustom.length > 0) {
    defaults[1] = {
      ...defaults[1],
      widgets: [...defaults[1].widgets, ...legacyCustom],
    };
  }
  return defaults;
}

export function resolveUserOsSettings(
  operator: OperatorProfile,
  storedMap: Record<string, UserOsSettings>
): UserOsSettings {
  const existing = storedMap[operator.id];
  const defaultPerms = getDefaultPermissionsForRole(operator.role);
  const defaultVisibleTabs = { settlements: operator.role === 'SZEF' };
  if (!existing) {
    return {
      operatorId: operator.id,
      widgets: getDefaultOsWidgetsForRole(operator.role),
      permissions: defaultPerms,
      visibleTabs: defaultVisibleTabs,
      locked: false,
      updatedAtIso: new Date().toISOString(),
    };
  }
  return {
    ...existing,
    operatorId: operator.id,
    permissions: {
      ...defaultPerms,
      ...(existing.permissions ?? {}),
    },
    visibleTabs: existing.visibleTabs ?? defaultVisibleTabs,
    locked: Boolean(existing.locked),
    widgets:
      Array.isArray(existing.widgets) && existing.widgets.length > 0
        ? existing.widgets
        : getDefaultOsWidgetsForRole(operator.role),
  };
}

export function reorderWidgets(
  widgets: OsDesktopWidgetConfig[],
  fromId: string,
  toId: string
): OsDesktopWidgetConfig[] {
  if (!fromId || !toId || fromId === toId) return widgets;
  const fromIdx = widgets.findIndex((w) => w.id === fromId);
  const toIdx = widgets.findIndex((w) => w.id === toId);
  if (fromIdx < 0 || toIdx < 0) return widgets;
  const next = [...widgets];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export function moveWidgetByOffset(
  widgets: OsDesktopWidgetConfig[],
  widgetId: string,
  delta: -1 | 1
): OsDesktopWidgetConfig[] {
  const idx = widgets.findIndex((w) => w.id === widgetId);
  if (idx < 0) return widgets;
  const target = idx + delta;
  if (target < 0 || target >= widgets.length) return widgets;
  const next = [...widgets];
  const [moved] = next.splice(idx, 1);
  next.splice(target, 0, moved);
  return next;
}

export function toggleWidgetColSpan(
  widgets: OsDesktopWidgetConfig[],
  widgetId: string
): OsDesktopWidgetConfig[] {
  return widgets.map((w) =>
    w.id === widgetId ? { ...w, colSpan: w.colSpan === 2 ? 1 : 2 } : w
  );
}

export function toggleWidgetTileMode(
  widgets: OsDesktopWidgetConfig[],
  widgetId: string
): OsDesktopWidgetConfig[] {
  return widgets.map((w) => {
    if (w.id !== widgetId) return w;
    const currentMode: 'ICON' | 'EXPANDED' =
      w.tileMode ?? (isSystemAppKind(w.kind) ? 'ICON' : 'EXPANDED');
    const nextMode: 'ICON' | 'EXPANDED' = currentMode === 'ICON' ? 'EXPANDED' : 'ICON';
    const nextRect: OsWidgetGridRect | undefined = w.gridRect
      ? {
          ...w.gridRect,
          w: nextMode === 'ICON' ? 3 : 6,
          h: nextMode === 'ICON' ? 3 : 6,
        }
      : undefined;
    return {
      ...w,
      tileMode: nextMode,
      colSpan: nextMode === 'ICON' ? 1 : w.colSpan,
      ...(nextRect ? { gridRect: nextRect } : {}),
    };
  });
}

export function setWidgetPresenceOnDesktop(
  widgets: OsDesktopWidgetConfig[],
  kind: Exclude<OsDesktopWidgetKind, 'CUSTOM_FUNCTION'>,
  enabled: boolean
): OsDesktopWidgetConfig[] {
  const exists = widgets.some((w) => w.kind === kind);
  if (enabled) {
    if (exists) return widgets;
    const meta = BUILTIN_WIDGET_CATALOG.find((c) => c.kind === kind);
    const nextWidget: OsDesktopWidgetConfig = {
      id: `w_${kind.toLowerCase()}_${Date.now().toString(36)}`,
      kind,
      title: meta?.defaultTitle ?? kind,
      colSpan: meta?.defaultColSpan ?? 1,
      sortBy: meta?.defaultSortBy ?? 'date',
      sortDir: 'desc',
      tileMode: meta?.defaultTileMode ?? (isSystemAppKind(kind) ? 'ICON' : 'EXPANDED'),
    };
    const nextList = isSystemAppKind(kind) ? [nextWidget, ...widgets] : [...widgets, nextWidget];
    return ensureWidgetGridRects(
      nextList.map((w) => {
        const { gridRect: _drop, ...rest } = w;
        return rest;
      })
    );
  }
  if (!exists) return widgets;
  return widgets.filter((w) => w.kind !== kind);
}

export function sortIncomingRecords(
  records: IncomingDocumentRecord[],
  sortBy: OsWidgetSortField,
  sortDir: 'asc' | 'desc'
): IncomingDocumentRecord[] {
  const factor = sortDir === 'asc' ? 1 : -1;
  return [...records].sort((a, b) => {
    switch (sortBy) {
      case 'gross':
        return ((a.podsumowanie.razemBrutto ?? 0) - (b.podsumowanie.razemBrutto ?? 0)) * factor;
      case 'net':
        return ((a.podsumowanie.razemNetto ?? 0) - (b.podsumowanie.razemNetto ?? 0)) * factor;
      case 'supplier':
        return a.dostawca.nazwa.localeCompare(b.dostawca.nazwa, 'pl') * factor;
      case 'docNo':
      case 'name':
        return a.dokument.numer.localeCompare(b.dokument.numer, 'pl') * factor;
      case 'date':
      default: {
        const da = a.dokument.dataWystawienia || a.meta.processedAtIso || '';
        const db = b.dokument.dataWystawienia || b.meta.processedAtIso || '';
        const cmp = da.localeCompare(db);
        if (cmp !== 0) return cmp * factor;
        return a.meta.processedAtIso.localeCompare(b.meta.processedAtIso) * factor;
      }
    }
  });
}

function guessCanonicalFieldFromHeader(header: string): CanonicalColumnField {
  const low = header
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .trim();

  if (/^(lp|l\.p\.?|poz\.?|nr)$/.test(low)) return 'lineNo';
  if (low.includes('nazwa') || low.includes('towar') || low.includes('uslug') || low.includes('opis')) {
    return 'productName';
  }
  if (low.includes('gtin') || /\bean\b/.test(low)) return 'custom';
  if (low.includes('pkwiu') || low.includes('indeks') || low.includes('symbol') || /\bkod\b/.test(low)) {
    return 'codePkwiu';
  }
  if (low.includes('ilosc') || low.includes('il.')) return 'quantity';
  if (low === 'jm' || low === 'j.m.' || low === 'j.m' || low.includes('jedn')) return 'unit';
  if (low.includes('rabat') || low.includes('upust')) return 'discountPercent';
  if (low.includes('stawka') || low === 'vat' || low === 'vat %' || low === 'ptu') return 'vatRate';
  if (low.includes('cena') && low.includes('brutto')) return 'unitGrossPrice';
  if (low.includes('cena')) return 'unitNetPrice';
  if (low.includes('wart') && low.includes('brutto')) return 'grossValue';
  if (low.includes('wart') && low.includes('netto')) return 'netValue';
  if ((low.includes('kwota') || low.includes('wart')) && low.includes('vat')) return 'vatValue';
  if (low.includes('brutto')) return 'grossValue';
  if (low.includes('netto')) return 'netValue';
  return 'custom';
}

function synthesizeFallbackTemplate(record: IncomingDocumentRecord): ContractorTemplate {
  const printedKeys = new Set<string>();
  const virtualKeys = new Set<string>();
  for (const row of record.tabelaPozycji) {
    for (const k of Object.keys(row.zWydruku ?? {})) printedKeys.add(k);
    for (const k of Object.keys(row.wirtualneWyliczone ?? {})) virtualKeys.add(k);
  }

  const columns: VirtualColumnMapping[] = [
    {
      sourceHeader: 'Lp.',
      canonicalField: 'lineNo',
      columnSource: 'PRINTED',
      dataType: 'integer',
      required: true,
      verbalRule: 'Numer porządkowy pozycji.',
    },
  ];
  for (const key of printedKeys) {
    const field = guessCanonicalFieldFromHeader(key);
    columns.push({
      sourceHeader: key,
      canonicalField: field,
      columnSource: 'PRINTED',
      dataType:
        field === 'productName' || field === 'unit' || field === 'codePkwiu' || field === 'custom'
          ? 'string'
          : field === 'vatRate' || field === 'discountPercent'
            ? 'percent'
            : field === 'quantity'
              ? 'decimal'
              : 'currency',
      required: field === 'productName' || field === 'quantity',
      verbalRule: `Kolumna z wydruku: ${key}`,
    });
  }
  for (const key of virtualKeys) {
    const field = guessCanonicalFieldFromHeader(key);
    columns.push({
      sourceHeader: key,
      canonicalField: field,
      columnSource: 'VIRTUAL',
      dataType: 'currency',
      required: false,
      verbalRule: `Kolumna wyliczona wirtualnie: ${key}`,
    });
  }

  const hasMoney =
    record.podsumowanie.razemBrutto !== null || record.podsumowanie.razemNetto !== null;

  return {
    id: record.meta.templateId || `tpl_rehydrated_${record.meta.documentId}`,
    ownerId: 'local-demo',
    contractorNip: record.dostawca.nip,
    contractorName: record.dostawca.nazwa,
    templateName: record.meta.templateName || `${record.dostawca.nazwa} (${record.dokument.typ})`,
    verbalDescription: 'Wzorzec odtworzony z zapisanego dokumentu.',
    documentType: record.dokument.typ,
    mathMode: hasMoney ? 'NETTO_DRIVEN' : 'QUANTITY_ONLY',
    vatAggregationMode: 'PER_BUCKET',
    columns,
    extractionRules: {
      headerKeywords: columns.map((c) => c.sourceHeader),
      unitMultipliers: {},
      priceBasisPerUnit: 'PER_STATED_UNIT',
      discountHandling: 'LINE_PERCENT',
      currencyDefault: record.dokument.waluta || 'PLN',
      summaryKeywords: ['Razem', 'Suma'],
    },
    sampleCount: 1,
    createdAt: record.meta.processedAtIso,
    updatedAt: record.meta.processedAtIso,
  };
}

function toFiniteNumber(val: string | number | null | undefined): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  if (typeof val === 'number') return Number.isFinite(val) ? val : undefined;
  const parsed = parsePolishNumber(val);
  return parsed !== null && Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * Rehydrates any saved IncomingDocumentRecord back into the exact full
 * ExtractedFinancialDocument + ContractorTemplate + MathVerificationReport
 * used by the split-view Kartka dokumentu + Fiszki workspace.
 */
export function rehydrateDocumentForWorkspace(
  record: IncomingDocumentRecord,
  existingTemplate: ContractorTemplate | null,
  constructionSites: ConstructionSite[] = []
): {
  document: ExtractedFinancialDocument;
  template: ContractorTemplate;
  mathReport: MathVerificationReport;
} {
  const template = existingTemplate ?? synthesizeFallbackTemplate(record);
  const headerToField = new Map<string, CanonicalColumnField>();
  for (const col of template.columns) {
    headerToField.set(col.sourceHeader.trim().toLowerCase(), col.canonicalField);
  }

  const rawHeaders: string[] = [];
  const headerSeen = new Set<string>();
  for (const col of template.columns) {
    if (col.columnSource !== 'VIRTUAL' && !headerSeen.has(col.sourceHeader)) {
      headerSeen.add(col.sourceHeader);
      rawHeaders.push(col.sourceHeader);
    }
  }
  for (const row of record.tabelaPozycji) {
    for (const key of Object.keys(row.zWydruku ?? {})) {
      if (!headerSeen.has(key)) {
        headerSeen.add(key);
        rawHeaders.push(key);
      }
    }
  }

  const lineItems: FinancialLineItem[] = record.tabelaPozycji.map((row, idx) => {
    const item: FinancialLineItem = {
      lineNo: row.lp || idx + 1,
      productName: '',
      quantity: 0,
      unit: 'szt.',
      vatRateLabel: '23%',
      vatRateDecimal: 0.23,
      ...(row.bbox ? { bbox: row.bbox } : {}),
      ...(row.klasyfikacja ? { categoryAssignment: row.klasyfikacja } : {}),
    };

    const customFields: Record<string, string | number> = {};
    const virtualValues: Partial<Record<CanonicalColumnField, number>> = {};

    const applyEntry = (
      header: string,
      value: string | number | null,
      isVirtual: boolean
    ) => {
      const mapped =
        headerToField.get(header.trim().toLowerCase()) ?? guessCanonicalFieldFromHeader(header);

      if (isVirtual) {
        const num = toFiniteNumber(value);
        if (num !== undefined) {
          virtualValues[mapped] = num;
        }
        return;
      }

      switch (mapped) {
        case 'lineNo': {
          const n = toFiniteNumber(value);
          if (n !== undefined) item.lineNo = Math.round(n);
          break;
        }
        case 'productName':
          item.productName = value !== null && value !== undefined ? String(value) : '';
          break;
        case 'codePkwiu':
          if (value !== null && value !== undefined && String(value).trim() !== '') {
            item.codePkwiu = String(value);
          }
          break;
        case 'quantity': {
          const n = toFiniteNumber(value);
          if (n !== undefined) item.quantity = n;
          break;
        }
        case 'unit':
          if (value !== null && value !== undefined && String(value).trim() !== '') {
            item.unit = String(value);
          }
          break;
        case 'vatRate': {
          const label = value !== null && value !== undefined ? String(value) : '';
          item.vatRateLabel = label || '23%';
          item.vatRateDecimal = parseVatRate(label || '23%').decimal;
          break;
        }
        case 'unitNetPrice': {
          const n = toFiniteNumber(value);
          if (n !== undefined) item.unitNetPrice = n;
          break;
        }
        case 'unitGrossPrice': {
          const n = toFiniteNumber(value);
          if (n !== undefined) item.unitGrossPrice = n;
          break;
        }
        case 'discountPercent': {
          const n = toFiniteNumber(value);
          if (n !== undefined) item.discountPercent = n;
          break;
        }
        case 'netValue': {
          const n = toFiniteNumber(value);
          if (n !== undefined) item.netValue = n;
          break;
        }
        case 'vatValue': {
          const n = toFiniteNumber(value);
          if (n !== undefined) item.vatValue = n;
          break;
        }
        case 'grossValue': {
          const n = toFiniteNumber(value);
          if (n !== undefined) item.grossValue = n;
          break;
        }
        case 'custom':
        default:
          if (value !== null && value !== undefined) {
            customFields[header] = value;
          }
          break;
      }
    };

    for (const [k, v] of Object.entries(row.zWydruku ?? {})) {
      applyEntry(k, v, false);
    }
    for (const [k, v] of Object.entries(row.wirtualneWyliczone ?? {})) {
      applyEntry(k, v, true);
    }

    if (Object.keys(customFields).length > 0) {
      item.customFields = customFields;
    }
    if (Object.keys(virtualValues).length > 0) {
      item.virtualValues = virtualValues;
    }

    return item;
  });

  // Restore site match if present in polaDodatkowe
  const extra = record.polaDodatkowe ?? {};
  const matchedSiteName =
    typeof extra.przypisanaBudowa === 'string' ? extra.przypisanaBudowa : undefined;
  const matchedSiteId = typeof extra.budowaId === 'string' ? extra.budowaId : undefined;
  const rawSiteText =
    typeof extra.budowaZDokumentu === 'string'
      ? extra.budowaZDokumentu
      : typeof extra.wykrytaLokalizacja === 'string'
        ? extra.wykrytaLokalizacja
        : matchedSiteName;

  const resolvedSite =
    (matchedSiteId ? constructionSites.find((s) => s.id === matchedSiteId) : undefined) ??
    (matchedSiteName
      ? constructionSites.find(
          (s) => s.name.toLowerCase() === matchedSiteName.toLowerCase()
        )
      : undefined);

  const siteMatch =
    matchedSiteName || rawSiteText
      ? {
          status: (matchedSiteName ? 'CONFIRMED' : 'NEEDS_CONFIRMATION') as
            | 'CONFIRMED'
            | 'NEEDS_CONFIRMATION',
          rawText: rawSiteText || matchedSiteName || '',
          ruleKey: 'przypisanaBudowa',
          sourceLabel: 'Przypisanie w rejestrze',
          matchedSiteId: resolvedSite?.id ?? matchedSiteId,
          matchedSiteName: resolvedSite?.name ?? matchedSiteName,
          matchedVia: (matchedSiteName ? 'EXACT_NAME' : 'UNMATCHED') as
            | 'EXACT_NAME'
            | 'UNMATCHED',
        }
      : undefined;

  const customMetadata: Record<string, string | number | boolean | null> = {};
  for (const [k, v] of Object.entries(extra)) {
    if (
      k === 'przypisanaBudowa' ||
      k === 'budowaId' ||
      k === 'budowaDopasowanie' ||
      k === 'budowaZDokumentu'
    ) {
      continue;
    }
    customMetadata[k] = v;
  }

  const mathMode = template.mathMode ?? 'NETTO_DRIVEN';
  const vatAggregationMode = template.vatAggregationMode ?? 'PER_BUCKET';

  const document: ExtractedFinancialDocument = {
    documentType: record.dokument.typ,
    documentNumber: record.dokument.numer,
    issueDate: record.dokument.dataWystawienia,
    ...(record.dokument.dataDostawy ? { deliveryDate: record.dokument.dataDostawy } : {}),
    currency: record.dokument.waluta || 'PLN',
    seller: {
      name: record.dostawca.nazwa,
      nip: record.dostawca.nip,
      address: record.dostawca.adres || '',
    },
    buyer: {
      name: record.nabywca.nazwa,
      nip: record.nabywca.nip,
      address: record.nabywca.adres || '',
    },
    mathMode,
    vatAggregationMode,
    rawHeaders,
    lineItems,
    summary: {
      ...(record.podsumowanie.razemNetto !== null ? { totalNet: record.podsumowanie.razemNetto } : {}),
      ...(record.podsumowanie.razemVat !== null ? { totalVat: record.podsumowanie.razemVat } : {}),
      ...(record.podsumowanie.razemBrutto !== null ? { totalGross: record.podsumowanie.razemBrutto } : {}),
      vatBuckets: (record.podsumowanie.koszykiVat ?? []).map((b) => ({
        vatRateLabel: b.stawka,
        vatRateDecimal: parseVatRate(b.stawka).decimal,
        netTotal: b.netto,
        vatTotal: b.vat,
        grossTotal: b.brutto,
      })),
    },
    ...(template.extractionRules?.layoutBlueprint?.tableRegionHint
      ? { tableBbox: template.extractionRules.layoutBlueprint.tableRegionHint }
      : {}),
    ...(template.extractionRules?.layoutBlueprint?.summaryRegionHint
      ? { summaryBbox: template.extractionRules.layoutBlueprint.summaryRegionHint }
      : {}),
    ...(template.extractionRules?.classificationProfile
      ? { classification: template.extractionRules.classificationProfile }
      : {}),
    ...(Object.keys(customMetadata).length > 0 ? { customMetadata } : {}),
    ...(siteMatch ? { siteMatch } : {}),
  };

  const mathReport = verifyDocumentMath(document, template);
  return { document, template, mathReport };
}

/**
 * Sends a document to Accounting for review/correction (e.g. triggered by Boss or Site Manager).
 */
export function requestAccountingCorrection(
  record: IncomingDocumentRecord,
  actor: OperatorProfile,
  reason: string
): IncomingDocumentRecord {
  const now = new Date().toISOString();
  const cleanReason = reason.trim() || 'Prośba o weryfikację i korektę kwot w Księgowości.';
  const prevHistory = record.obiegKorekty?.history ?? [];
  const entry: DocumentCorrectionHistoryEntry = {
    atIso: now,
    actorName: actor.name,
    actorRole: actor.role,
    action: 'WYSLANO_DO_KOREKTY',
    note: cleanReason,
    previousGross: record.podsumowanie.razemBrutto,
  };

  const workflow: DocumentCorrectionWorkflow = {
    ...(record.obiegKorekty ?? {}),
    status: 'DO_WERYFIKACJI_KSIEGOWEJ',
    requestedByName: actor.name,
    requestedByRole: actor.role,
    requestedAtIso: now,
    requestReason: cleanReason,
    history: [...prevHistory, entry],
  };

  return {
    ...record,
    obiegKorekty: workflow,
  };
}

function readCanonicalForSync(
  item: FinancialLineItem,
  field: CanonicalColumnField,
  sourceHeader: string
): string | number | null {
  switch (field) {
    case 'lineNo':
      return item.lineNo ?? null;
    case 'productName':
      return item.productName ?? null;
    case 'codePkwiu':
      return item.codePkwiu ?? item.customFields?.[sourceHeader] ?? null;
    case 'quantity':
      return item.quantity ?? null;
    case 'unit':
      return item.unit ?? null;
    case 'vatRate':
      return item.vatRateLabel || null;
    case 'unitNetPrice':
      return item.unitNetPrice ?? null;
    case 'unitGrossPrice':
      return item.unitGrossPrice ?? null;
    case 'discountPercent':
      return item.discountPercent ?? null;
    case 'netValue':
      return item.netValue ?? null;
    case 'vatValue':
      return item.vatValue ?? null;
    case 'grossValue':
      return item.grossValue ?? null;
    case 'custom':
    default:
      return item.customFields?.[sourceHeader] ?? null;
  }
}

/**
 * Applies edited document amounts/items back onto a saved IncomingDocumentRecord
 * and marks the correction workflow as approved by Accounting.
 */
export function applyCorrectionToIncomingRecord(input: {
  record: IncomingDocumentRecord;
  updatedDocument: ExtractedFinancialDocument;
  mathReport: MathVerificationReport;
  template: ContractorTemplate;
  actor: OperatorProfile;
  note?: string;
  assignedSite?: ConstructionSite | null;
}): IncomingDocumentRecord {
  const { record, updatedDocument, mathReport, template, actor, note, assignedSite } = input;
  const now = new Date().toISOString();

  const printedCols = template.columns.filter((c) => c.columnSource !== 'VIRTUAL');
  const virtualCols = template.columns.filter((c) => c.columnSource === 'VIRTUAL');

  const rawRows: IncomingDocumentLineRow[] = updatedDocument.lineItems.map((item, idx) => {
    const zWydruku: Record<string, string | number | null> = {};
    const wirtualneWyliczone: Record<string, string | number | null> = {};

    for (const col of printedCols) {
      if (col.canonicalField === 'lineNo') continue;
      zWydruku[col.sourceHeader] = readCanonicalForSync(
        item,
        col.canonicalField,
        col.sourceHeader
      );
    }
    for (const [extraKey, extraVal] of Object.entries(item.customFields ?? {})) {
      if (!(extraKey in zWydruku)) {
        zWydruku[extraKey] = extraVal;
      }
    }
    for (const vCol of virtualCols) {
      const mat = item.virtualValues?.[vCol.canonicalField];
      wirtualneWyliczone[vCol.sourceHeader] =
        mat !== undefined
          ? mat
          : readCanonicalForSync(item, vCol.canonicalField, vCol.sourceHeader);
    }

    const klasyfikacja =
      item.categoryAssignment ??
      tryDeterministicConstructionCategory(item.productName) ??
      undefined;

    return {
      lp: item.lineNo || idx + 1,
      zWydruku,
      wirtualneWyliczone,
      ...(item.bbox ? { bbox: item.bbox } : {}),
      ...(klasyfikacja ? { klasyfikacja } : {}),
    };
  });

  const { rowsWithAlerts, auditSummary } = evaluateSitePurchaseRules(
    rawRows,
    assignedSite ?? null
  );

  const newNet = updatedDocument.summary.totalNet ?? mathReport.computedTotalNet ?? null;
  const newVat = updatedDocument.summary.totalVat ?? mathReport.computedTotalVat ?? null;
  const newGross = updatedDocument.summary.totalGross ?? mathReport.computedTotalGross ?? null;
  const passedCount = mathReport.checks.filter((c) => c.passed && c.severity !== 'ERROR').length;

  const prevHistory = record.obiegKorekty?.history ?? [];
  const entry: DocumentCorrectionHistoryEntry = {
    atIso: now,
    actorName: actor.name,
    actorRole: actor.role,
    action: 'ZATWIERDZONO_KOREKTE',
    note: note?.trim() || 'Zweryfikowano i zatwierdzono dane dokumentu.',
    previousGross: record.podsumowanie.razemBrutto,
    newGross,
  };

  return {
    ...record,
    dostawca: {
      nazwa: updatedDocument.seller.name,
      nip: normalizeNip(updatedDocument.seller.nip) || updatedDocument.seller.nip || record.dostawca.nip,
      ...(updatedDocument.seller.address ? { adres: updatedDocument.seller.address } : {}),
    },
    nabywca: {
      nazwa: updatedDocument.buyer.name,
      nip: normalizeNip(updatedDocument.buyer.nip) || updatedDocument.buyer.nip || record.nabywca.nip,
      ...(updatedDocument.buyer.address ? { adres: updatedDocument.buyer.address } : {}),
    },
    dokument: {
      ...record.dokument,
      typ: updatedDocument.documentType,
      numer: updatedDocument.documentNumber,
      dataWystawienia: updatedDocument.issueDate,
      waluta: updatedDocument.currency || 'PLN',
    },
    tabelaPozycji: rowsWithAlerts,
    podsumowanie: {
      razemNetto: newNet,
      razemVat: newVat,
      razemBrutto: newGross,
      koszykiVat: (updatedDocument.summary.vatBuckets ?? []).map((b) => ({
        stawka: b.vatRateLabel,
        netto: b.netTotal,
        vat: b.vatTotal,
        brutto: b.grossTotal,
      })),
    },
    audytMatematyczny: {
      status: mathReport.documentStatus,
      zdaneTesty: passedCount,
      wszystkieTesty: mathReport.checks.length,
      uzyteSkille: mathReport.activeAuditSkills ?? record.audytMatematyczny.uzyteSkille,
      podsumowanie: mathReport.summaryMessage,
    },
    kontrolaZasadBudowy: auditSummary,
    obiegKorekty: {
      ...(record.obiegKorekty ?? {}),
      status: 'ZATWIERDZONY_PO_KOREKCIE',
      approvedByName: actor.name,
      approvedByRole: actor.role,
      approvedAtIso: now,
      correctionNote: note?.trim() || 'Zatwierdzono korektę księgową.',
      history: [...prevHistory, entry],
    },
  };
}

// ============================================================================
// 3-Zone Physical Signature Verification & Multi-Version Evolution
// ============================================================================

export type SignatureZoneDecision = 'AUTO_MATCHED' | 'NEEDS_APPROVAL' | 'LOW_MATCH';

export function classifySignatureScore(
  score: number,
  policy: SignaturePolicyConfig = DEFAULT_SIGNATURE_POLICY
): {
  zone: SignatureZoneDecision;
  label: string;
  suggestedStatus: PhysicalSignatureVerification['status'];
} {
  const autoMin = Math.max(0.5, Math.min(0.99, policy.autoApproveThreshold));
  const reviewMin = Math.max(0.3, Math.min(autoMin - 0.02, policy.reviewMinThreshold));

  if (score >= autoMin) {
    return {
      zone: 'AUTO_MATCHED',
      label: `Auto-dopasowanie (≥ ${autoMin.toFixed(2)})`,
      suggestedStatus: 'DOPASOWANO_DO_PRACOWNIKA',
    };
  }
  if (score >= reviewMin) {
    return {
      zone: 'NEEDS_APPROVAL',
      label: `Do zatwierdzenia Tak/Nie (${reviewMin.toFixed(2)}–${autoMin.toFixed(2)})`,
      suggestedStatus: 'OCZEKUJE_NA_ZATWIERDZENIE',
    };
  }
  return {
    zone: 'LOW_MATCH',
    label: `Niska zgodność (< ${reviewMin.toFixed(2)})`,
    suggestedStatus: 'NIEZNANY_PODPIS',
  };
}

/**
 * Computes the next sequential signature version (v1 Oryginał, v2, v3...) for an employee
 * WITHOUT overwriting existing versions.
 */
export function buildNextEmployeeSignatureVersion(input: {
  employee: EmployeeProfile;
  width: number;
  height: number;
  svgPath: string;
  points: [number, number][];
  documentNumber: string;
  label?: string;
  approvedByName?: string;
  matchedFromScore?: number;
}): EmployeeSignatureReference {
  const existing = input.employee.signatureReferences ?? [];
  const maxVersion = existing.reduce((max, ref, idx) => {
    const v = typeof ref.versionNumber === 'number' ? ref.versionNumber : idx + 1;
    return Math.max(max, v);
  }, 0);
  const nextVersion = maxVersion + 1;
  const isOriginal = nextVersion === 1;
  const now = new Date().toISOString();

  return {
    id: `sig_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    label:
      input.label?.trim() ||
      (isOriginal
        ? `v1 Oryginał (${input.documentNumber})`
        : `v${nextVersion} Zatwierdzony (${input.documentNumber})`),
    width: input.width,
    height: input.height,
    svgPath: input.svgPath,
    points: input.points,
    sourceDocumentNumber: input.documentNumber,
    versionNumber: nextVersion,
    isOriginal,
    ...(input.approvedByName ? { approvedByName: input.approvedByName, approvedAtIso: now } : {}),
    ...(typeof input.matchedFromScore === 'number'
      ? { matchedFromScore: Number(input.matchedFromScore.toFixed(4)) }
      : {}),
    createdAtIso: now,
  };
}

/**
 * Writes/updates a physical signature verification inside BOTH `weryfikacjaPodpisuFizycznego`
 * and `fizycznePodpisy[]` on the document JSON so every query/bookmark finds it at 0 PLN AI.
 */
export function upsertPhysicalSignatureOnRecord(
  record: IncomingDocumentRecord,
  verification: PhysicalSignatureVerification
): IncomingDocumentRecord {
  const prevList = Array.isArray(record.fizycznePodpisy)
    ? [...record.fizycznePodpisy]
    : record.weryfikacjaPodpisuFizycznego
      ? [record.weryfikacjaPodpisuFizycznego]
      : [];

  const idx = prevList.findIndex(
    (s) =>
      s.wycinekEtykieta === verification.wycinekEtykieta &&
      (s.zweryfikowanoIso === verification.zweryfikowanoIso ||
        (s.pracownikId && s.pracownikId === verification.pracownikId))
  );

  const nextList =
    idx >= 0
      ? prevList.map((item, i) => (i === idx ? verification : item))
      : [verification, ...prevList];

  return {
    ...record,
    weryfikacjaPodpisuFizycznego: verification,
    fizycznePodpisy: nextList,
  };
}

/**
 * Resolves 12-column react-grid-layout positions for all widgets on an operator's QDŁATY OS desktop,
 * filling in clean non-overlapping defaults when `gridRect` is not yet stored.
 */
export function ensureWidgetGridRects(
  widgets: OsDesktopWidgetConfig[]
): (OsDesktopWidgetConfig & { gridRect: OsWidgetGridRect })[] {
  let cursorX = 0;
  let cursorY = 0;
  let rowMaxH = 0;

  return widgets.map((w) => {
    if (w.gridRect) {
      return { ...w, gridRect: w.gridRect };
    }
    const isIcon = w.tileMode === 'ICON' || (isSystemAppKind(w.kind) && w.tileMode !== 'EXPANDED');
    const widthCols = isIcon ? 3 : w.colSpan === 2 ? 12 : 6;
    const heightRows = isIcon
      ? 3
      : w.kind === 'INCOMING_FEED' || w.kind === 'ITEM_CATALOG'
        ? 8
        : w.kind === 'CUSTOM_FUNCTION'
          ? 7
          : 6;

    if (cursorX + widthCols > 12) {
      cursorX = 0;
      cursorY += rowMaxH || heightRows;
      rowMaxH = 0;
    }

    const rect: OsWidgetGridRect = {
      x: cursorX,
      y: cursorY,
      w: widthCols,
      h: heightRows,
    };

    cursorX += widthCols;
    rowMaxH = Math.max(rowMaxH, heightRows);
    if (cursorX >= 12) {
      cursorX = 0;
      cursorY += rowMaxH;
      rowMaxH = 0;
    }

    return {
      ...w,
      gridRect: rect,
    };
  });
}

