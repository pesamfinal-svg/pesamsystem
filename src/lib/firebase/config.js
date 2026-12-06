"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.storage = exports.db = exports.auth = void 0;
// src/lib/firebase/config.ts
var app_1 = require("firebase/app");
var auth_1 = require("firebase/auth");
var firestore_1 = require("firebase/firestore");
var storage_1 = require("firebase/storage");
var firebaseConfig = {
    apiKey: "AIzaSyCE470BBsa3CF-ik4XOjHs939kuLqNJpcc",
    authDomain: "pesam-system-81165.firebaseapp.com",
    projectId: "pesam-system-81165",
    storageBucket: "pesam-system-81165.firebasestorage.app",
    messagingSenderId: "311399925834",
    appId: "1:311399925834:web:08c1252a9089287533beb3",
    measurementId: "G-EK3TYCXR92"
};
var app = !(0, app_1.getApps)().length ? (0, app_1.initializeApp)(firebaseConfig) : (0, app_1.getApp)();
exports.auth = (0, auth_1.getAuth)(app);
exports.db = (0, firestore_1.getFirestore)(app);
exports.storage = (0, storage_1.getStorage)(app);
