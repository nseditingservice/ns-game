import { Component, StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "./index.css";
import App from "./App";
import { StoreProvider } from "./store";
import { SyncProvider } from "./sync";

/** If anything crashes, show what happened and a way out instead of a black screen. Your data is never touched. */
class SafeScreen extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    const freshStart = async () => {
      // Clears only the cached app files (not your data) and loads the newest version.
      try {
        const regs = (await navigator.serviceWorker?.getRegistrations?.()) ?? [];
        await Promise.all(regs.map((r) => r.unregister()));
        const keys = (await caches?.keys?.()) ?? [];
        await Promise.all(keys.map((k) => caches.delete(k)));
      } catch {
        /* ignore */
      }
      location.hash = "today";
      location.reload();
    };
    return (
      <div style={{ padding: 24, color: "#ecebf7", fontFamily: "Inter, sans-serif", maxWidth: 560, margin: "40px auto" }}>
        <h2>Something went wrong 😕</h2>
        <p style={{ color: "#b4b1cc" }}>Your data is safe. Tap the button to reload the newest version of the app.</p>
        <button onClick={freshStart} style={{ padding: "10px 16px", borderRadius: 10, border: 0, background: "#a78bfa", color: "#fff", fontWeight: 700 }}>
          🔄 Reload the app
        </button>
        <p style={{ color: "#8f8cab", fontSize: 12, marginTop: 16 }}>Error (send a screenshot of this to Claude if it keeps happening): {String(this.state.error.message || this.state.error)}</p>
      </div>
    );
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SafeScreen>
      <StoreProvider>
        <SyncProvider>
          <App />
        </SyncProvider>
      </StoreProvider>
    </SafeScreen>
  </StrictMode>,
);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => void navigator.serviceWorker.register("./sw.js"));
}
