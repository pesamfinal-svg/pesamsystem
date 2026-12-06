"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.config = void 0;
exports.proxy = proxy;
var server_1 = require("next/server");
function proxy(request) {
    // Tymczasowo przepuszczamy wszystkie żądania.
    // Zabezpieczeniami zajmują się teraz komponenty klienckie i useEffect.
    return server_1.NextResponse.next();
}
// Ograniczamy działanie proxy tylko do określonych ścieżek
exports.config = {
    matcher: ['/dashboard/:path*', '/admin/:path*'],
};
