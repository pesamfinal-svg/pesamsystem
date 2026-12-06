"use strict";
// src/lib/biuro/normalization/driver-note-matcher.ts
//
// Czysty moduł serwerowy dopasowywania nagrań kierowców (`driver_wz_notes`) do dokumentów WZ
// z twardym oknem czasowym ±2 dni (konfigurowalnym w `policy.voice_rules.driver_note_date_window_days`).
Object.defineProperty(exports, "__esModule", { value: true });
exports.isCalendarDateInWindow = isCalendarDateInWindow;
exports.isDriverNoteInDateWindow = isDriverNoteInDateWindow;
exports.buildDriverNoteTextForVerification = buildDriverNoteTextForVerification;
exports.findBestDriverNoteForWz = findBestDriverNoteForWz;
var matchingPolicy_types_1 = require("@/types/biuro/matchingPolicy.types");
var site_matcher_1 = require("@/lib/biuro/site-matcher");
var voice_anchor_matcher_1 = require("./voice-anchor.matcher");
function normalizeDocRef(val) {
    return (val || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}
function canonicalizeVendorName(val) {
    return (val || '')
        .toUpperCase()
        .replace(/[ĄĆĘŁŃÓŚŹŻ]/g, function (ch) {
        var m = {
            'Ą': 'A', 'Ć': 'C', 'Ę': 'E', 'Ł': 'L', 'Ń': 'N',
            'Ó': 'O', 'Ś': 'S', 'Ź': 'Z', 'Ż': 'Z',
        };
        return m[ch] || ch;
    })
        .replace(/\b(SP\.?\s*Z\s*O\.?\s*O\.?|S\.?\s*A\.?|SP\.?\s*K\.?|SPÓŁKA|SPOLKA|FIRMA|HURTOWNIA|SKLAD|SKŁAD|BUDOWLANY|P\.?\s*H\.?\s*U\.?|F\.?\s*H\.?\s*U\.?)\b/g, ' ')
        .replace(/[^A-Z0-9]+/g, ' ')
        .trim();
}
function parseCalendarDateUtc(dateStr) {
    if (!dateStr)
        return null;
    var trimmed = dateStr.trim();
    var match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match)
        return null;
    var year = parseInt(match[1], 10);
    var month = parseInt(match[2], 10);
    var day = parseInt(match[3], 10);
    var utc = Date.UTC(year, month - 1, day);
    return Number.isNaN(utc) ? null : utc;
}
/**
 * Porównuje wyłącznie datę kalendarzową YYYY-MM-DD (ignorując godzinę).
 * Zwraca true wyłącznie gdy |docDate - noteDate| <= maxDays (domyślnie 2 dni w tył i 2 dni do przodu).
 */
function isCalendarDateInWindow(noteDateIso, docDateIso, maxDays) {
    if (maxDays === void 0) { maxDays = 2; }
    var nUtc = parseCalendarDateUtc(noteDateIso);
    var dUtc = parseCalendarDateUtc(docDateIso);
    if (nUtc === null || dUtc === null)
        return false;
    var diffDays = Math.abs(dUtc - nUtc) / (1000 * 60 * 60 * 24);
    return diffDays <= maxDays;
}
/**
 * Sprawdza czy notatka kierowcy mieści się w oknie czasowym ±maxDays od daty dokumentu.
 * Używa `note.event_date || note.created_at_iso?.slice(0, 10)`.
 */
function isDriverNoteInDateWindow(note, docDateIso, maxDays) {
    var _a;
    if (maxDays === void 0) { maxDays = 2; }
    var noteDate = note.event_date || ((_a = note.created_at_iso) === null || _a === void 0 ? void 0 : _a.slice(0, 10));
    return isCalendarDateInWindow(noteDate, docDateIso, maxDays);
}
/**
 * Buduje ujednolicony tekst meldunku dla VoiceAnchorMatcher.verify, łącząc `raw_text`
 * z wyklikanymi w kreatorze polami (liczba pozycji, pozycje kotwiczące, budowa).
 */
function buildDriverNoteTextForVerification(note) {
    var parts = [];
    if (note.raw_text && note.raw_text.trim()) {
        parts.push(note.raw_text.trim());
    }
    if (typeof note.declared_line_count === 'number' &&
        note.declared_line_count > 0 &&
        !(/\d+\s*(?:pozycj|wiersz)/i.test(note.raw_text || ''))) {
        parts.push("".concat(note.declared_line_count, " pozycji"));
    }
    if (Array.isArray(note.items) && note.items.length > 0) {
        var itemsStr = note.items
            .filter(function (it) { return it && it.name; })
            .map(function (it) {
            return typeof it.quantity === 'number' && Number.isFinite(it.quantity)
                ? "".concat(it.quantity, " ").concat(it.unit || 'szt', " ").concat(it.name)
                : it.name;
        })
            .join(', ');
        if (itemsStr && !(note.raw_text || '').toLowerCase().includes(note.items[0].name.toLowerCase())) {
            parts.push("w tym ".concat(itemsStr));
        }
    }
    if (note.site_hint && !(note.raw_text || '').toLowerCase().includes(note.site_hint.toLowerCase())) {
        parts.push("na ".concat(note.site_hint));
    }
    return parts.join(', ');
}
function checkVendorCompatibility(note, wzVendorName, wzVendorNip) {
    var noteNip = (note.vendor_nip_hint || '').replace(/\D/g, '');
    var wzNip = (wzVendorNip || '').replace(/\D/g, '');
    if (noteNip && wzNip) {
        return noteNip === wzNip ? 'MATCH' : 'MISMATCH';
    }
    var noteVendor = canonicalizeVendorName(note.vendor_hint);
    var wzVendor = canonicalizeVendorName(wzVendorName);
    if (!noteVendor || !wzVendor)
        return 'NEUTRAL';
    if (wzVendor.includes(noteVendor) || noteVendor.includes(wzVendor)) {
        return 'MATCH';
    }
    var noteTokens = noteVendor.split(' ').filter(function (t) { return t.length >= 3; });
    var wzTokens = new Set(wzVendor.split(' ').filter(function (t) { return t.length >= 3; }));
    var common = noteTokens.filter(function (t) { return wzTokens.has(t) || wzVendor.includes(t); });
    if (common.length > 0)
        return 'MATCH';
    return 'MISMATCH';
}
/**
 * Automatycznie wyszukuje najlepiej pasujące nagranie kierowcy dla dokumentu WZ
 * z uwzględnieniem twardego okna czasowego `±2 dni` (lub `policy.voice_rules.driver_note_date_window_days`).
 */
function findBestDriverNoteForWz(params) {
    var _a, _b;
    var wzNumber = params.wzNumber, documentDate = params.documentDate, createdAt = params.createdAt, vendorName = params.vendorName, vendorNip = params.vendorNip, targetSiteId = params.targetSiteId, targetSiteName = params.targetSiteName, siteMatchStatus = params.siteMatchStatus, _c = params.siteCandidates, siteCandidates = _c === void 0 ? [] : _c, items = params.items, driverNotes = params.driverNotes, _d = params.policy, policy = _d === void 0 ? matchingPolicy_types_1.DEFAULT_BIURO_MATCHING_POLICY : _d, _e = params.activeSites, activeSites = _e === void 0 ? [] : _e, _f = params.siteAliases, siteAliases = _f === void 0 ? [] : _f;
    if (!driverNotes || driverNotes.length === 0)
        return null;
    var maxDays = (_b = (_a = policy.voice_rules) === null || _a === void 0 ? void 0 : _a.driver_note_date_window_days) !== null && _b !== void 0 ? _b : 2;
    var docDate = (documentDate || createdAt || '').slice(0, 10);
    var wzRefNorm = normalizeDocRef(wzNumber);
    var best = null;
    var _loop_1 = function (note) {
        var noteRefNorm = normalizeDocRef(note.wz_ref);
        var isTechnicalRef = !noteRefNorm ||
            noteRefNorm === 'WZPENDING' ||
            noteRefNorm === 'DIRECTKSEF';
        var matchedByExactWzRef = Boolean(!isTechnicalRef && wzRefNorm && (noteRefNorm === wzRefNorm || wzRefNorm.includes(noteRefNorm) || noteRefNorm.includes(wzRefNorm)));
        // Krok 1: Twarde okno ±2 dni (wyjątek: dokładny numer WZ na nagraniu)
        if (!matchedByExactWzRef) {
            if (!docDate || !isDriverNoteInDateWindow(note, docDate, maxDays)) {
                return "continue";
            }
        }
        // Krok 2: Tryb — pomijamy jednoznaczne DIRECT_KSEF (chyba że kierowca podał dokładny numer WZ)
        var isExplicitDirectKsef = note.purchase_mode === 'DIRECT_KSEF' || note.wz_ref === 'DIRECT_KSEF';
        if (isExplicitDirectKsef && !matchedByExactWzRef) {
            return "continue";
        }
        // Krok 3: Kontekst hurtowni i budowy + VoiceAnchorMatcher.verify
        var score = 0;
        if (matchedByExactWzRef)
            score += 100;
        var vendorCompat = checkVendorCompatibility(note, vendorName, vendorNip);
        if (vendorCompat === 'MATCH')
            score += 40;
        else if (vendorCompat === 'MISMATCH' && !matchedByExactWzRef) {
            return "continue";
        }
        // Rozpoznanie budowy z notatki
        var noteResolvedSite = null;
        if (note.site_id) {
            var fromList = activeSites.find(function (s) { return s.id === note.site_id; });
            if (fromList) {
                var sName = fromList.name || fromList.id;
                noteResolvedSite = {
                    siteId: fromList.id,
                    siteName: sName,
                    candidates: [{ id: fromList.id, name: sName, location: fromList.location }],
                };
            }
            else if (note.site_hint) {
                noteResolvedSite = {
                    siteId: note.site_id,
                    siteName: note.site_hint,
                    candidates: [{ id: note.site_id, name: note.site_hint }],
                };
            }
        }
        else if (note.site_hint && activeSites.length > 0) {
            var candidatePool = siteMatchStatus === 'AMBIGUOUS' && siteCandidates.length > 0
                ? activeSites.filter(function (s) { return siteCandidates.some(function (c) { return c.id === s.id; }); })
                : activeSites;
            var hintMatch = (0, site_matcher_1.matchSiteFromHint)(note.site_hint, candidatePool.length > 0 ? candidatePool : activeSites, siteAliases);
            if (hintMatch.status === 'MATCHED' && hintMatch.matchedSiteId) {
                noteResolvedSite = {
                    siteId: hintMatch.matchedSiteId,
                    siteName: hintMatch.matchedSiteName,
                    candidates: hintMatch.candidates,
                };
            }
        }
        // Sprawdzenie zgodności / konfliktu budowy z WZ
        if (siteMatchStatus === 'MATCHED' && targetSiteId) {
            if (noteResolvedSite) {
                if (noteResolvedSite.siteId === targetSiteId) {
                    score += 35;
                }
                else {
                    return "continue";
                }
            }
        }
        else if (siteMatchStatus === 'AMBIGUOUS' && siteCandidates.length > 0 && noteResolvedSite) {
            if (siteCandidates.some(function (c) { return c.id === noteResolvedSite.siteId; })) {
                score += 35;
            }
        }
        else if (noteResolvedSite) {
            score += 15;
        }
        var verificationText = buildDriverNoteTextForVerification(note);
        var verification = voice_anchor_matcher_1.VoiceAnchorMatcher.verify({
            driverText: verificationText,
            driverName: note.driver_name,
            wzItems: items,
            wzVendorName: vendorName || undefined,
            wzVendorNip: vendorNip || undefined,
            wzTargetSite: (noteResolvedSite === null || noteResolvedSite === void 0 ? void 0 : noteResolvedSite.siteName) || targetSiteName || undefined,
            wzSiteMatchStatus: noteResolvedSite ? 'MATCHED' : siteMatchStatus,
            wzSiteCandidates: noteResolvedSite ? noteResolvedSite.candidates : siteCandidates,
            anchorItems: note.items,
            matchedByExactWzRef: matchedByExactWzRef,
            policy: policy,
        });
        if (verification.is_physically_confirmed) {
            score += 50;
        }
        else if (!matchedByExactWzRef && vendorCompat !== 'MATCH') {
            return "continue";
        }
        // Wymagamy minimalnego sensu dopasowania (potwierdzona kotwica/liczba pozycji lub dokładny numer WZ)
        if (!verification.is_physically_confirmed && !matchedByExactWzRef) {
            return "continue";
        }
        if (!best || score > best.score) {
            best = {
                note: note,
                score: score,
                matchedByExactWzRef: matchedByExactWzRef,
                verificationText: verificationText,
                verification: verification,
                resolvedSite: noteResolvedSite,
            };
        }
    };
    for (var _i = 0, driverNotes_1 = driverNotes; _i < driverNotes_1.length; _i++) {
        var note = driverNotes_1[_i];
        _loop_1(note);
    }
    return best;
}
