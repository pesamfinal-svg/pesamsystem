"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.viewport = exports.metadata = void 0;
exports.default = VoiceOrderLayout;
exports.metadata = {
    title: "PESAM Voice — Dyktafon Budowy",
    manifest: "/manifest.json",
    appleWebApp: {
        capable: true,
        statusBarStyle: "black-translucent",
        title: "PESAM Voice",
    },
};
exports.viewport = {
    themeColor: "#0f172a",
};
function VoiceOrderLayout(_a) {
    var children = _a.children;
    return <>{children}</>;
}
