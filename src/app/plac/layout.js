"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.viewport = exports.metadata = void 0;
exports.default = PlacLayout;
exports.metadata = {
    title: "PESAM Plac & Resztki",
    description: "Mobilny magazyn resztek budowlanych i obchód placu",
    manifest: "/manifest-plac.json",
    appleWebApp: {
        capable: true,
        statusBarStyle: "black-translucent",
        title: "PESAM Plac",
    },
    icons: {
        icon: "/icon-plac.svg",
        apple: "/icon-plac.svg",
    },
};
exports.viewport = {
    themeColor: "#020617",
};
function PlacLayout(_a) {
    var children = _a.children;
    return <>{children}</>;
}
