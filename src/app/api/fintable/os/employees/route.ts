import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { resolveServerOsActor } from '@/lib/fintable/server/osAuthServer';
import type { EmployeeProfile, StoredOsDesktop } from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };
const COLLECTION_NAME = 'qdlaty_os_employees';

async function canActorWriteEmployees(actorUid: string, isAdmin: boolean): Promise<boolean> {
  if (isAdmin) return true;
  try {
    const deskSnap = await adminDb.collection('qdlaty_os_desktops').doc(actorUid).get();
    if (!deskSnap.exists) return false;
    const desk = deskSnap.data() as StoredOsDesktop;
    return Boolean(desk.permissions?.canManagePermissions || desk.permissions?.canApproveSignatures);
  } catch {
    return false;
  }
}

export async function GET(req: Request) {
  const actor = await resolveServerOsActor(req);
  if (!actor.ok) return actor.response;

  try {
    const snap = await adminDb.collection(COLLECTION_NAME).get();
    const employees: EmployeeProfile[] = snap.docs.map((d) => {
      const data = d.data() as Partial<EmployeeProfile>;
      return {
        id: typeof data.id === 'string' && data.id ? data.id : d.id,
        ...(typeof data.pesamUid === 'string' && data.pesamUid ? { pesamUid: data.pesamUid } : {}),
        name: typeof data.name === 'string' ? data.name : 'Pracownik',
        role: data.role ?? 'PRACOWNIK',
        ...(typeof data.phone === 'string' ? { phone: data.phone } : {}),
        ...(typeof data.email === 'string' ? { email: data.email } : {}),
        ...(typeof data.deviceLabel === 'string' ? { deviceLabel: data.deviceLabel } : {}),
        ...(typeof data.deviceId === 'string' ? { deviceId: data.deviceId } : {}),
        signatureReferences: Array.isArray(data.signatureReferences)
          ? data.signatureReferences
          : [],
        createdAtIso:
          typeof data.createdAtIso === 'string' ? data.createdAtIso : new Date().toISOString(),
      };
    });

    employees.sort((a, b) => a.name.localeCompare(b.name, 'pl'));

    return NextResponse.json(
      { success: true, employees },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[os/employees GET] error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się pobrać kartoteki pracowników i podpisów.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PUT(req: Request) {
  const actor = await resolveServerOsActor(req);
  if (!actor.ok) return actor.response;

  const allowed = await canActorWriteEmployees(actor.uid, actor.isAdmin);
  if (!allowed) {
    return NextResponse.json(
      { success: false, error: 'Brak uprawnień do zapisu kartoteki podpisów.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const body = (await req.json()) as { employee?: EmployeeProfile };
    const emp = body.employee;
    if (!emp || typeof emp !== 'object' || !emp.name) {
      return NextResponse.json(
        { success: false, error: 'Nieprawidłowe dane pracownika.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const docId = (emp.pesamUid || emp.id || '').trim();
    if (!docId) {
      return NextResponse.json(
        { success: false, error: 'Brak identyfikatora pracownika.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const now = new Date().toISOString();
    const cleanEmployee: EmployeeProfile = {
      id: emp.id || docId,
      ...(emp.pesamUid ? { pesamUid: emp.pesamUid } : {}),
      name: String(emp.name).trim(),
      role: emp.role ?? 'PRACOWNIK',
      ...(emp.phone ? { phone: String(emp.phone).trim() } : {}),
      ...(emp.email ? { email: String(emp.email).trim() } : {}),
      ...(emp.deviceLabel ? { deviceLabel: String(emp.deviceLabel).trim() } : {}),
      ...(emp.deviceId ? { deviceId: String(emp.deviceId).trim() } : {}),
      signatureReferences: Array.isArray(emp.signatureReferences)
        ? emp.signatureReferences
        : [],
      createdAtIso: emp.createdAtIso || now,
    };

    await adminDb
      .collection(COLLECTION_NAME)
      .doc(docId)
      .set(
        {
          ...cleanEmployee,
          updatedAtIso: now,
          updatedByUid: actor.uid,
        },
        { merge: false }
      );

    return NextResponse.json(
      { success: true, employee: cleanEmployee },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[os/employees PUT] error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się zapisać danych pracownika i podpisów.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(req: Request) {
  const actor = await resolveServerOsActor(req);
  if (!actor.ok) return actor.response;

  if (!actor.isAdmin) {
    return NextResponse.json(
      { success: false, error: 'Tylko administrator może usuwać wpisy z kartoteki podpisów.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const { searchParams } = new URL(req.url);
    const id = (searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Brak parametru id.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    await adminDb.collection(COLLECTION_NAME).doc(id).delete();
    return NextResponse.json({ success: true, id }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error('[os/employees DELETE] error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się usunąć wpisu pracownika.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
