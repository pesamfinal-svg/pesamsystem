// src/lib/biuro/biuro-logger.ts
//
// Serwerowy logger diagnostyczny dla Biuro AI (kolekcja Firestore: `biuro_logs`).
// Zapisuje każdy krok potoku A2A (Router, Worker, Gatekeeper, Module2, Błędy)
// przez Firebase Admin SDK (adminDb), aby nie blokować i nie zawieszać żądań.

import { adminDb } from '@/lib/firebase/admin';

export type BiuroLogLevel = 'INFO' | 'SUCCESS' | 'WARN' | 'ERROR';

export interface BiuroLogEntry {
  id?: string;
  timestamp: string;
  run_id: string;
  file_name: string;
  step: string;
  level: BiuroLogLevel;
  message: string;
  duration_ms?: number;
  details?: string;
}

const COLLECTION_NAME = 'biuro_logs';

export class BiuroLogger {
  static async log(entry: Omit<BiuroLogEntry, 'id' | 'timestamp'>): Promise<void> {
    const record: Omit<BiuroLogEntry, 'id'> = {
      timestamp: new Date().toISOString(),
      ...entry,
    };

    if (entry.level === 'ERROR') {
      console.error(`[BiuroLog][${entry.run_id}][${entry.step}] ${entry.message}`, entry.details || '');
    } else {
      console.log(`[BiuroLog][${entry.run_id}][${entry.step}] ${entry.message}`);
    }

    try {
      await adminDb.collection(COLLECTION_NAME).add(record);
    } catch (err) {
      console.warn('[BiuroLogger] Nie udało się zapisać logu w Firestore:', err);
    }
  }

  static async getRecent(limitCount = 100): Promise<BiuroLogEntry[]> {
    try {
      const snap = await adminDb
        .collection(COLLECTION_NAME)
        .orderBy('timestamp', 'desc')
        .limit(limitCount)
        .get();

      return snap.docs.map(doc => ({
        id: doc.id,
        ...(doc.data() as Omit<BiuroLogEntry, 'id'>),
      }));
    } catch (err) {
      console.warn('[BiuroLogger] Błąd odczytu logów z Firestore:', err);
      return [];
    }
  }

  static async clearAll(): Promise<number> {
    const snap = await adminDb.collection(COLLECTION_NAME).limit(300).get();
    if (snap.empty) return 0;

    const batch = adminDb.batch();
    snap.docs.forEach(doc => batch.delete(doc.ref));
    await batch.commit();
    return snap.size;
  }
}
