// Weekly challenges: progress, status and XP. Everything is derived from your data.
import type { Challenge, Data, Entry, Tag } from "./types";
import { addDays, dateRange, todayStr, weekStart } from "./dates";

const alive = <T extends { del?: boolean }>(r: Record<string, T> | undefined) => Object.values(r ?? {}).filter((x) => !x.del);
const mins = (e: Entry) => Math.max(0, e.end - e.start);
const key = (s: string) => s.trim().toLowerCase();

/** The Monday a new challenge starts on: today if it's Monday, otherwise the next Monday. */
export function nextChallengeStart(today = todayStr()) {
  const mon = weekStart(today);
  return mon === today ? today : addDays(mon, 7);
}

export interface ChallengeProgress {
  value: number; // done so far (days, hours, workouts, $ …)
  target: number;
  frac: number; // 0–1
  label: string; // "3 / 7 days", "12.5h / 20h"
  daysTotal: number;
  daysLeft: number; // including today
  status: "upcoming" | "active" | "finish" | "closed";
}

export function challengeProgress(c: Challenge, d: Data, today = todayStr()): ChallengeProgress {
  const days = dateRange(c.start, c.end);
  const daysTotal = days.length;
  const daysLeft = today > c.end ? 0 : today < c.start ? daysTotal : dateRange(today, c.end).length;
  const status: ChallengeProgress["status"] = c.result ? "closed" : today < c.start ? "upcoming" : today > c.end ? "finish" : "active";
  let value = 0;
  let target = 1;
  let label = "";
  if (c.kind === "daily") {
    value = days.filter((x) => c.days?.[x] === "done").length;
    target = c.required ?? daysTotal;
    label = `${value} / ${target} days`;
  } else if (c.kind === "once") {
    value = c.doneAt ? 1 : 0;
    target = 1;
    label = c.doneAt ? "Done ✓" : "Not done yet";
  } else {
    target = c.target ?? 1;
    const inRange = (date: string) => date >= c.start && date <= c.end;
    if (c.source === "time") {
      const tags = new Set(c.tagIds ?? []);
      const things = new Set((c.things ?? []).map(key));
      const m = alive(d.entries)
        .filter((e) => inRange(e.date) && (tags.has(e.tagId) || (e.project && things.has(key(e.project)))))
        .reduce((n, e) => n + mins(e), 0);
      value = Math.round((m / 60) * 10) / 10;
      label = `${value}h / ${target}h`;
    } else if (c.source === "workouts") {
      const prefs = d.meta.prefs as { workoutTagId?: string | null; workoutTypes?: { tagId: string | null }[] } | undefined;
      const tagIds = new Set<string>([prefs?.workoutTagId ?? "", ...(prefs?.workoutTypes ?? []).map((t) => t.tagId ?? "")].filter(Boolean));
      const tagNames = new Map(alive(d.tags).map((t: Tag) => [t.id, t.name]));
      for (const [id, name] of tagNames) if (/workout|gym|muay|box|bag|train|run|yoga|hiit|sport|swim|cycl|lift|cardio/i.test(name)) tagIds.add(id);
      const dates = new Set<string>([...alive(d.workouts).filter((w) => inRange(w.date)).map((w) => w.date), ...alive(d.entries).filter((e) => inRange(e.date) && tagIds.has(e.tagId) && mins(e) >= 10).map((e) => e.date)]);
      value = dates.size;
      label = `${value} / ${target} workouts`;
    } else if (c.source === "money") {
      value = alive(d.goalLogs)
        .filter((l) => inRange(l.date) && alive(d.goals).some((g) => g.id === l.goalId && g.metric?.unit === "$"))
        .reduce((n, l) => n + l.value, 0);
      label = `$${value.toLocaleString("en-US")} / $${target.toLocaleString("en-US")}`;
    } else {
      value = c.manualValue ?? 0;
      label = `${value} / ${target}${c.unit ? ` ${c.unit}` : ""}`;
    }
  }
  return { value, target, frac: Math.min(1, target ? value / target : 0), label, daysTotal, daysLeft, status };
}

/** The suggested result on the finish line, based on progress. */
export function suggestedResult(p: ChallengeProgress): "won" | "partly" | "missed" {
  return p.frac >= 1 ? "won" : p.frac >= 0.5 ? "partly" : "missed";
}

/** XP for closed challenges: full reward when won, half when partly. */
export function challengeXp(d: Data): { date: string; label: string; xp: number }[] {
  const out: { date: string; label: string; xp: number }[] = [];
  for (const c of alive(d.challenges)) {
    if (!c.result || !c.completedAt || c.result === "missed") continue;
    const xp = c.result === "won" ? c.rewardXp : Math.round(c.rewardXp / 2);
    out.push({ date: c.completedAt, label: `🏁 Weekly challenge ${c.result === "won" ? "won" : "partly done"}: ${c.title}`, xp });
  }
  return out;
}

/** Weeks won in a row, counting back from the most recent closed challenge. */
export function wonStreak(list: Challenge[]) {
  const closed = list.filter((c) => c.result).sort((a, b) => b.end.localeCompare(a.end));
  let n = 0;
  for (const c of closed) {
    if (c.result !== "won") break;
    n++;
  }
  return n;
}

export const activeChallenge = (list: Challenge[], today = todayStr()) =>
  list.filter((c) => !c.result && c.start <= today).sort((a, b) => a.start.localeCompare(b.start))[0] ?? list.filter((c) => !c.result && c.start > today).sort((a, b) => a.start.localeCompare(b.start))[0];
