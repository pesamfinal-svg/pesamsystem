"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.viewport = exports.metadata = void 0;
exports.default = RootLayout;
require("./globals.css");
var AuthContext_1 = require("@/lib/auth/AuthContext");
// Poprawny sposób definiowania meta tagów dla PWA w Next.js
exports.metadata = {
    title: "PESAM — System Zarządzania Magazynem",
    appleWebApp: {
        capable: true,
        statusBarStyle: "black-translucent",
        title: "PESAM"
    },
};
// Kolor motywu został wydzielony do osobnego obiektu (standard Next.js)
exports.viewport = {
    themeColor: "#0f172a",
};
function RootLayout(_a) {
    var children = _a.children;
    return (<html lang="pl">
      <body>
        <AuthContext_1.AuthProvider>
          {children}
        </AuthContext_1.AuthProvider>

        {/* Skrypt rejestrujący Service Worker dla całego systemu */}
        <script dangerouslySetInnerHTML={{
            __html: "\n              if ('serviceWorker' in navigator) {\n                window.addEventListener('load', function() {\n                  navigator.serviceWorker.register('/sw.js', { scope: '/' })\n                    .then(function(reg) {\n                      console.log('PESAM SW zarejestrowany:', reg.scope);\n                    })\n                    .catch(function(err) {\n                      console.error('PESAM SW b\u0142\u0105d:', err);\n                    });\n\n                  navigator.serviceWorker.addEventListener('message', function(event) {\n                    if (event.data && event.data.type === 'SW_UPDATED') {\n                      window.location.reload();\n                    }\n                  });\n                });\n              }\n            "
        }}/>
      </body>
    </html>);
}
