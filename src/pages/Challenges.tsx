import { useState } from "react";
import { uid, useList, useStore } from "../store";
import type { Challenge } from "../types";
import { addDays, dateRange, fmtDay, todayStr } from "../dates";
import { celebrate, EmojiPaste, lastEmoji, Modal } from "../ui";
import { activeChallenge, challengeProgress, nextChallengeStart, suggestedResult, wonStreak } from "../challenges";

const KINDS: { id: Challenge["kind"]; icon: string; name: string; desc: string }[] = [
  { id: "daily", icon: "📅", name: "Every day", desc: "Tick each day (no phone in bed, 100 push-ups, cold shower)" },
  { id: "number", icon: "🎯", name: "Reach a number", desc: "Fills itself from your calendar, workouts or quests (20h deep work, 5 workouts, $1,000)" },
  { id: "once", icon: "✅", name: "Finish one thing", desc: "Done once by the end date (launch the website, read a book)" },
];
const RESULT = { won: { icon: "🏆", label: "Won" }, partly: { icon: "🌗", label: "Partly" }, missed: { icon: "✕", label: "Missed" } } as const;
const fmtD = (d: string) => fmtDay(d, { weekday: "short", day: "numeric", month: "short" });

/** Settings to carry into the next challenge (repeat / harder). */
function carry(c: Challenge, harder: boolean): Partial<Challenge> {
  const base: Partial<Challenge> = { title: c.title, emoji: c.emoji, why: c.why, plan: c.plan, kind: c.kind, rewardXp: c.rewardXp, required: c.required, source: c.source, tagIds: c.tagIds, things: c.things, target: c.target, unit: c.unit };
  if (!harder) return base;
  return { ...base, title: `${c.title.replace(/ \(harder\)$/, "")} (harder)`, target: c.kind === "number" ? Math.round((c.target ?? 1) * 1.25) : c.target, required: c.kind === "daily" ? undefined : c.required, rewardXp: c.rewardXp + 50 };
}

function WhatsNext({ c, onNext }: { c: Challenge; onNext: (from: Partial<Challenge>) => void }) {
  return (
    <div className="row wrap">
      <span className="small">What's next?</span>
      <button className="btn small" onClick={() => onNext(carry(c, false))}>
        ↻ Repeat it
      </button>
      <button className="btn small" onClick={() => onNext(carry(c, true))}>
        ⬆ Make it harder
      </button>
      <button className="btn primary small" onClick={() => onNext({})}>
        ＋ New one
      </button>
    </div>
  );
}

export function blankChallenge(today = todayStr(), from?: Partial<Challenge>): Challenge {
  const start = nextChallengeStart(today);
  return { id: uid(), u: 0, title: "", emoji: "🏁", why: "", plan: "", kind: "daily", start, end: addDays(start, 6), rewardXp: 150, required: 7, source: "time", tagIds: [], things: [], target: 20, ...from };
}

export default function Challenges() {
  const list = useList("challenges");
  const { data } = useStore();
  const [editing, setEditing] = useState<Challenge | null>(null);
  const today = todayStr();
  const current = activeChallenge(list, today);
  const closed = list.filter((c) => c.result).sort((a, b) => b.end.localeCompare(a.end));
  const streak = wonStreak(list);
  const won = closed.filter((c) => c.result === "won").length;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>🏁 Weekly Challenge</h1>
          <p className="muted">One challenge a week, Monday to Sunday. Win it, log it, level up.</p>
        </div>
        {streak > 0 && <span className="chip ok">🔥 {streak} week{streak === 1 ? "" : "s"} won in a row</span>}
      </header>

      {current ? (
        <ChallengeCard c={current} onEdit={() => setEditing(current)} />
      ) : (
        <section className="card wc-empty">
          {closed[0] && closed[0].completedAt && closed[0].completedAt >= addDays(today, -6) && (
            <div className="wc-last">
              <div className="small">
                {RESULT[closed[0].result!].icon} Last challenge: <b>{closed[0].title}</b> · {RESULT[closed[0].result!].label}
                {closed[0].lesson ? <span className="muted"> · “{closed[0].lesson}”</span> : null}
              </div>
              <WhatsNext c={closed[0]} onNext={(from) => setEditing(blankChallenge(today, from))} />
            </div>
          )}
          <h2>No challenge running</h2>
          <p className="muted small">Start one for {fmtD(nextChallengeStart(today))} → {fmtD(addDays(nextChallengeStart(today), 6))}.</p>
          <button className="btn primary" onClick={() => setEditing(blankChallenge(today))}>
            🏁 New challenge
          </button>
        </section>
      )}

      <div className="grid-2">
        <section className="card">
          <div className="card-head">
            <h2>📜 My challenge history</h2>
            {closed.length > 0 && (
              <span className="muted small">
                won {won} of {closed.length} · {Math.round((won / closed.length) * 100)}%
              </span>
            )}
          </div>
          {!closed.length && <p className="muted small">Finished challenges show up here with their result and completion date.</p>}
          <div className="wc-hist">
            {closed.map((c) => (
              <button key={c.id} className="wc-h" title={c.lesson || undefined} onClick={() => setEditing(c)}>
                <span className="wc-h-e">{RESULT[c.result!].icon}</span>
                <b>
                  {c.emoji} {c.title}
                </b>
                <span className="muted tiny">
                  {fmtDay(c.start, { day: "numeric", month: "short" })} → {fmtDay(c.end, { day: "numeric", month: "short" })}
                  {c.completedAt ? ` · done ${fmtDay(c.completedAt, { day: "numeric", month: "short" })}` : ""}
                </span>
                {c.result !== "missed" && <span className="muted tiny">{challengeProgress(c, data).label}</span>}
              </button>
            ))}
          </div>
        </section>
        <Ideas onUse={(title) => setEditing(blankChallenge(today, { title }))} />
      </div>

      {editing && <ChallengeEditor challenge={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

/** The big card for the running challenge (also handles the Sunday finish line). */
export function ChallengeCard({ c, onEdit }: { c: Challenge; onEdit: () => void }) {
  const { data, put } = useStore();
  const today = todayStr();
  const p = challengeProgress(c, data, today);
  const days = dateRange(c.start, c.end);
  const [finishing, setFinishing] = useState(false);

  const setDay = (d: string, v: "done" | "miss" | null) => {
    const next = { ...(c.days ?? {}) };
    if (v) next[d] = v;
    else delete next[d];
    put("challenges", { ...c, days: next });
    if (v === "done") celebrate("Challenge day done ✓", c.emoji || "🏁");
  };

  return (
    <section className="card wc-hero">
      <div className="row between wrap">
        <span className="wc-k">
          {p.status === "upcoming" ? "Next week" : "This week"} · {fmtD(c.start)} → {fmtD(c.end)}
        </span>
        <span className="row">
          {p.status === "active" && <span className="chip">⏳ {p.daysLeft} day{p.daysLeft === 1 ? "" : "s"} left</span>}
          {p.status === "upcoming" && <span className="chip">starts {fmtD(c.start)}</span>}
          <button className="btn ghost small" onClick={onEdit}>
            ✎
          </button>
        </span>
      </div>
      <h2 className="wc-title">
        {c.emoji} {c.title}
      </h2>
      <p className="muted small">
        {c.why && <>Why: {c.why} · </>}Reward: <b className="wc-xp">+{c.rewardXp} XP</b>
      </p>

      {c.kind === "daily" && (
        <div className="wc-days">
          {days.map((d) => {
            const v = c.days?.[d];
            const future = d > today;
            return (
              <button
                key={d}
                className={`wc-d ${v === "done" ? "ok" : v === "miss" ? "miss" : ""} ${d === today ? "today" : ""} ${future ? "fut" : ""}`}
                disabled={future}
                title={future ? undefined : "Tap to change"}
                onClick={() => setDay(d, v === "done" ? "miss" : v === "miss" ? null : "done")}
              >
                <span className="wc-dn">{fmtDay(d, { weekday: "short", day: "numeric" })}</span>
                <span className="wc-box">{v === "done" ? "✓" : v === "miss" ? "✕" : ""}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="wc-bar">
        <div style={{ width: `${p.frac * 100}%` }} />
      </div>
      <div className="row between wrap small" style={{ marginTop: 6 }}>
        <span>
          {p.label}
          {c.kind === "daily" && (c.required ?? days.length) < days.length && <span className="muted"> · {days.length - (c.required ?? days.length)} free pass</span>}
        </span>
        {p.status === "active" && c.kind === "daily" && (
          <span className="row">
            <button className="btn ghost small" onClick={() => setDay(today, "miss")}>
              ✕ Didn't do it today
            </button>
            <button className="btn primary small" onClick={() => setDay(today, "done")}>
              ✓ Done today
            </button>
          </span>
        )}
        {p.status === "active" && c.kind === "once" && (
          <button className={`btn small ${c.doneAt ? "" : "primary"}`} onClick={() => { put("challenges", { ...c, doneAt: c.doneAt ? undefined : today }); if (!c.doneAt) celebrate("Done! 🏁", c.emoji || "🏁"); }}>
            {c.doneAt ? `✓ Done ${fmtD(c.doneAt)} (undo)` : "✓ Mark it done"}
          </button>
        )}
        {p.status === "active" && c.kind === "number" && c.source === "manual" && (
          <AddAmount
            unit={c.unit}
            onAdd={(n) => {
              put("challenges", { ...c, manualValue: Math.max(0, (c.manualValue ?? 0) + n) });
              if (n > 0) celebrate(`+${n}${c.unit ? ` ${c.unit}` : ""}`, c.emoji || "🏁");
            }}
          />
        )}
        {p.status === "active" && c.kind === "number" && c.source !== "manual" && <span className="muted tiny">fills itself from your {c.source === "time" ? "calendar" : c.source === "workouts" ? "workouts" : "$ quests"}</span>}
      </div>
      {c.plan && <p className="muted small">🧭 My plan: “{c.plan}”</p>}

      {(p.status === "finish" || finishing) && <FinishLine c={c} suggested={suggestedResult(p)} onCancel={p.status === "finish" ? undefined : () => setFinishing(false)} />}
      {p.status === "active" && !finishing && (
        <button className="link-inline small" onClick={() => setFinishing(true)}>
          Finish early →
        </button>
      )}
    </section>
  );
}

function FinishLine({ c, suggested, onCancel }: { c: Challenge; suggested: "won" | "partly" | "missed"; onCancel?: () => void }) {
  const { put } = useStore();
  const [result, setResult] = useState<"won" | "partly" | "missed">(suggested);
  const [lesson, setLesson] = useState(c.lesson ?? "");
  const save = () => {
    put("challenges", { ...c, result, lesson: lesson.trim(), completedAt: todayStr() });
    celebrate(result === "won" ? `Challenge won! +${c.rewardXp} XP` : result === "partly" ? `Partly done · +${Math.round(c.rewardXp / 2)} XP` : "Logged. Next week is a fresh start.", result === "won" ? "🏆" : "🏁");
  };
  return (
    <div className="wc-finish">
      <h3>🏁 Finish line: how did it go?</h3>
      <div className="row wrap">
        {(Object.keys(RESULT) as (keyof typeof RESULT)[]).map((r) => (
          <button key={r} className={`btn small ${result === r ? "primary" : ""}`} onClick={() => setResult(r)}>
            {RESULT[r].icon} {RESULT[r].label}
          </button>
        ))}
      </div>
      <input placeholder="One line: what did I learn?" value={lesson} onChange={(e) => setLesson(e.target.value)} />
      <div className="row between wrap">
        <button className="btn primary" onClick={save}>
          Save result (completion date: {fmtD(todayStr())})
        </button>
        {onCancel && (
          <button className="btn ghost small" onClick={onCancel}>
            Not yet, keep going
          </button>
        )}
      </div>
    </div>
  );
}

/** Quick add: +1 / +5 / +10 / +20, or type any amount (e.g. 100 emails sent today). */
function AddAmount({ unit, onAdd }: { unit?: string; onAdd: (n: number) => void }) {
  const [v, setV] = useState("");
  const n = Math.round(Number(v));
  const ok = v.trim() !== "" && Number.isFinite(n) && n !== 0;
  const submit = () => {
    if (!ok) return;
    onAdd(n);
    setV("");
  };
  return (
    <span className="wc-add">
      {[1, 5, 10, 20].map((k) => (
        <button key={k} className="btn small" onClick={() => onAdd(k)}>
          +{k}
        </button>
      ))}
      <input type="number" inputMode="numeric" placeholder="any number" title={`Add any number of ${unit || "items"}`} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      <button className="btn primary small" disabled={!ok} onClick={submit}>
        Add
      </button>
      <button className="btn ghost small" title="Undo 1" onClick={() => onAdd(-1)}>
        −1
      </button>
    </span>
  );
}

function Ideas({ onUse }: { onUse: (title: string) => void }) {
  const { prefs, setPrefs } = useStore();
  const ideas = prefs.challengeIdeas ?? [];
  const [text, setText] = useState("");
  const add = () => {
    if (!text.trim()) return;
    setPrefs({ challengeIdeas: [...ideas, text.trim()] });
    setText("");
  };
  return (
    <section className="card">
      <h2>💡 Challenge ideas</h2>
      <p className="muted small">Save ideas during the week; pick one on Monday.</p>
      <div className="row">
        <input className="grow" placeholder="e.g. Cold shower every morning" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
        <button className="btn small" disabled={!text.trim()} onClick={add}>
          Add
        </button>
      </div>
      <ul className="list">
        {ideas.map((t, i) => (
          <li key={i} className="row between">
            <span>{t}</span>
            <span className="row">
              <button className="btn small primary" onClick={() => { onUse(t); setPrefs({ challengeIdeas: ideas.filter((_, j) => j !== i) }); }}>
                Use
              </button>
              <button className="btn ghost small" onClick={() => setPrefs({ challengeIdeas: ideas.filter((_, j) => j !== i) })}>
                ✕
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ChallengeEditor({ challenge, onClose }: { challenge: Challenge; onClose: () => void }) {
  const { put, del, data } = useStore();
  const tags = useList("tags").filter((t) => !t.archived);
  const entries = useList("entries");
  const things = [...new Set(entries.map((e) => e.project?.trim()).filter((x): x is string => !!x))].slice(0, 30);
  const [c, setC] = useState(challenge);
  const isNew = !data.challenges?.[challenge.id] || data.challenges[challenge.id].del;
  const len = c.start && c.end && c.end >= c.start ? dateRange(c.start, c.end).length : 0;
  const num = (v: string, d: number) => (v === "" || !Number.isFinite(Number(v)) ? d : Number(v));
  const toggle = (arr: string[] | undefined, v: string) => ((arr ?? []).includes(v) ? (arr ?? []).filter((x) => x !== v) : [...(arr ?? []), v]);
  const valid = c.title.trim() && len > 0 && (c.kind !== "number" || ((c.target ?? 0) > 0 && (c.source !== "time" || (c.tagIds?.length ?? 0) + (c.things?.length ?? 0) > 0)));

  return (
    <Modal title={isNew ? "🏁 New weekly challenge" : "Edit challenge"} onClose={onClose}>
      <div className="row">
        <input className="emoji-input" title="Paste or type any emoji" value={c.emoji} onChange={(e) => setC({ ...c, emoji: lastEmoji(e.target.value) })} />
        <input className="grow" autoFocus placeholder="Challenge, e.g. No phone in bed, 7 nights" value={c.title} onChange={(e) => setC({ ...c, title: e.target.value })} />
        <EmojiPaste onPick={(emoji) => setC({ ...c, emoji })} />
      </div>
      <label>
        How is it counted?
        <div className="wc-kinds">
          {KINDS.map((k) => (
            <button key={k.id} type="button" className={`wc-kind ${c.kind === k.id ? "on" : ""}`} onClick={() => setC({ ...c, kind: k.id })}>
              <b>
                {k.icon} {k.name}
              </b>
              <span className="muted tiny">{k.desc}</span>
            </button>
          ))}
        </div>
      </label>

      {c.kind === "daily" && (
        <label>
          Days needed to win
          <div className="row wrap">
            <button type="button" className={`btn small ${(c.required ?? len) >= len ? "primary" : ""}`} onClick={() => setC({ ...c, required: len })}>
              All {len}
            </button>
            <button type="button" className={`btn small ${(c.required ?? len) === len - 1 ? "primary" : ""}`} onClick={() => setC({ ...c, required: Math.max(1, len - 1) })}>
              {len - 1} (one free pass)
            </button>
          </div>
        </label>
      )}

      {c.kind === "number" && (
        <>
          <label>
            Counts automatically from
            <select value={c.source ?? "time"} onChange={(e) => setC({ ...c, source: e.target.value as Challenge["source"] })}>
              <option value="time">Time in my calendar (hours on tags / Things)</option>
              <option value="workouts">Workouts (days I trained)</option>
              <option value="money">Money logged in my $ quests</option>
              <option value="manual">I count it myself (+1 button)</option>
            </select>
          </label>
          {c.source === "time" && (
            <div className="link-sources">
              <div className="muted small">Count time on:</div>
              <div className="chip-row">
                {tags.map((t) => (
                  <button key={t.id} type="button" className={`mini-chip ${c.tagIds?.includes(t.id) ? "on" : ""}`} onClick={() => setC({ ...c, tagIds: toggle(c.tagIds, t.id) })}>
                    {c.tagIds?.includes(t.id) ? "✓ " : ""}
                    {t.emoji} {t.name}
                  </button>
                ))}
              </div>
              {things.length > 0 && (
                <div className="chip-row">
                  {things.map((p) => (
                    <button key={p} type="button" className={`mini-chip ${c.things?.includes(p) ? "on" : ""}`} onClick={() => setC({ ...c, things: toggle(c.things, p) })}>
                      {c.things?.includes(p) ? "✓ " : ""}
                      {p}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="row wrap">
            <label>
              Target {c.source === "time" ? "(hours)" : c.source === "workouts" ? "(workouts)" : c.source === "money" ? "($)" : ""}
              <input type="number" min={1} value={c.target ?? ""} onChange={(e) => setC({ ...c, target: num(e.target.value, 0) })} style={{ width: 120 }} />
            </label>
            {c.source === "manual" && (
              <label>
                Unit
                <input placeholder="pages, calls…" value={c.unit ?? ""} onChange={(e) => setC({ ...c, unit: e.target.value })} style={{ width: 140 }} />
              </label>
            )}
          </div>
        </>
      )}

      <div className="row wrap">
        <label>
          Start
          <input type="date" value={c.start} onChange={(e) => e.target.value && setC({ ...c, start: e.target.value, end: e.target.value > c.end ? addDays(e.target.value, 6) : c.end })} />
        </label>
        <label>
          Ends (completion date)
          <input type="date" value={c.end} onChange={(e) => e.target.value && setC({ ...c, end: e.target.value })} />
        </label>
        <label>
          Reward (XP)
          <input type="number" min={0} step={10} value={c.rewardXp} onChange={(e) => setC({ ...c, rewardXp: num(e.target.value, 0) })} style={{ width: 110 }} />
        </label>
      </div>
      <label>
        Why it matters (optional)
        <input placeholder="e.g. Sleep 7h+, stop late-night scrolling" value={c.why} onChange={(e) => setC({ ...c, why: e.target.value })} />
      </label>
      <label>
        My plan: when / where (optional)
        <input placeholder="e.g. At 23:00 the phone charges in the kitchen" value={c.plan} onChange={(e) => setC({ ...c, plan: e.target.value })} />
      </label>
      {c.result && (
        <label>
          Result
          <div className="row wrap">
            {(Object.keys(RESULT) as (keyof typeof RESULT)[]).map((r) => (
              <button key={r} type="button" className={`btn small ${c.result === r ? "primary" : ""}`} onClick={() => setC({ ...c, result: r })}>
                {RESULT[r].icon} {RESULT[r].label}
              </button>
            ))}
            <button type="button" className="btn ghost small" onClick={() => setC({ ...c, result: undefined, completedAt: undefined })}>
              Reopen
            </button>
          </div>
          <input placeholder="What did I learn?" value={c.lesson ?? ""} onChange={(e) => setC({ ...c, lesson: e.target.value })} />
        </label>
      )}
      <div className="row between">
        <button className="btn primary" disabled={!valid} onClick={() => { put("challenges", { ...c, title: c.title.trim(), required: c.kind === "daily" ? Math.min(c.required ?? len, len) : c.required }); if (isNew) celebrate("Challenge on. Let's go!", c.emoji || "🏁"); onClose(); }}>
          {isNew ? "🏁 Start challenge" : "Save"}
        </button>
        {!isNew && (
          <button className="btn ghost danger" onClick={() => { if (confirm("Delete this challenge?")) { del("challenges", c.id); onClose(); } }}>
            Delete
          </button>
        )}
      </div>
    </Modal>
  );
}

/** Small strip for the dashboard: today's challenge with one-tap ✓. */
export function ChallengeStrip({ go }: { go: () => void }) {
  const list = useList("challenges");
  const { data, put } = useStore();
  const today = todayStr();
  const c = activeChallenge(list, today);
  if (!c) return null;
  const p = challengeProgress(c, data, today);
  const days = dateRange(c.start, c.end);
  const v = c.days?.[today];
  return (
    <section className="card wc-strip">
      <button className="wc-strip-main" onClick={go}>
        <b>
          🏁 {c.emoji !== "🏁" ? `${c.emoji} ` : ""}
          {c.title}
        </b>
        <span className="muted small">
          {" "}
          · {p.status === "upcoming" ? `starts ${fmtD(c.start)}` : p.status === "finish" ? "finish line: how did it go? →" : p.label}
        </span>
      </button>
      {c.kind === "daily" && p.status !== "upcoming" && (
        <span className="wc-dots">
          {days.map((d) => (
            <i key={d} className={c.days?.[d] === "done" ? "ok" : c.days?.[d] === "miss" ? "miss" : d === today ? "today" : ""} />
          ))}
        </span>
      )}
      {c.kind !== "daily" && p.status === "active" && (
        <span className="wc-mini-bar">
          <span style={{ width: `${p.frac * 100}%` }} />
        </span>
      )}
      {c.kind === "daily" && p.status === "active" && (
        <button className={`btn small ${v === "done" ? "" : "primary"}`} onClick={() => { const next = { ...(c.days ?? {}) }; if (v === "done") delete next[today]; else next[today] = "done"; put("challenges", { ...c, days: next }); if (v !== "done") celebrate("Challenge day done ✓", c.emoji || "🏁"); }}>
          {v === "done" ? "✓ Done today" : "✓ Done today?"}
        </button>
      )}
    </section>
  );
}
