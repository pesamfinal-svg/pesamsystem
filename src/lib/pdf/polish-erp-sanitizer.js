"use strict";
// src/lib/pdf/polish-erp-sanitizer.ts
// Lekki, klientowo-bezpieczny moduł korekty artefaktów czcionek ERP (Comarch Optima, Subiekt).
// Nie importuje żadnych bibliotek Node.js ani unpdf.
Object.defineProperty(exports, "__esModule", { value: true });
exports.sanitizePolishErpArtifacts = sanitizePolishErpArtifacts;
function sanitizePolishErpArtifacts(text) {
    return text
        // Spółka z o.o.
        .replace(/PE\s*!\s*KA/gi, 'SPÓŁKA')
        .replace(/SP[ÓO]\s*!\s*KA/gi, 'SPÓŁKA')
        .replace(/OGRANIC\s*#/gi, 'OGRANICZONĄ')
        .replace(/ODPOWIE\s*\$\s*CI\s*#/gi, 'ODPOWIEDZIALNOŚCIĄ')
        .replace(/HAND\s*!\s*UGOWE/gi, 'HANDLOWO USŁUGOWE')
        .replace(/HANDLOWO\s+US\s*!\s*UGOWE/gi, 'HANDLOWO USŁUGOWE')
        .replace(/D\s+BICA/gi, 'DĘBICA')
        .replace(/D\s*!\s*BICA/gi, 'DĘBICA')
        // Materiały
        .replace(/P\s*!\s*YTA/gi, 'PŁYTA')
        .replace(/P\s*!\s*YTYP/gi, 'PŁYTA')
        .replace(/P!YTA/gi, 'PŁYTA')
        .replace(/P!YTYP/gi, 'PŁYTA')
        .replace(/BORAMAX\s*\$\s*MA/gi, 'BORAMAX TAŚMA')
        .replace(/TA\s*\$\s*MA/gi, 'TAŚMA')
        .replace(/WKR\s+TY/gi, 'WKRĘTY')
        .replace(/WKR\s*!\s*TY/gi, 'WKRĘTY')
        .replace(/KLIMA\$/gi, 'KLIMAS')
        .replace(/KLIMAS\s*!\s*KI/gi, 'KLIMAS KOŁKI')
        .replace(/KO\s*!\s*KI/gi, 'KOŁKI')
        .replace(/WIE\s+1\s+O/gi, 'WIERTŁO')
        .replace(/WIE1O/gi, 'WIERTŁO')
        .replace(/WIER\s*!\s*O/gi, 'WIERTŁO')
        .replace(/P\s*!\s*YT/gi, 'PŁYT')
        .replace(/SZT\s*!\s*K/gi, 'SZTUK')
        .replace(/BIE\s*!\s*CE/gi, 'BIEŻĄCE');
}
