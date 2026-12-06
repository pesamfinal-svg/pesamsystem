"use strict";
// src/lib/co2/co2-calculator.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.CO2_COST_PARAMS = exports.REUSE_CO2_SAVINGS_KG_PER_TONNE = exports.DISPOSAL_CO2_FACTORS_KG_PER_TONNE = exports.CO2_GLOBAL_PARAMS = void 0;
exports.isItemResidualOrWaste = isItemResidualOrWaste;
exports.estimateItemWeightKg = estimateItemWeightKg;
exports.determineWasteDisposalMethod = determineWasteDisposalMethod;
exports.analyzeItemReuseAndWasteSplit = analyzeItemReuseAndWasteSplit;
exports.calculateTransportCo2 = calculateTransportCo2;
exports.calculateDisposalCo2 = calculateDisposalCo2;
exports.calculateCo2Cost = calculateCo2Cost;
exports.calculateProtocolCo2Summary = calculateProtocolCo2Summary;
/**
 * Globalne parametry emisyjne i kosztowe CO2 dla systemu PESAM.
 * Oparte na 'baza_wskaznikow_co2.md' oraz oficjalnych źródłach (KOBiZE 2026, DEFRA 2025).
 */
exports.CO2_GLOBAL_PARAMS = {
    defaultConstructionDistanceKm: 100, // Domyślny promień zwrotu z budowy (km w jedną stronę)
    roundTripMultiplier: 2, // Mnożnik trasy (tam i z powrotem = 2x dystans)
    defaultFleetVehicleFuelConsumptionLPer100km: 11.5, // Iveco do 3.5t diesel (l/100km)
    dieselCo2PerLiterKg: 2.661, // KOBiZE 2026, Tabela 16 (WO=43.0 MJ/kg, WE=74.1 kg CO2/GJ, gęstość=0.835 kg/l)
};
/**
 * Wskaźniki emisyjności zagospodarowania odpadów budowlanych (kg CO2e / tonę).
 * Źródło: UK DEFRA/BEIS 2025 z 'baza_wskaznikow_co2.md'.
 */
exports.DISPOSAL_CO2_FACTORS_KG_PER_TONNE = {
    util_budowlane_zamknieta_petla: {
        name: "Odpady budowlane / Gips – recykling (closed-loop)",
        factor: 1.008,
        method: "recykling_closed_loop",
        status: "DEFRA 2025"
    },
    util_budowlane_otwarta_petla: {
        name: "Odpady budowlane / Gips – recykling (open-loop)",
        factor: 1.00835,
        method: "recykling_open_loop",
        status: "DEFRA 2025"
    },
    util_beton_otwarta_petla: {
        name: "Odpady betonowe – recykling (open-loop)",
        factor: 1.00835,
        method: "recykling_open_loop",
        status: "DEFRA 2025"
    },
    util_kruszywa_otwarta_petla: {
        name: "Kruszywa – recykling (open-loop)",
        factor: 1.00835,
        method: "recykling_open_loop",
        status: "DEFRA 2025"
    },
    util_kruszywa_skladowisko: {
        name: "Kruszywa – składowisko",
        factor: 1.26338,
        method: "skladowisko",
        status: "DEFRA 2025"
    },
    util_beton_skladowisko: {
        name: "Odpady betonowe – składowisko",
        factor: 1.26338,
        method: "skladowisko",
        status: "DEFRA 2025"
    },
    util_budowlane_spalanie: {
        name: "Odpady budowlane / Tworzywa – spalanie z odzyskiem",
        factor: 4.68568,
        method: "spalanie_z_odzyskiem",
        status: "DEFRA 2025"
    },
    util_drewno_skladowisko: {
        name: "Odpady drzewne – składowisko",
        factor: 925.34348,
        method: "skladowisko",
        status: "DEFRA 2025"
    },
    reuse_magazyn: {
        name: "Magazyn – ponowne użycie (odpadowość zerowa / cyrkularność)",
        factor: 0,
        method: "reuse_circular",
        status: "PESAM Reuse"
    }
};
/**
 * Szacowana uniknięta emisja przy ponownym wykorzystaniu materiału (kg CO2e / tonę).
 * Odpowiada uniknięciu produkcji surowca pierwotnego cement/gips/profil (A1-A3).
 */
exports.REUSE_CO2_SAVINGS_KG_PER_TONNE = 150;
/**
 * Widełki cenowe CO2 w UE (ETS): 55 EUR - 150 EUR za tonę.
 */
exports.CO2_COST_PARAMS = {
    defaultMinEurPerTon: 55, // 0.055 EUR / kg CO2
    defaultMaxEurPerTon: 150, // 0.150 EUR / kg CO2
    defaultEurToPlnRate: 4.30,
};
/**
 * Sprawdza jednoznacznie czy dana pozycja to resztka materiału budowlanego lub odpad zwożony z budowy,
 * czy też regularny sprzęt magazynowy/inwentarzowy (ogrodzenia, rusztowania, szalunki, agregaty).
 */
function isItemResidualOrWaste(item) {
    if (item.isResidual === true || item.isWaste === true) {
        return true;
    }
    var invUpper = (item.inventoryNumber || "").toUpperCase().trim();
    if (invUpper === "RESZTKI" || invUpper === "ODPAD") {
        return true;
    }
    if (item.category === "Pozostałości budowlane" || item.subcategory === "Materiały otwarte / Resztki") {
        return true;
    }
    if (item.finalStatus === "odpad_utylizacja") {
        return true;
    }
    var textToSearch = [item.notes, item.condition, item.name]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
    if (textToSearch.includes("[pozostałości]") ||
        textToSearch.includes("[resztki]") ||
        textToSearch.includes("odpad do utylizacji") ||
        textToSearch.includes("otwarty worek") ||
        textToSearch.includes("resztk")) {
        return true;
    }
    return false;
}
/**
 * Szacuje wagę pozycji zwrotu w kilogramach na podstawie nazwy, jednostki i stanu.
 */
function estimateItemWeightKg(item) {
    var estimatedWeightKg = 0;
    var qty = typeof item.receivedQty === "number" && item.receivedQty > 0
        ? item.receivedQty
        : (typeof item.quantity === "number" && item.quantity > 0 ? item.quantity : 1);
    var nameLower = (item.name || "").toLowerCase();
    var unitLower = (item.unit || "").toLowerCase();
    // 1. Sprawdzenie jawnej wagi w nazwie lub jednostce (np. "25kg", "25 kg", "50kg")
    var weightRegex = /(\d+(\.\d+)?)\s*(kg|g|t|tona|tony|ton)/;
    var match = nameLower.match(weightRegex);
    if (!match) {
        match = unitLower.match(weightRegex);
    }
    if (match) {
        var value = parseFloat(match[1]);
        var unit = match[3];
        if (unit === 'kg') {
            estimatedWeightKg = value * qty;
        }
        else if (unit === 'g') {
            estimatedWeightKg = (value / 1000) * qty;
        }
        else if (unit.startsWith('t')) {
            estimatedWeightKg = value * 1000 * qty;
        }
    }
    // 2. Jeśli brak jawnej wagi w nazwie, sprawdzamy jednostki i typy materiałów
    if (estimatedWeightKg === 0) {
        if (unitLower === 'kg') {
            estimatedWeightKg = qty;
        }
        else if (unitLower === 't' || unitLower === 'tona' || unitLower === 'tony') {
            estimatedWeightKg = qty * 1000;
        }
        else if (nameLower.includes('worek') || nameLower.includes('worki') || unitLower.includes('work')) {
            estimatedWeightKg = 25 * qty; // domyślny worek chemii / kleju / cementu = 25 kg
        }
        else if (nameLower.includes('wiadro') || nameLower.includes('wiadra') || unitLower.includes('wiad')) {
            estimatedWeightKg = 20 * qty; // wiadro tynku/farby/gruntu = 20 kg
        }
        else if (nameLower.includes('płyta') || nameLower.includes('plyta') || nameLower.includes('g-k') || nameLower.includes('gk') || nameLower.includes('regips')) {
            estimatedWeightKg = 28 * qty; // płyta GK standard 12.5mm 1200x2600 = ~28 kg
        }
        else if (nameLower.includes('podstawa betonowa') || nameLower.includes('stopa betonowa')) {
            estimatedWeightKg = 32 * qty; // stopa ogrodzenia betonowa = ok. 32 kg
        }
        else if (nameLower.includes('paleta')) {
            estimatedWeightKg = 500 * qty;
        }
        else if (nameLower.includes('gruz') || nameLower.includes('beton')) {
            estimatedWeightKg = 25 * qty;
        }
        else {
            estimatedWeightKg = 10 * qty; // domyślny fallback
        }
    }
    return Math.max(0.1, Number(estimatedWeightKg.toFixed(2)));
}
/**
 * Dobiera odpowiednią metodę utylizacji DEFRA 2025 dla odpadu w zależności od materiału.
 */
function determineWasteDisposalMethod(item) {
    if (item.disposalMethodKey && exports.DISPOSAL_CO2_FACTORS_KG_PER_TONNE[item.disposalMethodKey]) {
        return {
            key: item.disposalMethodKey,
            name: exports.DISPOSAL_CO2_FACTORS_KG_PER_TONNE[item.disposalMethodKey].name
        };
    }
    var text = [item.name, item.notes, item.category].filter(Boolean).join(" ").toLowerCase();
    if (text.includes("drewn") || text.includes("deski") || text.includes("palet")) {
        return { key: "util_drewno_skladowisko", name: exports.DISPOSAL_CO2_FACTORS_KG_PER_TONNE["util_drewno_skladowisko"].name };
    }
    if (text.includes("beton") || text.includes("gruz") || text.includes("korek betonowy")) {
        return { key: "util_beton_skladowisko", name: exports.DISPOSAL_CO2_FACTORS_KG_PER_TONNE["util_beton_skladowisko"].name };
    }
    if (text.includes("piasek") || text.includes("kruszyw") || text.includes("kamie")) {
        return { key: "util_kruszywa_skladowisko", name: exports.DISPOSAL_CO2_FACTORS_KG_PER_TONNE["util_kruszywa_skladowisko"].name };
    }
    if (text.includes("styropian") || text.includes("plastik") || text.includes("folia") || text.includes("piana")) {
        return { key: "util_budowlane_spalanie", name: exports.DISPOSAL_CO2_FACTORS_KG_PER_TONNE["util_budowlane_spalanie"].name };
    }
    if (text.includes("g-k") || text.includes("gk") || text.includes("regips") || text.includes("gips") || text.includes("gładź") || text.includes("gladź")) {
        return { key: "util_budowlane_otwarta_petla", name: "Recykling odpadów gipsowych / G-K (open-loop)" };
    }
    return { key: "util_budowlane_otwarta_petla", name: "Recykling odpadów budowlanych (open-loop)" };
}
/**
 * Analizuje pozycję resztek pod kątem podziału na część zdatną do ponownego użycia (Reuse)
 * oraz część odpadową/ścinki (Waste) podlegającą fizycznej utylizacji.
 */
function analyzeItemReuseAndWasteSplit(item, totalWeightKg) {
    var method = determineWasteDisposalMethod(item);
    var qty = typeof item.receivedQty === "number" && item.receivedQty > 0
        ? item.receivedQty
        : (typeof item.quantity === "number" && item.quantity > 0 ? item.quantity : 1);
    var notesLower = (item.notes || "").toLowerCase();
    var conditionLower = (item.condition || "").toLowerCase();
    // 1. Pozycja jednoznacznie oznaczona jako odpad do utylizacji (np. gruz, śmieci, isWaste: true)
    if (item.isWaste === true ||
        item.inventoryNumber === "ODPAD" ||
        item.finalStatus === "odpad_utylizacja" ||
        notesLower.includes("odpad do utylizacji") ||
        notesLower.includes("gruz")) {
        return {
            reuseWeightKg: 0,
            wasteWeightKg: totalWeightKg,
            disposalMethodKey: method.key,
            disposalMethodName: method.name,
            notesAnalysis: "100% odpad do utylizacji"
        };
    }
    // 2. Notatka precyzyjna o całych i ułamkach (np. "3 całe, 1 sztuka 50%", "1 pełny, 1 otwarty")
    if (notesLower.includes("całe") || notesLower.includes("pełny")) {
        var fullMatch = notesLower.match(/(\d+(\.\d+)?)\s*(całe|całych|cała|pełny|pełne|pełnych)/);
        if (fullMatch) {
            var fullQty = parseFloat(fullMatch[1]);
            if (qty > fullQty) {
                var wasteQty = qty - fullQty;
                var wasteKg = Number(((wasteQty / qty) * totalWeightKg).toFixed(2));
                var reuseKg = Number((totalWeightKg - wasteKg).toFixed(2));
                return {
                    reuseWeightKg: reuseKg,
                    wasteWeightKg: wasteKg,
                    disposalMethodKey: method.key,
                    disposalMethodName: method.name,
                    notesAnalysis: "".concat(fullQty, " pe\u0142ne (Reuse: ").concat(reuseKg, " kg) + ").concat(wasteQty, " \u015Bcinki/odpad (Utylizacja: ").concat(wasteKg, " kg)")
                };
            }
        }
    }
    // 3. Ilość ułamkowa (np. 3.5 regipsa, 1.5 worka)
    // Część całkowita to pełne elementy (Reuse), a część ułamkowa to ścinki/resztka (Utylizacja)
    if (qty > 1 && qty % 1 > 0) {
        var floorQty = Math.floor(qty);
        var fraction = qty - floorQty; // np. 0.5
        var wasteKg = Number(((fraction / qty) * totalWeightKg).toFixed(2));
        var reuseKg = Number((totalWeightKg - wasteKg).toFixed(2));
        return {
            reuseWeightKg: reuseKg,
            wasteWeightKg: wasteKg,
            disposalMethodKey: method.key,
            disposalMethodName: method.name,
            notesAnalysis: "".concat(floorQty, " ca\u0142e (Reuse: ").concat(reuseKg, " kg) + ").concat(fraction, " \u015Bcinki/odpad (").concat(wasteKg, " kg)")
        };
    }
    // 4. Mała ilość (<= 1) z dopiskiem "otwarty", "ok. 50%", "resztka"
    if (qty <= 1 && (notesLower.includes("otwart") || conditionLower.includes("otwart") || notesLower.includes("50%") || conditionLower.includes("50%"))) {
        // 50% zdatne do użycia, 50% odpad / wyschnięta resztka do utylizacji
        var wasteKg = Number((totalWeightKg * 0.5).toFixed(2));
        var reuseKg = Number((totalWeightKg - wasteKg).toFixed(2));
        return {
            reuseWeightKg: reuseKg,
            wasteWeightKg: wasteKg,
            disposalMethodKey: method.key,
            disposalMethodName: method.name,
            notesAnalysis: "Otwarte opakowanie: 50% odzysk (".concat(reuseKg, " kg) + 50% odpad (").concat(wasteKg, " kg)")
        };
    }
    // 5. Materiał pełny / nieotwarty (liczba całkowita bez informacji o otwarciu lub uszkodzeniu)
    // W 100% zdatny do ponownego użycia na magazynie (0 kg odpadu)
    return {
        reuseWeightKg: totalWeightKg,
        wasteWeightKg: 0,
        disposalMethodKey: method.key,
        disposalMethodName: method.name,
        notesAnalysis: "100% ponowne użycie na magazynie (produkt pełny / nieotwarty)"
    };
}
/**
 * Wylicza całkowitą emisję CO2 kursu transportowego pojazdu (tam i z powrotem)
 */
function calculateTransportCo2(distanceKm, fuelLPer100km, fuelCo2PerL, roundTripMultiplier) {
    if (fuelLPer100km === void 0) { fuelLPer100km = exports.CO2_GLOBAL_PARAMS.defaultFleetVehicleFuelConsumptionLPer100km; }
    if (fuelCo2PerL === void 0) { fuelCo2PerL = exports.CO2_GLOBAL_PARAMS.dieselCo2PerLiterKg; }
    if (roundTripMultiplier === void 0) { roundTripMultiplier = exports.CO2_GLOBAL_PARAMS.roundTripMultiplier; }
    if (distanceKm <= 0 || fuelLPer100km <= 0 || fuelCo2PerL <= 0)
        return 0;
    var totalDistance = distanceKm * roundTripMultiplier;
    var liters = (totalDistance / 100) * fuelLPer100km;
    return Number((liters * fuelCo2PerL).toFixed(3));
}
/**
 * Wylicza emisję CO2 z utylizacji odpadu (DEFRA 2025)
 */
function calculateDisposalCo2(weightKg, disposalKey) {
    if (weightKg <= 0)
        return 0;
    var factorObj = exports.DISPOSAL_CO2_FACTORS_KG_PER_TONNE[disposalKey];
    var factor = factorObj ? factorObj.factor : 1.00835; // fallback: recykling open-loop
    var tonnes = weightKg / 1000;
    return Number((tonnes * factor).toFixed(4));
}
/**
 * Oblicza koszt emisji CO2 w widełkach zadanych przez użytkownika (55 - 150 EUR/t)
 */
function calculateCo2Cost(co2Kg, minEurPerTon, maxEurPerTon, eurToPln) {
    if (minEurPerTon === void 0) { minEurPerTon = exports.CO2_COST_PARAMS.defaultMinEurPerTon; }
    if (maxEurPerTon === void 0) { maxEurPerTon = exports.CO2_COST_PARAMS.defaultMaxEurPerTon; }
    if (eurToPln === void 0) { eurToPln = exports.CO2_COST_PARAMS.defaultEurToPlnRate; }
    var tonnes = Math.max(0, co2Kg) / 1000;
    var minEur = tonnes * minEurPerTon;
    var maxEur = tonnes * maxEurPerTon;
    var avgEur = (minEur + maxEur) / 2;
    var minPln = minEur * eurToPln;
    var maxPln = maxEur * eurToPln;
    var avgPln = avgEur * eurToPln;
    return {
        minEur: Number(minEur.toFixed(2)),
        maxEur: Number(maxEur.toFixed(2)),
        avgEur: Number(avgEur.toFixed(2)),
        minPln: Number(minPln.toFixed(2)),
        maxPln: Number(maxPln.toFixed(2)),
        avgPln: Number(avgPln.toFixed(2))
    };
}
/**
 * Podsumowuje protokół pod kątem emisji CO2 i kosztów.
 * Rozbija pozycje resztek na:
 * - Część Reuse (ponowne wykorzystanie na magazynie, np. 3 całe płyty)
 * - Część Waste / Utylizacja (ścinki i odpady, np. 0.5 płyty) z naliczeniem fizycznej emisji utylizacji!
 */
function calculateProtocolCo2Summary(protocol, overrideDistanceKm, params) {
    var _a, _b, _c, _d, _e, _f;
    var minEur = (_a = params === null || params === void 0 ? void 0 : params.minEurPerTon) !== null && _a !== void 0 ? _a : exports.CO2_COST_PARAMS.defaultMinEurPerTon;
    var maxEur = (_b = params === null || params === void 0 ? void 0 : params.maxEurPerTon) !== null && _b !== void 0 ? _b : exports.CO2_COST_PARAMS.defaultMaxEurPerTon;
    var eurToPln = (_c = params === null || params === void 0 ? void 0 : params.eurToPln) !== null && _c !== void 0 ? _c : exports.CO2_COST_PARAMS.defaultEurToPlnRate;
    var fuelLPer100km = (_d = params === null || params === void 0 ? void 0 : params.fuelLPer100km) !== null && _d !== void 0 ? _d : exports.CO2_GLOBAL_PARAMS.defaultFleetVehicleFuelConsumptionLPer100km;
    var allocationMethod = (_e = params === null || params === void 0 ? void 0 : params.allocationMethod) !== null && _e !== void 0 ? _e : 'mass';
    var distanceKm = (_f = overrideDistanceKm !== null && overrideDistanceKm !== void 0 ? overrideDistanceKm : protocol.constructionDistanceKm) !== null && _f !== void 0 ? _f : exports.CO2_GLOBAL_PARAMS.defaultConstructionDistanceKm;
    var allItems = Array.isArray(protocol.items) ? protocol.items : [];
    // 1. Oblicz masę CAŁEGO ładunku pojazdu (wraz ze sprzętem budowlanym)
    var totalCargoWeightKg = 0;
    for (var _i = 0, allItems_1 = allItems; _i < allItems_1.length; _i++) {
        var item = allItems_1[_i];
        totalCargoWeightKg += estimateItemWeightKg(item);
    }
    // 2. Wyodrębnij TYLKO pozycje resztek materiałowych i odpadów
    var residualItems = allItems.filter(isItemResidualOrWaste);
    var hasResiduals = residualItems.length > 0;
    var totalResidualWeightKg = 0;
    var totalReuseWeightKg = 0;
    var totalWasteWeightKg = 0;
    var totalDisposalCo2 = 0;
    var totalCo2Saved = 0;
    var itemDetails = [];
    for (var idx = 0; idx < residualItems.length; idx++) {
        var item = residualItems[idx];
        var weightKg = estimateItemWeightKg(item);
        totalResidualWeightKg += weightKg;
        // Rozbicie na część ponownego użycia (Reuse) i część odpadową (Utylizacja)
        var split = analyzeItemReuseAndWasteSplit(item, weightKg);
        totalReuseWeightKg += split.reuseWeightKg;
        totalWasteWeightKg += split.wasteWeightKg;
        // Realnie naliczana emisja utylizacji dla ścinek/odpadów (DEFRA 2025)
        var disposalCo2 = calculateDisposalCo2(split.wasteWeightKg, split.disposalMethodKey);
        var savedCo2 = Number(((split.reuseWeightKg / 1000) * exports.REUSE_CO2_SAVINGS_KG_PER_TONNE).toFixed(3));
        totalDisposalCo2 += disposalCo2;
        totalCo2Saved += savedCo2;
        itemDetails.push({
            itemId: item.id || "item-".concat(idx),
            itemName: item.name || "Pozycja",
            quantity: typeof item.receivedQty === "number" ? item.receivedQty : (item.quantity || 1),
            unit: item.unit || "szt.",
            estimatedWeightKg: weightKg,
            reuseWeightKg: split.reuseWeightKg,
            wasteWeightKg: split.wasteWeightKg,
            disposalMethodKey: split.disposalMethodKey,
            disposalMethodName: split.disposalMethodName,
            disposalCo2Kg: disposalCo2,
            isReuse: split.reuseWeightKg > 0,
            co2SavedKg: savedCo2,
            notesAnalysis: split.notesAnalysis
        });
    }
    // 3. Emisja transportu i alokacja masowa zgodnie z baza_wskaznikow_co2.md
    var fullCourseTransportCo2Kg = calculateTransportCo2(distanceKm, fuelLPer100km);
    var allocationRatio = 0;
    if (hasResiduals) {
        if (allocationMethod === 'dedicated_100') {
            allocationRatio = 1.0;
        }
        else {
            allocationRatio = totalCargoWeightKg > 0
                ? Math.min(1.0, totalResidualWeightKg / Math.max(totalResidualWeightKg, totalCargoWeightKg))
                : 1.0;
        }
    }
    var transportCo2Kg = Number((fullCourseTransportCo2Kg * allocationRatio).toFixed(3));
    var totalCo2EmissionKg = Number((transportCo2Kg + totalDisposalCo2).toFixed(3));
    var netCo2EmissionKg = Number((Math.max(0, totalCo2EmissionKg - totalCo2Saved)).toFixed(3));
    var costs = calculateCo2Cost(totalCo2EmissionKg, minEur, maxEur, eurToPln);
    return {
        protocolId: protocol.id,
        protocolNumber: protocol.documentNumber || protocol.id,
        siteName: protocol.sourceSiteName || "Magazyn / Budowa",
        date: protocol.documentDate || (protocol.createdAt ? protocol.createdAt.split("T")[0] : ""),
        distanceKm: distanceKm,
        totalEstimatedWeightKg: Number(totalResidualWeightKg.toFixed(2)),
        totalReuseWeightKg: Number(totalReuseWeightKg.toFixed(2)),
        totalWasteWeightKg: Number(totalWasteWeightKg.toFixed(2)),
        totalCargoWeightKg: Number(totalCargoWeightKg.toFixed(2)),
        allocationRatio: Number(allocationRatio.toFixed(4)),
        transportCo2Kg: transportCo2Kg,
        fullCourseTransportCo2Kg: fullCourseTransportCo2Kg,
        disposalCo2Kg: Number(totalDisposalCo2.toFixed(3)),
        totalCo2EmissionKg: totalCo2EmissionKg,
        totalCo2SavedKg: Number(totalCo2Saved.toFixed(3)),
        netCo2EmissionKg: netCo2EmissionKg,
        costs: costs,
        itemDetails: itemDetails,
        hasResiduals: hasResiduals,
        residualItemsCount: residualItems.length,
        totalItemsCount: allItems.length
    };
}
