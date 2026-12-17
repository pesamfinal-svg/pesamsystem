import type {
  OperatorPermissions,
  OperatorProfile,
  OsDesktopWidgetConfig,
  OsVisibleTabs,
  PesamOsUserSummary,
  SignaturePolicyConfig,
  StoredOsDesktop,
  WorkspaceFunction,
} from './types';

export interface MyDesktopResponse {
  desktop: StoredOsDesktop | null;
  signaturePolicy: SignaturePolicyConfig | null;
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
    isAdmin?: boolean;
    operator?: OperatorProfile;
  };
  if (!json.success || !json.operator) return null;
  return {
    desktop: json.desktop ?? null,
    signaturePolicy: json.signaturePolicy ?? null,
    isAdmin: Boolean(json.isAdmin),
    operator: json.operator,
  };
}

export async function saveMyPersonalWidgets(
  token: string,
  personalWidgets: OsDesktopWidgetConfig[] | null
): Promise<StoredOsDesktop | null> {
  const res = await fetch('/api/fintable/os/desktop', {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify(
      personalWidgets === null
        ? { resetPersonal: true }
        : { personalWidgets }
    ),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Błąd zapisu układu (${res.status})`);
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

export async function fetchOsUsersList(
  token: string
): Promise<PesamOsUserSummary[]> {
  const res = await fetch('/api/fintable/os/users', {
    method: 'GET',
    headers: authHeaders(token),
    cache: 'no-store',
  });
  if (!res.ok) return [];
  const json = (await res.json()) as {
    success?: boolean;
    users?: PesamOsUserSummary[];
  };
  return Array.isArray(json.users) ? json.users : [];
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
