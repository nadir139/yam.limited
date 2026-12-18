import { createRoot, hydrateRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// Public pages arrive prerendered (scripts/prerender.mjs): hydrate that markup
// rather than throwing it away. Every other route gets the empty shell and
// renders from scratch (createRoot replaces any markup that is there). A
// hydration mismatch is recoverable: React logs it and re-renders on the
// client, which is what createRoot would have done anyway.
const container = document.getElementById("root")!;
// Only hydrate markup rendered for this path: the service worker's offline copy
// of index.html carries the home page, whatever URL it is answering.
if (container.dataset.prerendered === window.location.pathname) {
  hydrateRoot(container, <App />, {
    onRecoverableError: (error) => console.warn("Hydration fell back to a client render:", error),
  });
} else {
  createRoot(container).render(<App />);
}

// ErrorBoundary reloads once when a deploy has replaced the route chunks this
// tab was built against. Clearing the flag after a healthy start lets the next
// deploy do the same, without allowing a reload loop on a genuinely broken one.
window.addEventListener('load', () => {
  setTimeout(() => {
    try {
      sessionStorage.removeItem('yam.chunk-reload')
    } catch {
      // Storage unavailable; nothing was stored either.
    }
  }, 10_000)
})

// Offline mode (migration 038): the service worker keeps the app itself so it
// opens without signal; data and pending writes are kept by the app. Only in
// a production build, where asset names are content hashes.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => console.error('Service worker not registered', err))
  })
}
