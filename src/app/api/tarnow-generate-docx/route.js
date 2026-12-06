"use strict";
// src/app/api/tarnow-generate-docx/route.ts
// Generuje plik Word (.docx) z Oświadczeniem właściciela o przejęciu odpowiedzialności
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
exports.maxDuration = void 0;
exports.POST = POST;
var server_1 = require("next/server");
var jszip_1 = require("jszip");
exports.maxDuration = 30;
function escapeXml(str) {
    if (!str)
        return '';
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}
function buildDocumentXml(params) {
    var pracownik = params.pracownik, dokumenty = params.dokumenty, dataWypelnienia = params.dataWypelnienia;
    // Buduj listę numerowaną dokumentów
    var docItemsXml = dokumenty.map(function (dok, index) {
        var countInfo = dok.ilosc > 1 ? " (".concat(dok.ilosc, " szt.)") : '';
        var uwagiInfo = dok.uwagi ? " \u2014 ".concat(dok.uwagi) : '';
        var fullText = "".concat(index + 1, ".   ").concat(dok.nazwa).concat(countInfo).concat(uwagiInfo);
        return "\n    <w:p>\n      <w:pPr>\n        <w:ind w:left=\"360\"/>\n        <w:spacing w:after=\"60\"/>\n      </w:pPr>\n      <w:r>\n        <w:rPr>\n          <w:rFonts w:ascii=\"Calibri\" w:hAnsi=\"Calibri\"/>\n          <w:sz w:val=\"22\"/>\n        </w:rPr>\n        <w:t>".concat(escapeXml(fullText), "</w:t>\n      </w:r>\n    </w:p>");
    }).join('');
    var formattedDate = dataWypelnienia
        ? new Date(dataWypelnienia).toLocaleDateString('pl-PL')
        : '........................';
    return "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n<w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\">\n  <w:body>\n\n    <!-- Miejsce i data po prawej -->\n    <w:p>\n      <w:pPr>\n        <w:jc w:val=\"right\"/>\n        <w:spacing w:after=\"360\"/>\n      </w:pPr>\n      <w:r>\n        <w:rPr>\n          <w:rFonts w:ascii=\"Calibri\" w:hAnsi=\"Calibri\"/>\n          <w:sz w:val=\"22\"/>\n        </w:rPr>\n        <w:t xml:space=\"preserve\">D\u0119bica, dnia ".concat(escapeXml(formattedDate), "</w:t>\n      </w:r>\n    </w:p>\n\n    <!-- Tytu\u0142 dokumentu wycentrowany -->\n    <w:p>\n      <w:pPr>\n        <w:jc w:val=\"center\"/>\n        <w:spacing w:before=\"200\" w:after=\"60\"/>\n      </w:pPr>\n      <w:r>\n        <w:rPr>\n          <w:rFonts w:ascii=\"Calibri\" w:hAnsi=\"Calibri\"/>\n          <w:b/>\n          <w:sz w:val=\"28\"/>\n        </w:rPr>\n        <w:t>O\u015AWIADCZENIE w\u0142a\u015Bciciela</w:t>\n      </w:r>\n    </w:p>\n    <w:p>\n      <w:pPr>\n        <w:jc w:val=\"center\"/>\n        <w:spacing w:after=\"300\"/>\n      </w:pPr>\n      <w:r>\n        <w:rPr>\n          <w:rFonts w:ascii=\"Calibri\" w:hAnsi=\"Calibri\"/>\n          <w:b/>\n          <w:sz w:val=\"22\"/>\n        </w:rPr>\n        <w:t>o przej\u0119ciu odpowiedzialno\u015Bci za dokumenty i ich stan</w:t>\n      </w:r>\n    </w:p>\n\n    <!-- Dane osobowe -->\n    <w:p>\n      <w:pPr><w:spacing w:after=\"100\"/></w:pPr>\n      <w:r>\n        <w:rPr><w:rFonts w:ascii=\"Calibri\" w:hAnsi=\"Calibri\"/><w:sz w:val=\"22\"/></w:rPr>\n        <w:t xml:space=\"preserve\">Ja, ni\u017Cej podpisany/a: </w:t>\n      </w:r>\n      <w:r>\n        <w:rPr><w:rFonts w:ascii=\"Calibri\" w:hAnsi=\"Calibri\"/><w:b/><w:sz w:val=\"22\"/></w:rPr>\n        <w:t>").concat(escapeXml(pracownik || '......................................................'), "</w:t>\n      </w:r>\n      <w:r>\n        <w:rPr><w:rFonts w:ascii=\"Calibri\" w:hAnsi=\"Calibri\"/><w:sz w:val=\"22\"/></w:rPr>\n        <w:t xml:space=\"preserve\"> ur. ..........................................</w:t>\n      </w:r>\n    </w:p>\n\n    <w:p>\n      <w:pPr><w:spacing w:after=\"140\"/></w:pPr>\n      <w:r>\n        <w:rPr><w:rFonts w:ascii=\"Calibri\" w:hAnsi=\"Calibri\"/><w:sz w:val=\"22\"/></w:rPr>\n        <w:t>Seria i numer dowodu osobistego / PESEL: ....................................................</w:t>\n      </w:r>\n    </w:p>\n\n    <w:p>\n      <w:pPr><w:spacing w:after=\"140\"/></w:pPr>\n      <w:r>\n        <w:rPr><w:rFonts w:ascii=\"Calibri\" w:hAnsi=\"Calibri\"/><w:sz w:val=\"22\"/></w:rPr>\n        <w:t>niniejszym o\u015Bwiadczam, \u017Ce w dniu .............................2026 r. przyj\u0105\u0142em/am do swojej dyspozycji dokumenty wyszczeg\u00F3lnione w poni\u017Cszym zestawieniu:</w:t>\n      </w:r>\n    </w:p>\n\n    <!-- Lista dokument\u00F3w -->\n    ").concat(docItemsXml, "\n\n    <!-- Punkty o\u015Bwiadczenia -->\n    <w:p>\n      <w:pPr><w:spacing w:before=\"240\" w:after=\"120\"/></w:pPr>\n      <w:r>\n        <w:rPr><w:rFonts w:ascii=\"Calibri\" w:hAnsi=\"Calibri\"/><w:b/><w:sz w:val=\"22\"/></w:rPr>\n        <w:t>W zwi\u0105zku z powy\u017Cszym o\u015Bwiadczam, \u017Ce:</w:t>\n      </w:r>\n    </w:p>\n\n    <w:p>\n      <w:pPr><w:ind w:left=\"240\"/><w:spacing w:after=\"80\"/></w:pPr>\n      <w:r>\n        <w:rPr><w:rFonts w:ascii=\"Calibri\" w:hAnsi=\"Calibri\"/><w:sz w:val=\"22\"/></w:rPr>\n        <w:t>- w momencie odbioru zapozna\u0142em/am si\u0119 ze stanem technicznym i wizualnym dokument\u00F3w i nie wnosz\u0119 do ich stanu \u017Cadnych zastrze\u017Ce\u0144</w:t>\n      </w:r>\n    </w:p>\n\n    <w:p>\n      <w:pPr><w:ind w:left=\"240\"/><w:spacing w:after=\"80\"/></w:pPr>\n      <w:r>\n        <w:rPr><w:rFonts w:ascii=\"Calibri\" w:hAnsi=\"Calibri\"/><w:sz w:val=\"22\"/></w:rPr>\n        <w:t xml:space=\"preserve\">- bior\u0119 </w:t>\n      </w:r>\n      <w:r>\n        <w:rPr><w:rFonts w:ascii=\"Calibri\" w:hAnsi=\"Calibri\"/><w:b/><w:sz w:val=\"22\"/></w:rPr>\n        <w:t>pe\u0142n\u0105 odpowiedzialno\u015B\u0107</w:t>\n      </w:r>\n      <w:r>\n        <w:rPr><w:rFonts w:ascii=\"Calibri\" w:hAnsi=\"Calibri\"/><w:sz w:val=\"22\"/></w:rPr>\n        <w:t xml:space=\"preserve\"> za odebrane dokumenty</w:t>\n      </w:r>\n    </w:p>\n\n    <w:p>\n      <w:pPr><w:ind w:left=\"240\"/><w:spacing w:after=\"180\"/></w:pPr>\n      <w:r>\n        <w:rPr><w:rFonts w:ascii=\"Calibri\" w:hAnsi=\"Calibri\"/><w:sz w:val=\"22\"/></w:rPr>\n        <w:t>- akceptuj\u0119 fakt, i\u017C strona przekazuj\u0105ca nie mia\u0142a wp\u0142ywu na spos\u00F3b, ilo\u015B\u0107, wady ukryte, ewentualne braki w dokumentacji, b\u0142\u0119dy w tre\u015Bci ani naturalne zniszczenie i nie b\u0119d\u0119 wnosi\u0142/a w przysz\u0142o\u015Bci \u017Cadnych roszcze\u0144 w zwi\u0105zku z powy\u017Cszym.</w:t>\n      </w:r>\n    </w:p>\n\n    <!-- Klauzula czerwona UWAGA -->\n    <w:p>\n      <w:pPr>\n        <w:spacing w:before=\"200\" w:after=\"400\"/>\n        <w:pBdr>\n          <w:top w:val=\"single\" w:sz=\"6\" w:space=\"4\" w:color=\"CCCCCC\"/>\n          <w:bottom w:val=\"single\" w:sz=\"6\" w:space=\"4\" w:color=\"CCCCCC\"/>\n        </w:pBdr>\n      </w:pPr>\n      <w:r>\n        <w:rPr>\n          <w:rFonts w:ascii=\"Calibri\" w:hAnsi=\"Calibri\"/>\n          <w:b/>\n          <w:color w:val=\"CC0000\"/>\n          <w:sz w:val=\"22\"/>\n        </w:rPr>\n        <w:t>UWAGA: Informujemy, i\u017C dokumentacja pracownicza po PSS SPO\u0141EM Tarn\u00F3w zosta\u0142a przekazana w ca\u0142o\u015Bci, a w naszym posiadaniu nie znajduj\u0105 si\u0119 ju\u017C \u017Cadne inne materia\u0142y dotycz\u0105ce tej sprawy.</w:t>\n      </w:r>\n    </w:p>\n\n    <!-- Linia na podpis -->\n    <w:p>\n      <w:pPr>\n        <w:jc w:val=\"right\"/>\n        <w:spacing w:before=\"500\" w:after=\"40\"/>\n      </w:pPr>\n      <w:r>\n        <w:rPr><w:rFonts w:ascii=\"Calibri\" w:hAnsi=\"Calibri\"/><w:sz w:val=\"20\"/></w:rPr>\n        <w:t>........................................................................................</w:t>\n      </w:r>\n    </w:p>\n    <w:p>\n      <w:pPr>\n        <w:jc w:val=\"right\"/>\n        <w:spacing w:after=\"0\"/>\n      </w:pPr>\n      <w:r>\n        <w:rPr><w:rFonts w:ascii=\"Calibri\" w:hAnsi=\"Calibri\"/><w:sz w:val=\"18\"/></w:rPr>\n        <w:t>(czytelny podpis osoby sk\u0142adaj\u0105cej o\u015Bwiadczenie)</w:t>\n      </w:r>\n    </w:p>\n\n    <!-- Ustawienia strony A4 -->\n    <w:sectPr>\n      <w:pgSz w:w=\"11906\" w:h=\"16838\"/>\n      <w:pgMar w:top=\"1440\" w:right=\"1440\" w:bottom=\"1440\" w:left=\"1440\" w:header=\"720\" w:footer=\"720\" w:gutter=\"0\"/>\n    </w:sectPr>\n  </w:body>\n</w:document>");
}
function POST(req) {
    return __awaiter(this, void 0, void 0, function () {
        var body, _a, pracownik, _b, teczkaOpis, _c, dataOd, _d, dataDo, _e, dokumenty, _f, uwagi, _g, dataWypelnienia, documentXml, zip, docxBuffer, arrayBuffer, cleanPracownik, asciiName, utf8Name, error_1, message;
        return __generator(this, function (_h) {
            switch (_h.label) {
                case 0:
                    _h.trys.push([0, 3, , 4]);
                    return [4 /*yield*/, req.json()];
                case 1:
                    body = _h.sent();
                    _a = body.pracownik, pracownik = _a === void 0 ? '' : _a, _b = body.teczkaOpis, teczkaOpis = _b === void 0 ? '' : _b, _c = body.dataOd, dataOd = _c === void 0 ? '' : _c, _d = body.dataDo, dataDo = _d === void 0 ? '' : _d, _e = body.dokumenty, dokumenty = _e === void 0 ? [] : _e, _f = body.uwagi, uwagi = _f === void 0 ? '' : _f, _g = body.dataWypelnienia, dataWypelnienia = _g === void 0 ? new Date().toISOString().split('T')[0] : _g;
                    documentXml = buildDocumentXml({
                        pracownik: pracownik,
                        teczkaOpis: teczkaOpis,
                        dataOd: dataOd,
                        dataDo: dataDo,
                        dokumenty: dokumenty,
                        uwagi: uwagi,
                        dataWypelnienia: dataWypelnienia,
                    });
                    zip = new jszip_1.default();
                    // 1. [Content_Types].xml — pełny zestaw typów dla Microsoft Word
                    zip.file('[Content_Types].xml', "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\">\n  <Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/>\n  <Default Extension=\"xml\" ContentType=\"application/xml\"/>\n  <Override PartName=\"/word/document.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml\"/>\n  <Override PartName=\"/docProps/core.xml\" ContentType=\"application/vnd.openxmlformats-package.core-properties+xml\"/>\n  <Override PartName=\"/docProps/app.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.extended-properties+xml\"/>\n</Types>");
                    // 2. _rels/.rels
                    zip.file('_rels/.rels', "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">\n  <Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"word/document.xml\"/>\n  <Relationship Id=\"rId2\" Type=\"http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties\" Target=\"docProps/core.xml\"/>\n  <Relationship Id=\"rId3\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties\" Target=\"docProps/app.xml\"/>\n</Relationships>");
                    // 3. word/document.xml
                    zip.file('word/document.xml', documentXml);
                    // 4. docProps/core.xml
                    zip.file('docProps/core.xml', "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n<cp:coreProperties xmlns:cp=\"http://schemas.openxmlformats.org/package/2006/metadata/core-properties\"\n  xmlns:dc=\"http://purl.org/dc/elements/1.1/\"\n  xmlns:dcterms=\"http://purl.org/dc/terms/\"\n  xmlns:xsi=\"http://www.w3.org/2001/XMLSchema-instance\">\n  <dc:title>O\u015Bwiadczenie - ".concat(escapeXml(pracownik), "</dc:title>\n  <dc:creator>PESAM System</dc:creator>\n  <cp:lastModifiedBy>PESAM System</cp:lastModifiedBy>\n  <dcterms:created xsi:type=\"dcterms:W3CDTF\">").concat(new Date().toISOString(), "</dcterms:created>\n  <dcterms:modified xsi:type=\"dcterms:W3CDTF\">").concat(new Date().toISOString(), "</dcterms:modified>\n</cp:coreProperties>"));
                    // 5. docProps/app.xml
                    zip.file('docProps/app.xml', "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n<Properties xmlns=\"http://schemas.openxmlformats.org/officeDocument/2006/extended-properties\">\n  <Application>Microsoft Office Word</Application>\n</Properties>");
                    return [4 /*yield*/, zip.generateAsync({
                            type: 'uint8array',
                            compression: 'DEFLATE',
                            mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                        })];
                case 2:
                    docxBuffer = _h.sent();
                    arrayBuffer = docxBuffer.buffer.slice(docxBuffer.byteOffset, docxBuffer.byteOffset + docxBuffer.byteLength);
                    cleanPracownik = (pracownik || 'oswiadczenie')
                        .replace(/ł/g, 'l').replace(/Ł/g, 'L')
                        .replace(/ą/g, 'a').replace(/Ą/g, 'A')
                        .replace(/ć/g, 'c').replace(/Ć/g, 'C')
                        .replace(/ę/g, 'e').replace(/Ę/g, 'E')
                        .replace(/ń/g, 'n').replace(/Ń/g, 'N')
                        .replace(/ó/g, 'o').replace(/Ó/g, 'O')
                        .replace(/ś/g, 's').replace(/Ś/g, 'S')
                        .replace(/ź/g, 'z').replace(/Ź/g, 'Z')
                        .replace(/ż/g, 'z').replace(/Ż/g, 'Z')
                        .replace(/[^a-zA-Z0-9_-]/g, '-')
                        .toLowerCase();
                    asciiName = "oswiadczenie-".concat(cleanPracownik, ".docx");
                    utf8Name = encodeURIComponent("oswiadczenie-".concat((pracownik || 'dokumenty').replace(/\s+/g, '-').toLowerCase(), ".docx"));
                    return [2 /*return*/, new Response(arrayBuffer, {
                            status: 200,
                            headers: {
                                'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                                'Content-Disposition': "attachment; filename=\"".concat(asciiName, "\"; filename*=UTF-8''").concat(utf8Name),
                                'Content-Length': String(docxBuffer.length),
                            },
                        })];
                case 3:
                    error_1 = _h.sent();
                    console.error('Błąd generowania DOCX:', error_1);
                    message = error_1 instanceof Error ? error_1.message : 'Nieznany błąd';
                    return [2 /*return*/, server_1.NextResponse.json({ error: "B\u0142\u0105d generowania dokumentu: ".concat(message) }, { status: 500 })];
                case 4: return [2 /*return*/];
            }
        });
    });
}
