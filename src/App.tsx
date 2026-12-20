import { useEffect, useRef, useState } from "react";
import { useStore } from "./store";
import type { Page } from "./types";
import { chime, remainingMs, timerDisplay, useNow } from "./focus";
import { titleFor, useXp } from "./game";
import { celebrate, Toasts } from "./ui";
import { useTrophies } from "./achievements";
import Trophies from "./pages/Trophies";
import Atlas from "./pages/Atlas";
import Tasks from "./pages/Tasks";
import Ideas from "./pages/Ideas";
import { useSync } from "./sync";
import Today from "./pages/Today";
import Calendar from "./pages/Calendar";
import Did from "./pages/Did";
import Habits from "./pages/Habits";
import Challenges from "./pages/Challenges";
import Health from "./pages/Health";
import Goals from "./pages/Goals";
import Focus from "./pages/Focus";
import ReviewPage from "./pages/Review";
import SettingsPage from "./pages/Settings";

export const NAV: { id: Page; label: string; icon: string; mobile?: boolean }[] = [
  { id: "today", label: "Today", icon: "☀️", mobile: true },
  { id: "tasks", label: "Tasks", icon: "📋", mobile: true },
  { id: "calendar", label: "Calendar", icon: "📅", mobile: true },
  { id: "did", label: "Things I Did", icon: "📊" },
  { id: "habits", label: "Habits", icon: "✅", mobile: true },
  { id: "challenges", label: "Weekly Challenge", icon: "🏁" },
  { id: "health", label: "Health", icon: "💪", mobile: true },
  { id: "ideas", label: "Ideas", icon: "💡" },
  { id: "goals", label: "Quests", icon: "🗺️" },
  { id: "atlas", label: "Mind Atlas", icon: "🌌" },
  { id: "focus", label: "Focus", icon: "⏱️" },
  { id: "review", label: "Review", icon: "📝" },
  { id: "trophies", label: "Trophies", icon: "🏆" },
  { id: "settings", label: "Settings", icon: "⚙️" },
];

export type Go = (p: Page) => void;

/** Pages that exist. An old or unknown link (e.g. #journal after it was removed) falls back to Today. */
const PAGES = new Set<string>(["today", "challenges", "calendar", "did", "habits", "health", "goals", "focus", "review", "trophies", "atlas", "tasks", "ideas", "settings", "more"]);
const pageFromHash = (): Page => {
  const h = location.hash.slice(1);
  return (PAGES.has(h) ? h : "today") as Page;
};

/** "Focus session complete" alert. Android phones only allow this through the service worker,
 *  so try that first; a failed notification must never crash the app. */
function notifyDone(label: string) {
  try {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const title = "Focus session complete 🎉";
    if (navigator.serviceWorker?.getRegistration) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (reg) return reg.showNotification(title, { body: label });
          new Notification(title, { body: label });
        })
        .catch(() => {});
      return;
    }
    new Notification(title, { body: label });
  } catch {
    /* notifications not supported here */
  }
}

export default function App() {
  const [page, setPage] = useState<Page>(pageFromHash);
  const { timer, prefs } = useStore();
  const trophies = useTrophies();
  const sync = useSync();
  const xp = useXp();
  const now = useNow();
  const chimed = useRef<number | null>(null);

  useEffect(() => {
    const onHash = () => setPage(pageFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // Accent colour theme.
  useEffect(() => {
    document.documentElement.style.setProperty("--accent", prefs.accent ?? "#a78bfa");
  }, [prefs.accent]);

  // Announce newly unlocked trophies (remembered per device).
  useEffect(() => {
    const done = trophies.filter((t) => t.value >= t.target).map((t) => t.id);
    const raw = localStorage.getItem("nsgame:trophies");
    if (raw == null) {
      localStorage.setItem("nsgame:trophies", JSON.stringify(done));
      return;
    }
    const seen = new Set<string>(JSON.parse(raw));
    const fresh = trophies.filter((t) => t.value >= t.target && !seen.has(t.id));
    if (!fresh.length) return;
    fresh.forEach((t, i) => setTimeout(() => celebrate(`Trophy unlocked: ${t.name}`, t.emoji), 600 * i));
    localStorage.setItem("nsgame:trophies", JSON.stringify([...seen, ...fresh.map((t) => t.id)]));
  }, [trophies]);

  const go: Go = (p) => {
    location.hash = p;
    setPage(p);
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    if (!timer) {
      document.title = "NS Game";
      return;
    }
    document.title = `${timer.pausedAt ? "⏸" : "●"} ${timerDisplay(timer, now)} · ${timer.label}`;
    if (timer.plannedMins && remainingMs(timer, now) <= 0 && chimed.current !== timer.startedAt) {
      chimed.current = timer.startedAt;
      chime();
      notifyDone(timer.label);
    }
  }, [timer, now]);

  const syncIcon = sync.status === "synced" ? "☁️" : sync.status === "uploading" || sync.status === "connecting" ? "🔄" : sync.status === "error" ? "⚠️" : "";

  return (
    <div className="layout">
      <nav className="sidebar">
        <div className="brand">
          <span className="logo">NS</span> Game
        </div>
        <button className="level-card" onClick={() => go("today")}>
          <div className="row between">
            <strong>Lv {xp.lvl.level}</strong>
            <span className="muted small">{titleFor(xp.lvl.level)}</span>
          </div>
          <div className="bar xp">
            <div style={{ width: `${(xp.lvl.into / xp.lvl.need) * 100}%` }} />
          </div>
          <div className="muted tiny">
            {xp.lvl.into}/{xp.lvl.need} XP
          </div>
        </button>
        {NAV.map((n) => (
          <button key={n.id} className={`nav ${page === n.id ? "active" : ""}`} onClick={() => go(n.id)}>
            <span className="nav-icon">{n.icon}</span>
            {n.label}
          </button>
        ))}
        {timer && (
          <button className={`mini-timer ${timer.plannedMins && remainingMs(timer, now) <= 0 ? "over" : ""}`} onClick={() => go("focus")}>
            <div className="mini-time">{timerDisplay(timer, now)}</div>
            <div className="mini-label">
              {timer.pausedAt ? "Paused · " : ""}
              {timer.label}
            </div>
          </button>
        )}
        {syncIcon && (
          <div className="sync-note muted tiny" title={sync.error}>
            {syncIcon} {sync.status === "error" ? "Sync error" : "Synced"}
          </div>
        )}
      </nav>

      <header className="mobile-top">
        <span className="brand">
          <span className="logo">NS</span> Game
        </span>
        <span className="row">
          {timer && (
            <button className="timer-pill" onClick={() => go("focus")}>
              ● {timerDisplay(timer, now)}
            </button>
          )}
          <span className="lv-pill">Lv {xp.lvl.level}</span>
          {syncIcon && <span>{syncIcon}</span>}
        </span>
      </header>

      <main className="content">
        {page === "today" && <Today go={go} />}
        {page === "calendar" && <Calendar go={go} />}
        {page === "did" && <Did />}
        {page === "habits" && <Habits />}
        {page === "challenges" && <Challenges />}
        {page === "health" && <Health />}
        {page === "goals" && <Goals />}
        {page === "focus" && <Focus />}
        {page === "review" && <ReviewPage />}
        {page === "trophies" && <Trophies />}
        {page === "atlas" && <Atlas />}
        {page === "tasks" && <Tasks go={go} />}
        {page === "ideas" && <Ideas />}
        {page === "settings" && <SettingsPage />}
        {page === "more" && <More go={go} />}
      </main>

      <nav className="tabbar">
        {NAV.filter((n) => n.mobile).map((n) => (
          <button key={n.id} className={page === n.id ? "active" : ""} onClick={() => go(n.id)}>
            <span>{n.icon}</span>
            <small>{n.label}</small>
          </button>
        ))}
        <button className={["did", "challenges", "ideas", "goals", "atlas", "focus", "journal", "review", "trophies", "settings", "more"].includes(page) ? "active" : ""} onClick={() => go("more")}>
          <span>☰</span>
          <small>More</small>
        </button>
      </nav>
      <Toasts />
    </div>
  );
}

function More({ go }: { go: Go }) {
  return (
    <div className="page">
      <h1>More</h1>
      <div className="more-grid">
        {NAV.filter((n) => !n.mobile).map((n) => (
          <button key={n.id} className="card more-item" onClick={() => go(n.id)}>
            <span className="more-icon">{n.icon}</span>
            {n.label}
          </button>
        ))}
      </div>
    </div>
  );
}
