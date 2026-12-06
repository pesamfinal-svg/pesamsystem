"use client";
"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = ImportPage;
var react_1 = require("react");
var config_1 = require("@/lib/firebase/config");
var firestore_1 = require("firebase/firestore");
var AuthContext_1 = require("@/lib/auth/AuthContext");
var navigation_1 = require("next/navigation");
var permissions_1 = require("@/lib/auth/permissions");
function ImportPage() {
    var _this = this;
    var user = (0, AuthContext_1.useAuth)().user;
    var router = (0, navigation_1.useRouter)();
    var _a = (0, react_1.useState)(""), inputText = _a[0], setInputText = _a[1];
    var _b = (0, react_1.useState)(false), loading = _b[0], setLoading = _b[1];
    var _c = (0, react_1.useState)("UNIQUE"), importType = _c[0], setImportType = _c[1];
    var _d = (0, react_1.useState)({}), sitesMap = _d[0], setSitesMap = _d[1];
    (0, react_1.useEffect)(function () {
        if (user && !(0, permissions_1.hasPermission)("manageImport", user.rolePermissions, user.permissionOverrides)) {
            alert("Brak uprawnień do importu danych.");
            router.push("/dashboard");
        }
    }, [user, router]);
    // Pobieramy mapę budów (Nazwa -> ID), aby automatycznie przypisać lokalizację
    (0, react_1.useEffect)(function () {
        var fetchSites = function () { return __awaiter(_this, void 0, void 0, function () {
            var snap, mapping_1, error_1;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        _a.trys.push([0, 2, , 3]);
                        return [4 /*yield*/, (0, firestore_1.getDocs)((0, firestore_1.collection)(config_1.db, "sites"))];
                    case 1:
                        snap = _a.sent();
                        mapping_1 = {};
                        snap.docs.forEach(function (d) {
                            var siteName = d.data().name;
                            if (siteName) {
                                mapping_1[siteName.toUpperCase().trim()] = d.id;
                            }
                        });
                        setSitesMap(mapping_1);
                        return [3 /*break*/, 3];
                    case 2:
                        error_1 = _a.sent();
                        console.error("Błąd pobierania budów:", error_1);
                        return [3 /*break*/, 3];
                    case 3: return [2 /*return*/];
                }
            });
        }); };
        fetchSites();
    }, []);
    var handleImport = function () { return __awaiter(_this, void 0, void 0, function () {
        var batch_1, rows, firstRow, dataRows, error_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!inputText.trim())
                        return [2 /*return*/, alert("Wklej najpierw dane z arkusza!")];
                    setLoading(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, 4, 5]);
                    batch_1 = (0, firestore_1.writeBatch)(config_1.db);
                    rows = inputText.split("\n").filter(function (row) { return row.trim() !== ""; });
                    firstRow = rows[0].toLowerCase();
                    dataRows = (firstRow.includes("id") || firstRow.includes("nazwa")) ? rows.slice(1) : rows;
                    dataRows.forEach(function (row) {
                        var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q;
                        var cols = row.split("\t");
                        if (cols.length < 2)
                            return;
                        if (importType === "UNIQUE") {
                            // --- LOGIKA DLA NARZĘDZI (BEZ ZMIAN) ---
                            var name_1 = ((_a = cols[1]) === null || _a === void 0 ? void 0 : _a.trim()) || "Bez nazwy";
                            var inv = ((_b = cols[2]) === null || _b === void 0 ? void 0 : _b.trim()) || "";
                            var rawLoc = ((_c = cols[3]) === null || _c === void 0 ? void 0 : _c.trim()) || "MAGAZYN PESAM";
                            var status_1 = ((_d = cols[4]) === null || _d === void 0 ? void 0 : _d.trim().toLowerCase()) || "sprawne";
                            var category = ((_e = cols[5]) === null || _e === void 0 ? void 0 : _e.trim()) || "Inne";
                            var subcategory = ((_f = cols[7]) === null || _f === void 0 ? void 0 : _f.trim()) || "";
                            var imageUrl = ((_g = cols[9]) === null || _g === void 0 ? void 0 : _g.trim()) || ((_h = cols[8]) === null || _h === void 0 ? void 0 : _h.trim()) || ((_j = cols[6]) === null || _j === void 0 ? void 0 : _j.trim()) || "";
                            var purchasePrice = parseFloat((_k = cols[10]) === null || _k === void 0 ? void 0 : _k.replace(",", ".")) || 0;
                            var availableQty = 1;
                            var currentLocation = "MAGAZYN PESAM";
                            var allocations = {};
                            if (!rawLoc.toUpperCase().includes("MAGAZYN")) {
                                var siteId = sitesMap[rawLoc.toUpperCase().trim()];
                                if (siteId) {
                                    availableQty = 0;
                                    currentLocation = rawLoc;
                                    allocations[siteId] = 1;
                                }
                            }
                            var ref = (0, firestore_1.doc)((0, firestore_1.collection)(config_1.db, "inventory"));
                            batch_1.set(ref, {
                                name: name_1,
                                inventoryNumber: inv,
                                type: "UNIQUE",
                                category: category,
                                subcategory: subcategory,
                                imageUrl: imageUrl,
                                status: status_1,
                                currentLocation: currentLocation,
                                totalQuantity: 1,
                                availableQuantity: availableQty,
                                allocations: allocations,
                                purchasePrice: purchasePrice,
                                purchaseDate: "",
                                invoiceNumber: "",
                                additionalInfo: "",
                                createdAt: new Date().toISOString()
                            });
                        }
                        else {
                            // --- NOWA LOGIKA DLA RUSZTOWAŃ (BULK) ---
                            // Kolumny: 0:ID, 1:Nazwa, 2:Typ, 3:ID_Głównej, 4:StanPocz, 5:Zdjęcie
                            var id = (_l = cols[0]) === null || _l === void 0 ? void 0 : _l.trim();
                            var name_2 = (_m = cols[1]) === null || _m === void 0 ? void 0 : _m.trim();
                            var bulkType = (_o = cols[2]) === null || _o === void 0 ? void 0 : _o.trim(); // "Główna kategoria" lub "Podpozycja"
                            var mainCategoryId = ((_p = cols[3]) === null || _p === void 0 ? void 0 : _p.trim()) || "";
                            var qty = parseInt(cols[4]) || 0;
                            var imageUrl = ((_q = cols[5]) === null || _q === void 0 ? void 0 : _q.trim()) || "";
                            if (!id || !name_2)
                                return;
                            // Używamy ID z Excela (np. st01, ru01-01) jako ID dokumentu w Firestore
                            var ref = (0, firestore_1.doc)(config_1.db, "inventory", id);
                            batch_1.set(ref, {
                                name: name_2,
                                inventoryNumber: id,
                                type: "BULK",
                                // Rozróżniamy czy to folder (MAIN_CAT) czy przedmiot (SUB_ITEM)
                                subType: bulkType === "Główna kategoria" ? "MAIN_CAT" : "SUB_ITEM",
                                mainCategoryId: mainCategoryId,
                                category: "Rusztowania i inne",
                                subcategory: "",
                                imageUrl: imageUrl,
                                status: "sprawne",
                                currentLocation: "MAGAZYN PESAM",
                                totalQuantity: qty,
                                availableQuantity: qty,
                                allocations: {},
                                purchasePrice: 0,
                                additionalInfo: "",
                                createdAt: new Date().toISOString()
                            });
                        }
                    });
                    return [4 /*yield*/, batch_1.commit()];
                case 2:
                    _a.sent();
                    alert("Pomy\u015Blnie zaimportowano ".concat(dataRows.length, " pozycji!"));
                    setInputText("");
                    return [3 /*break*/, 5];
                case 3:
                    error_2 = _a.sent();
                    console.error("Błąd podczas importu:", error_2);
                    alert("Błąd: " + error_2.message);
                    return [3 /*break*/, 5];
                case 4:
                    setLoading(false);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    }); };
    return (<div className="p-6 md:p-10 max-w-5xl mx-auto animate-fade-in">
            <h1 className="text-3xl font-bold mb-2 text-slate-800">Pełna Migracja PESAM v3</h1>
            <p className="text-slate-500 mb-8 font-medium">Ujednolicony import Narzędzi i Rusztowań</p>

            <div className="bg-white p-8 rounded-3xl shadow-xl border border-slate-200">
                <div className="flex gap-4 mb-8">
                    <button onClick={function () { setImportType("UNIQUE"); setInputText(""); }} className={"flex-1 py-4 rounded-2xl font-black transition-all ".concat(importType === 'UNIQUE' ? 'bg-indigo-600 text-white shadow-lg scale-105' : 'bg-slate-100 text-slate-400 hover:bg-slate-200')}>
                        📦 NARZĘDZIA (UNIQUE)
                    </button>
                    <button onClick={function () { setImportType("BULK"); setInputText(""); }} className={"flex-1 py-4 rounded-2xl font-black transition-all ".concat(importType === 'BULK' ? 'bg-orange-600 text-white shadow-lg scale-105' : 'bg-slate-100 text-slate-400 hover:bg-slate-200')}>
                        🏗️ RUSZTOWANIA (BULK)
                    </button>
                </div>

                <div className="mb-6 p-4 bg-blue-50 border-l-4 border-blue-500 rounded-r-xl">
                    <p className="text-blue-800 text-sm leading-relaxed">
                        {importType === "UNIQUE" ? (<span><b>Narzędzia:</b> Kopiuj kolumny od <b>ID</b> do <b>Cena zakupu</b>. System przypisze lokalizacje na podstawie bazy budów.</span>) : (<span><b>Rusztowania:</b> Kopiuj kolumny od <b>ID</b> do <b>Zdjęcie</b>. System zachowa strukturę Główna Kategoria &rarr; Podpozycja.</span>)}
                    </p>
                </div>

                <textarea value={inputText} onChange={function (e) { return setInputText(e.target.value); }} placeholder={importType === "UNIQUE" ? "Wklej dane narzędzi (kolumny A-K)..." : "Wklej dane rusztowań (kolumny A-F)..."} className="w-full h-80 p-6 border-2 border-slate-100 rounded-3xl font-mono text-[10px] bg-slate-50 mb-8 focus:border-blue-500 focus:ring-0 outline-none transition-all"/>

                <button onClick={handleImport} disabled={loading} className={"w-full py-5 text-white font-black rounded-2xl text-xl shadow-2xl transition-all active:scale-95 ".concat(loading ? 'bg-slate-400 cursor-not-allowed' : (importType === 'UNIQUE' ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-orange-600 hover:bg-orange-700'))}>
                    {loading ? "TRWA PRZETWARZANIE..." : "ZAPISZ ".concat(dataRowsCount(inputText), " POZYCJI W BAZIE")}
                </button>
            </div>
        </div>);
}
function dataRowsCount(text) {
    if (!text.trim())
        return 0;
    var lines = text.split("\n").filter(function (l) { return l.trim() !== ""; });
    return (lines[0].toLowerCase().includes("id") || lines[0].toLowerCase().includes("nazwa")) ? lines.length - 1 : lines.length;
}
