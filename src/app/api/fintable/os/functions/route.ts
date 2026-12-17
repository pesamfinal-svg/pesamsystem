import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { resolveServerOsActor } from '@/lib/fintable/server/osAuthServer';
import { isFunctionVisibleToOperator } from '@/lib/fintable/workspaceFunctions';
import type {
  OsDesktopWidgetConfig,
  StoredOsDesktop,
  WorkspaceFunction,
} from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };
const FUNCTIONS_COLLECTION = 'qdlaty_os_functions';

function sanitizeFunctionPayload(
  raw: WorkspaceFunction,
  actorUid: string,
  actorName: string
): WorkspaceFunction {
  const now = new Date().toISOString();
  return {
    id: String(raw.id).trim(),
    name: String(raw.name || 'Funkcja QDŁATY OS').trim(),
    summary: String(raw.summary || raw.name || '').trim(),
    sourcePrompt: String(raw.sourcePrompt || raw.name || '').trim(),
    commandTriggers: Array.isArray(raw.commandTriggers)
      ? raw.commandTriggers.map((t) => String(t).trim()).filter(Boolean)
      : [],
    spec: raw.spec,
    scope: raw.scope === 'PERSONAL' ? 'PERSONAL' : 'SHARED',
    ownerOperatorId: raw.ownerOperatorId || actorUid,
    ownerOperatorName: raw.ownerOperatorName || actorName,
    ...(Array.isArray(raw.sharedWithUids) && raw.sharedWithUids.length > 0
      ? { sharedWithUids: Array.from(new Set(raw.sharedWithUids.map(String))) }
      : {}),
    ...(Array.isArray(raw.sharedWithRoles) && raw.sharedWithRoles.length > 0
      ? { sharedWithRoles: Array.from(new Set(raw.sharedWithRoles)) }
      : {}),
    pinnedByOperatorIds: Array.isArray(raw.pinnedByOperatorIds)
      ? Array.from(new Set(raw.pinnedByOperatorIds.map(String)))
      : [],
    ...(Array.isArray(raw.defaultForRoles) && raw.defaultForRoles.length > 0
      ? { defaultForRoles: raw.defaultForRoles }
      : {}),
    createdAtIso: raw.createdAtIso || now,
    updatedAtIso: now,
    ...(raw.createdByModel ? { createdByModel: raw.createdByModel } : {}),
  };
}

export async function GET(req: Request) {
  const actor = await resolveServerOsActor(req);
  if (!actor.ok) return actor.response;

  try {
    const snap = await adminDb.collection(FUNCTIONS_COLLECTION).limit(300).get();
    const all = snap.docs.map((d) => d.data() as WorkspaceFunction);
    const visible = all.filter((fn) =>
      actor.isAdmin || isFunctionVisibleToOperator(fn, actor.uid, actor.operator.role)
    );
    visible.sort((a, b) =>
      (b.updatedAtIso || b.createdAtIso || '').localeCompare(
        a.updatedAtIso || a.createdAtIso || ''
      )
    );
    return NextResponse.json(
      { success: true, functions: visible },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[os/functions GET] error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się pobrać zapisanych funkcji.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: Request) {
  const actor = await resolveServerOsActor(req);
  if (!actor.ok) return actor.response;

  try {
    const body = (await req.json()) as {
      fn?: WorkspaceFunction;
      pinForUids?: string[];
    };
    const fn = body.fn;
    if (!fn || !fn.id || !fn.spec || !fn.spec.kind) {
      return NextResponse.json(
        { success: false, error: 'Nieprawidłowa definicja funkcji.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const docRef = adminDb.collection(FUNCTIONS_COLLECTION).doc(fn.id);
    const existingSnap = await docRef.get();
    const existing = existingSnap.exists
      ? (existingSnap.data() as WorkspaceFunction)
      : null;

    if (existing && existing.ownerOperatorId && existing.ownerOperatorId !== actor.uid && !actor.isAdmin) {
      return NextResponse.json(
        { success: false, error: 'Tylko autor funkcji lub administrator może ją nadpisać.' },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const sanitized = sanitizeFunctionPayload(
      {
        ...fn,
        ownerOperatorId: existing?.ownerOperatorId || fn.ownerOperatorId || actor.uid,
        ownerOperatorName:
          existing?.ownerOperatorName || fn.ownerOperatorName || actor.operator.name,
      },
      actor.uid,
      actor.operator.name
    );

    await docRef.set(sanitized);

    // Admin can optionally pin the shared function as an ICON puzzle tile directly on target users' desktops
    const pinForUids =
      actor.isAdmin && Array.isArray(body.pinForUids)
        ? body.pinForUids.map((u) => String(u).trim()).filter(Boolean)
        : [];

    if (pinForUids.length > 0) {
      const now = new Date().toISOString();
      await Promise.all(
        pinForUids.map(async (targetUid) => {
          const deskRef = adminDb.collection('qdlaty_os_desktops').doc(targetUid);
          const deskSnap = await deskRef.get();
          const newTile: OsDesktopWidgetConfig = {
            id: `w_fn_${sanitized.id}_${Date.now().toString(36)}`,
            kind: 'CUSTOM_FUNCTION',
            title: sanitized.name,
            colSpan: 1,
            sortBy: 'date',
            sortDir: 'desc',
            customFunctionId: sanitized.id,
            tileMode: 'ICON',
          };
          if (!deskSnap.exists) {
            await deskRef.set({
              uid: targetUid,
              widgets: [newTile],
              permissions: {},
              visibleTabs: { settlements: false },
              locked: false,
              updatedByUid: actor.uid,
              updatedAtIso: now,
            });
            return;
          }
          const desk = deskSnap.data() as StoredOsDesktop;
          const already = (desk.widgets ?? []).some(
            (w) => w.kind === 'CUSTOM_FUNCTION' && w.customFunctionId === sanitized.id
          );
          if (!already) {
            const nextWidgets = [...(desk.widgets ?? []), newTile];
            await deskRef.update({
              widgets: nextWidgets,
              updatedByUid: actor.uid,
              updatedAtIso: now,
            });
          }
        })
      );
    }

    return NextResponse.json(
      { success: true, fn: sanitized },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[os/functions POST] error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się zapisać funkcji w chmurze.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(req: Request) {
  const actor = await resolveServerOsActor(req);
  if (!actor.ok) return actor.response;

  try {
    const url = new URL(req.url);
    const id = (url.searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Brak ID funkcji.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const docRef = adminDb.collection(FUNCTIONS_COLLECTION).doc(id);
    const snap = await docRef.get();
    if (!snap.exists) {
      return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
    }
    const existing = snap.data() as WorkspaceFunction;
    if (existing.ownerOperatorId && existing.ownerOperatorId !== actor.uid && !actor.isAdmin) {
      return NextResponse.json(
        { success: false, error: 'Tylko autor lub administrator może usunąć tę funkcję.' },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    await docRef.delete();
    return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error('[os/functions DELETE] error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się usunąć funkcji.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
