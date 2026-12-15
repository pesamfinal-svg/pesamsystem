import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';

export const dynamic = 'force-dynamic';

const DEFAULT_CAMERA_CONFIG = {
    documentMaxEdgePx: 2400,
    documentJpegQuality: 85,
    receiptMaxEdgePx: 1800,
    receiptJpegQuality: 84,
    blurThreshold: 95.0,
    darkThreshold: 55.0,
    overexposedThreshold: 218.0,
    autoFlattenDocument: true,
    autoCropBackground: true,
    enhanceContrast: true,
    autoShutterWhenFocused: false,
};

const DEFAULT_PLAC_CONFIG = {
    version: 1,
    minAppVersion: '1.0',
    announcement: null as string | null,
    maintenanceMode: false,
    maintenanceMessage: null as string | null,
    enabledModules: {} as Record<string, boolean>,
    moduleLabels: {} as Record<string, string>,
    vendors: [] as string[],
    paragonCategories: [] as Array<{ code: string; label: string }>,
    cameraConfig: DEFAULT_CAMERA_CONFIG,
};

export async function GET() {
    try {
        const snap = await adminDb.doc('config/plac_android').get();
        const remote = snap.exists ? (snap.data() ?? {}) : {};

        const remoteCamera =
            remote.cameraConfig && typeof remote.cameraConfig === 'object'
                ? remote.cameraConfig
                : {};

        const payload = {
            version: typeof remote.version === 'number' ? remote.version : DEFAULT_PLAC_CONFIG.version,
            minAppVersion:
                typeof remote.minAppVersion === 'string'
                    ? remote.minAppVersion
                    : DEFAULT_PLAC_CONFIG.minAppVersion,
            announcement: typeof remote.announcement === 'string' ? remote.announcement : null,
            maintenanceMode: Boolean(remote.maintenanceMode ?? false),
            maintenanceMessage:
                typeof remote.maintenanceMessage === 'string' ? remote.maintenanceMessage : null,
            enabledModules:
                remote.enabledModules && typeof remote.enabledModules === 'object'
                    ? remote.enabledModules
                    : {},
            moduleLabels:
                remote.moduleLabels && typeof remote.moduleLabels === 'object'
                    ? remote.moduleLabels
                    : {},
            vendors: Array.isArray(remote.vendors) ? remote.vendors : [],
            paragonCategories: Array.isArray(remote.paragonCategories)
                ? remote.paragonCategories
                : [],
            cameraConfig: {
                ...DEFAULT_CAMERA_CONFIG,
                ...remoteCamera,
            },
            source: snap.exists ? 'firestore' : 'server',
            syncedAtMs: Date.now(),
        };

        return NextResponse.json(payload, {
            status: 200,
            headers: {
                'Cache-Control': 'no-store',
            },
        });
    } catch (error) {
        console.error('[GET /api/plac/config] Error loading config:', error);
        return NextResponse.json(
            {
                ...DEFAULT_PLAC_CONFIG,
                source: 'server-fallback',
                syncedAtMs: Date.now(),
            },
            {
                status: 200,
                headers: {
                    'Cache-Control': 'no-store',
                },
            }
        );
    }
}
