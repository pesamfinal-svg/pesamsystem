"use strict";
var _a, _b, _c;
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminStorage = exports.adminAuth = exports.adminDb = void 0;
// src/lib/firebase/admin.ts
var app_1 = require("firebase-admin/app");
var firestore_1 = require("firebase-admin/firestore");
var auth_1 = require("firebase-admin/auth");
var storage_1 = require("firebase-admin/storage"); // <--- 1. NOWY IMPORT DLA STORAGE
// Dodano .trim() do zmiennych, aby uciąć ukryte spacje i entery z Windowsa!
var serviceAccount = {
    projectId: (_a = process.env.FIREBASE_ADMIN_PROJECT_ID) === null || _a === void 0 ? void 0 : _a.trim(),
    clientEmail: (_b = process.env.FIREBASE_ADMIN_CLIENT_EMAIL) === null || _b === void 0 ? void 0 : _b.trim(),
    privateKey: (_c = process.env.FIREBASE_ADMIN_PRIVATE_KEY) === null || _c === void 0 ? void 0 : _c.replace(/\\n/g, "\n").trim(),
};
var adminApp = (0, app_1.getApps)().length === 0
    ? (0, app_1.initializeApp)({ credential: (0, app_1.cert)(serviceAccount) })
    : (0, app_1.getApps)()[0];
exports.adminDb = (0, firestore_1.getFirestore)(adminApp);
try {
    exports.adminDb.settings({ ignoreUndefinedProperties: true });
}
catch (_d) {
    // settings() może rzucić błąd w Next.js HMR jeśli adminDb było już użyte
}
exports.adminAuth = (0, auth_1.getAuth)(adminApp);
exports.adminStorage = (0, storage_1.getStorage)(adminApp); // <--- 2. NOWY EKSPORT DLA STORAGE
