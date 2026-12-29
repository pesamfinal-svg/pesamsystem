import type {
  DirectorSheetUserPreferences,
  EmployeeProfile,
  OperatorPermissions,
  OperatorProfile,
  OsDesktopPage,
  OsDesktopWidgetConfig,
  OsFunctionalRole,
  OsVisibleTabs,
  PesamOsUserSummary,
  SignaturePolicyConfig,
  StoredOsDesktop,
  WorkspaceFunction,
} from './types';

export interface PesamSiteOption {
  id: string;
  name: string;
}

export interface OsUsersAndSitesResponse {
  users: PesamOsUserSummary[];
  availableSites: PesamSiteOption[];
}

export interface OcrSettingsConfig {
  defaultEngine: 'standard' | 'docling';
  updatedAtIso?: string;
  updatedByName?: string;
}

export interface MyDesktopResponse {
  desktop: StoredOsDesktop | null;
  signaturePolicy: SignaturePolicyConfig | null;
  ocrSettings: OcrSettingsConfig | null;
  isAdmin: boolean;
  operator: OperatorProfile;
}

function authHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

export async function fetchMyOsDesktop(
  token: string
): Promise<MyDesktopResponse | null> {
  const res = await fetch('/api/fintable/os/desktop', {
    method: 'GET',
    headers: authHeaders(token),
    cache: 'no-store',
  });
  if (!res.ok) return null;
  const json = (await res.json()) as {
    success?: boolean;
    desktop?: StoredOsDesktop | null;
    signaturePolicy?: SignaturePolicyConfig | null;
    ocrSettings?: OcrSettingsConfig | null;
    isAdmin?: boolean;
    operator?: OperatorProfile;
  };
  if (!json.success || !json.operator) return null;
  return {
    desktop: json.desktop ?? null,
    signaturePolicy: json.signaturePolicy ?? null,
    ocrSettings: json.ocrSettings ?? null,
    isAdmin: Boolean(json.isAdmin),
    operator: json.operator,
  };
}

export async function saveDefaultOcrEngine(
  token: string,
  defaultOcrEngine: 'standard' | 'docling'
): Promise<OcrSettingsConfig | null> {
  const res = await fetch('/api/fintable/os/desktop', {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify({ defaultOcrEngine }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Błąd zapisu ustawień odczytu (${res.status})`);
  }
  const json = (await res.json()) as { ocrSettings?: OcrSettingsConfig | null };
  return json.ocrSettings ?? null;
}

export async function saveMyPersonalWidgets(
  token: string,
  personalWidgets: OsDesktopWidgetConfig[] | null,
  personalPages?: OsDesktopPage[] | null
): Promise<StoredOsDesktop | null> {
  const res = await fetch('/api/fintable/os/desktop', {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify(
      personalWidgets === null && personalPages == null
        ? { resetPersonal: true }
        : {
            ...(personalWidgets !== null ? { personalWidgets } : {}),
            ...(personalPages !== undefined ? { personalPages } : {}),
          }
    ),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Błąd zapisu układu (${res.status})`);
  }
  const json = (await res.json()) as { desktop?: StoredOsDesktop | null };
  return json.desktop ?? null;
}

export async function saveDirectorSheetPrefs(
  token: string,
  directorSheetPrefs: DirectorSheetUserPreferences
): Promise<StoredOsDesktop | null> {
  const res = await fetch('/api/fintable/os/desktop', {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify({ directorSheetPrefs }),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { desktop?: StoredOsDesktop | null };
  return json.desktop ?? null;
}

export async function fetchOsUsersAndSites(
  token: string
): Promise<OsUsersAndSitesResponse> {
  const res = await fetch('/api/fintable/os/users', {
    method: 'GET',
    headers: authHeaders(token),
    cache: 'no-store',
  });
  if (!res.ok) return { users: [], availableSites: [] };
  const json = (await res.json()) as {
    success?: boolean;
    users?: PesamOsUserSummary[];
    availableSites?: PesamSiteOption[];
  };
  return {
    users: Array.isArray(json.users) ? json.users : [],
    availableSites: Array.isArray(json.availableSites) ? json.availableSites : [],
  };
}

export async function fetchOsUsersList(
  token: string
): Promise<PesamOsUserSummary[]> {
  const data = await fetchOsUsersAndSites(token);
  return data.users;
}

export async function updateUserManagedSites(
  token: string,
  uid: string,
  managedSiteIds: string[]
): Promise<{ uid: string; managedSiteIds: string[]; managedSiteNames: string[] }> {
  const res = await fetch('/api/fintable/os/users', {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify({ uid, managedSiteIds }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    error?: string;
    uid?: string;
    managedSiteIds?: string[];
    managedSiteNames?: string[];
  };
  if (!res.ok || !json.success) {
    throw new Error(json.error || `Błąd zapisu budów (${res.status})`);
  }
  return {
    uid: json.uid ?? uid,
    managedSiteIds: Array.isArray(json.managedSiteIds) ? json.managedSiteIds : managedSiteIds,
    managedSiteNames: Array.isArray(json.managedSiteNames) ? json.managedSiteNames : [],
  };
}

export async function fetchOsEmployees(
  token: string
): Promise<EmployeeProfile[]> {
  const res = await fetch('/api/fintable/os/employees', {
    method: 'GET',
    headers: authHeaders(token),
    cache: 'no-store',
  });
  if (!res.ok) return [];
  const json = (await res.json()) as {
    success?: boolean;
    employees?: EmployeeProfile[];
  };
  return Array.isArray(json.employees) ? json.employees : [];
}

export async function upsertOsEmployee(
  token: string,
  employee: EmployeeProfile
): Promise<EmployeeProfile | null> {
  const res = await fetch('/api/fintable/os/employees', {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify({ employee }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Błąd zapisu pracownika (${res.status})`);
  }
  const json = (await res.json()) as { employee?: EmployeeProfile };
  return json.employee ?? null;
}

export async function deleteOsEmployee(
  token: string,
  employeeId: string
): Promise<void> {
  const res = await fetch(
    `/api/fintable/os/employees?id=${encodeURIComponent(employeeId)}`,
    {
      method: 'DELETE',
      headers: authHeaders(token),
    }
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Błąd usuwania pracownika (${res.status})`);
  }
}

export async function fetchDesktopForUser(
  token: string,
  uid: string
): Promise<StoredOsDesktop | null> {
  const res = await fetch(
    `/api/fintable/os/desktop/${encodeURIComponent(uid)}`,
    {
      method: 'GET',
      headers: authHeaders(token),
      cache: 'no-store',
    }
  );
  if (!res.ok) return null;
  const json = (await res.json()) as {
    success?: boolean;
    desktop?: StoredOsDesktop | null;
  };
  return json.desktop ?? null;
}

export async function saveStarterDesktopForUser(
  token: string,
  uid: string,
  payload: {
    widgets?: OsDesktopWidgetConfig[];
    pages?: OsDesktopPage[];
    osRoles?: OsFunctionalRole[];
    permissions?: OperatorPermissions;
    visibleTabs?: OsVisibleTabs;
    locked?: boolean;
    resetPersonalWidgets?: boolean;
    signaturePolicy?: SignaturePolicyConfig;
  }
): Promise<StoredOsDesktop | null> {
  const res = await fetch(
    `/api/fintable/os/desktop/${encodeURIComponent(uid)}`,
    {
      method: 'PUT',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Błąd zapisu pulpitu startowego (${res.status})`);
  }
  const json = (await res.json()) as { desktop?: StoredOsDesktop | null };
  return json.desktop ?? null;
}

export async function fetchSharedOsFunctions(
  token: string
): Promise<WorkspaceFunction[]> {
  const res = await fetch('/api/fintable/os/functions', {
    method: 'GET',
    headers: authHeaders(token),
    cache: 'no-store',
  });
  if (!res.ok) return [];
  const json = (await res.json()) as {
    success?: boolean;
    functions?: WorkspaceFunction[];
  };
  return Array.isArray(json.functions) ? json.functions : [];
}

export async function upsertSharedOsFunction(
  token: string,
  fn: WorkspaceFunction,
  pinForUids?: string[]
): Promise<WorkspaceFunction | null> {
  const res = await fetch('/api/fintable/os/functions', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ fn, ...(pinForUids?.length ? { pinForUids } : {}) }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Błąd zapisu funkcji (${res.status})`);
  }
  const json = (await res.json()) as { fn?: WorkspaceFunction };
  return json.fn ?? null;
}

export async function deleteSharedOsFunction(
  token: string,
  fnId: string
): Promise<void> {
  const res = await fetch(`/api/fintable/os/functions?id=${encodeURIComponent(fnId)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Błąd usuwania funkcji (${res.status})`);
  }
}
