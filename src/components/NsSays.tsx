// "NS says": one short line under the quote with a fact about YOUR data.
// Wins first, then progress, then a gentle heads-up only when something has slipped 2+ days.
// Never advice, never "you should". Runs locally: no AI, no network.
import { useEffect, useMemo, useState } from "react";
import { useList, useStore } from "../store";
import { addDays, dateRange, fmtHours, todayStr, weekStart } from "../dates";
import { bestStreak, entryMins, habitStatus, habitStreak, isScheduled, isWasted, useIndex } from "../game";
import { questState } from "../quest";
import { activeChallenge, challengeProgress } from "../challenges";
import { battleStats, lifeWeeks, proteinOn, proteinTargetOf } from "../v2";

interface Line {
  text: string;
  icon: string;
  score: number; // higher shows first
  record?: boolean;
}

export function NsSays() {
  const { prefs, data } = useStore();
  const ix = useIndex();
  const goals = useList("goals");
  const goalLogs = useList("goalLogs");
  const tasks = useList("tasks");
  const battles = useList("battles");
  const urges = useList("urges");
  const entries = useList("entries");
  const meals = useList("meals");
  const healthDays = useList("healthDays");
  const workouts = useList("workouts");
  const challenges = useList("challenges");
  const [i, setI] = useState(0);
  const today = todayStr();

  const lines = useMemo(() => {
    const out: Line[] = [];
    const yesterday = addDays(today, -1);

    // Habit streaks (and records).
    for (const h of ix.habits) {
      const { streak } = habitStreak(h, ix);
      if (streak < 3) continue;
      const best = bestStreak(h, ix);
      if (streak >= 5 && streak >= best) out.push({ icon: "🏆", text: `New record: longest ${h.name} streak ever, ${streak} days.`, score: 100 + streak, record: true });
      else out.push({ icon: "🔥", text: `${h.name}: ${streak} days in a row${streak === best ? ", matching your best" : ""}.`, score: 60 + streak });
    }

    // Perfect habit day (today if done, otherwise yesterday).
    for (const d of [today, yesterday]) {
      const due = ix.habits.filter((h) => isScheduled(h, d) && habitStatus(h, d, ix) !== "skip");
      if (due.length >= 2 && due.every((h) => habitStatus(h, d, ix) === "done")) {
        out.push({ icon: "✅", text: `Perfect habit day ${d === today ? "today" : "yesterday"}: ${due.length} / ${due.length}.`, score: d === today ? 80 : 55 });
        break;
      }
    }

    // Workouts this week vs the same point last week.
    const wk = weekStart(today);
    const dayIdx = dateRange(wk, today).length - 1;
    const lastWkSame = addDays(addDays(wk, -7), dayIdx);
    const wDays = (from: string, to: string) => new Set(workouts.filter((w) => w.date >= from && w.date <= to).map((w) => w.date)).size;
    const wNow = wDays(wk, today);
    const wPrev = wDays(addDays(wk, -7), lastWkSame);
    if (wNow >= 2 && wNow > wPrev) out.push({ icon: "🏋️", text: `${wNow} workouts this week, ${wNow - wPrev} more than at this point last week.`, score: 50 + wNow });

    // Wasted time this week vs the same point last week.
    const wasted = (from: string, to: string) => entries.filter((e) => e.date >= from && e.date <= to && isWasted(e, ix.tags)).reduce((n, e) => n + entryMins(e), 0);
    const wsNow = wasted(wk, today);
    const wsPrev = wasted(addDays(wk, -7), lastWkSame);
    if (wsPrev >= 60 && wsNow < wsPrev) {
      const pct = Math.round(((wsPrev - wsNow) / wsPrev) * 100);
      if (pct >= 15) out.push({ icon: "📉", text: `Wasted time is down ${pct}% compared with this point last week.`, score: 45 + pct / 5 });
    }

    // Quest checkpoints passed.
    for (const g of goals.filter((x) => !x.done)) {
      const st = questState(g, goalLogs, tasks);
      const reached = st.milestones.filter((m) => st.frac >= m.at);
      const last = reached[reached.length - 1];
      if (last) out.push({ icon: g.hero ?? "🗺️", text: `${g.title}: ${Math.round(st.frac * 100)}% of the way. You passed ${last.name}.`, score: 40 + st.frac * 10 });
    }

    // Protein goal streak.
    const pTarget = proteinTargetOf(prefs, healthDays);
    let pStreak = 0;
    for (let d = proteinOn(today, meals) >= pTarget ? today : yesterday; proteinOn(d, meals) >= pTarget; d = addDays(d, -1)) pStreak++;
    if (pStreak >= 2) out.push({ icon: "🍗", text: `Protein goal hit ${pStreak} days in a row.`, score: 35 + pStreak });

    // Battles: days clean.
    for (const b of battles.filter((x) => !x.archived && x.kind === "quit")) {
      const s = battleStats(b, urges, entries, ix.tags);
      if (s.daysClean < 3) continue;
      if (s.daysClean >= s.best && s.daysClean >= 7) out.push({ icon: "🏆", text: `New record: ${s.daysClean} days clean from ${b.name}.`, score: 95 + s.daysClean, record: true });
      else out.push({ icon: "🌊", text: `${b.name}: ${s.daysClean} days clean.`, score: 42 + s.daysClean });
    }

    // Gentle heads-ups (only when something slipped 2+ days).
    const sleep = (d: string) => data.healthDays[d]?.sleepHours ?? null;
    const s1 = sleep(today) ?? sleep(yesterday);
    const s2 = sleep(today) != null ? sleep(yesterday) : sleep(addDays(today, -2));
    if (s1 != null && s2 != null && s1 < 6 && s2 < 6) out.push({ icon: "😴", text: "Sleep was under 6h two nights in a row.", score: 20 });
    const wToday = wasted(today, today);
    if (wToday >= 120) out.push({ icon: "⏳", text: `Wasted time passed ${fmtHours(wToday)} today.`, score: 18 });

    // Weekly challenge progress.
    const ch = activeChallenge(challenges, today);
    if (ch) {
      const p = challengeProgress(ch, data, today);
      if (p.status === "active" && p.value > 0) out.push({ icon: "🏁", text: `Challenge "${ch.title}": ${p.label} so far.`, score: 58 + p.frac * 10 });
    }

    // Always available: the clock.
    const w = lifeWeeks(prefs, today);
    const dayOfWeek = dateRange(weekStart(today), today).length;
    out.push({ icon: "⏳", text: `${w.left} weeks left. This one is ${Math.round((dayOfWeek / 7) * 100)}% gone.`, score: 1 });

    return out.sort((a, b) => b.score - a.score).slice(0, 5);
  }, [challenges, ix, goals, goalLogs, tasks, battles, urges, entries, meals, healthDays, workouts, prefs, data.healthDays, today]);

  // Rotate by itself every 5 seconds, forever (tap still skips ahead).
  useEffect(() => {
    if (lines.length < 2) return;
    const t = setInterval(() => setI((n) => n + 1), 5000);
    return () => clearInterval(t);
  }, [lines.length]);

  if (prefs.nsSays === false || !lines.length) return null;
  const cur = lines[i % lines.length];
  return (
    <button key={i % lines.length} className={`ns-says ${cur.record ? "record" : ""}`} onClick={() => setI(i + 1)} title={lines.length > 1 ? "Changes every 5 seconds · tap for the next one" : undefined}>
      <span className="ns-badge">{cur.record ? "🏆" : "NS"}</span>
      <span className="ns-text">
        {cur.record ? (
          <>
            <b>New record:</b> {cur.text.replace(/^New record:\s*/, "")}
          </>
        ) : (
          <>
            {cur.icon} {cur.text}
          </>
        )}
      </span>
      {lines.length > 1 && (
        <span className="ns-dots" aria-hidden>
          {lines.map((_, k) => (k === i % lines.length ? "●" : "○")).join(" ")}
        </span>
      )}
    </button>
  );
}
