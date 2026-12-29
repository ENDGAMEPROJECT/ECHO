import React, { useEffect } from "react";
import ReactDOM from "react-dom/client";
import { dismissBootScreen } from "./boot.js";
import "./index.css";
import App from "./App.jsx";
import { makeServer } from "./server.jsx";
import { initExternalContent, externalRoom, roomTitle } from "./content/external.js";
import { initConfig, routerMode } from "./content/config.js";
import { BrowserRouter, HashRouter } from "react-router-dom";
import { PostsProvider } from "./contexts/PostsProvider.jsx";
import { UserProvider } from "./contexts/UserProvider.jsx";
import { LoggedInUserProvider } from "./contexts/LoggedInUserProvider.jsx";
import { OSProvider } from "./contexts/OSProvider.jsx";
import { MessagesProvider } from "./contexts/MessagesProvider.jsx";
import { StatsProvider } from "./contexts/StatsProvider.jsx";
import { XAPIProvider } from "./contexts/XAPIProvider.jsx";
import './i18n.jsx';
import i18n, { applyExternalLocales } from './i18n.jsx';

// On hard reload/restart, always restore root route instead of keeping current sub-route.
/* Where this copy of the app lives.

   An absolute base ("/ECHO/") is a build-time decision and is used as-is. A
   relative one means the build does not know its own path, so it is read from
   the page: the directory index.html was served from. That is what lets one
   build be dropped at any path — including the one a platform picks when it
   serves the app as an uploaded asset. */
const BUILD_BASE = import.meta.env.BASE_URL || "/";
const BASE_URL = BUILD_BASE.startsWith("/")
  ? BUILD_BASE
  : new URL(".", window.location.href).pathname;
const navigationEntry = performance.getEntriesByType("navigation")?.[0];
const isReloadNavigation =
  navigationEntry?.type === "reload" ||
  (performance.navigation && performance.navigation.type === 1);

if (isReloadNavigation && window.location.pathname !== BASE_URL) {
  window.history.replaceState(null, "", BASE_URL);
}

// Reiniciar estado de sesión al cargar la app para empezar siempre desde cero.
// Debe ejecutarse antes de montar React para evitar que los providers lean estado antiguo.
// sessionStorage.clear();
                                                 
// An optional content bundle served next to index.html replaces the content
// this build was compiled with. Awaited before anything reads content: Mirage
// is seeded from it, and i18n resources are swapped in. With no bundle present
// — the normal case — nothing below changes.
await Promise.all([initConfig(), initExternalContent()]);
applyExternalLocales();

// Call make Server with initial language
const urlLang = new URLSearchParams(window.location.search).get('lang');
const playerLang = localStorage.getItem('echo:playerLanguage');
const room = externalRoom();
let initialLanguage;
if (room) {
  const candidate = urlLang || playerLang || room.defaultLanguage || room.languages[0];
  initialLanguage = candidate.split('-')[0].toLowerCase();
  if (!(room.languages ?? []).includes(initialLanguage)) {
    initialLanguage = (room.defaultLanguage ?? room.languages[0]).split('-')[0].toLowerCase();
  }
  await i18n.changeLanguage(initialLanguage);
} else {
  // Normalizar el idioma a solo las primeras 2 letras (por si viene como 'en-US')
  initialLanguage = (localStorage.getItem('i18nextLng') || 'en').split('-')[0].toLowerCase();
}
console.log('🌐 Idioma inicial detectado:', initialLanguage);
const syncDocumentTitle = (lng) => {
  const lang = (lng || initialLanguage || 'en').split('-')[0].toLowerCase();
  const title = roomTitle(lang);
  if (title) document.title = title;
};
syncDocumentTitle(initialLanguage);
i18n.on('languageChanged', syncDocumentTitle);
makeServer({ language: initialLanguage });

/* Hash routing for hosts that cannot rewrite unknown paths to index.html —
   Moodle, a plain file server, a USB stick. Chosen in config.json at deploy
   time, so the same build serves both. */
const Router = routerMode() === "hash" ? HashRouter : BrowserRouter;

/* Takes the boot screen down on the first commit — the moment there is
   something behind it to see. Mounted inside the tree rather than called after
   root.render(), which returns before React has painted anything. */
function BootDone() {
  useEffect(() => { dismissBootScreen(); }, []);
  return null;
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <Router basename={routerMode() === "hash" ? undefined : BASE_URL}>
      <XAPIProvider>
        <UserProvider>
          <LoggedInUserProvider>
            <PostsProvider>
              <StatsProvider>
                <OSProvider>
                  <MessagesProvider>
                    <BootDone />
                    <App />
                  </MessagesProvider>
                </OSProvider>
              </StatsProvider>
            </PostsProvider>
          </LoggedInUserProvider>
        </UserProvider>
      </XAPIProvider>
    </Router>
  </React.StrictMode>
);
