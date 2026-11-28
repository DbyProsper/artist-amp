import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/FirebaseAuthContext";
import {
  actFloorRun,
  getFloorRun,
  startFloorRun,
  saveGamePreferences,
  type FloorRun,
  type GameProfile,
} from "@/lib/games/gameApi";
import {
  FLOORS,
  FLOOR_RULESET,
  responseLength,
  type PadPress,
} from "@/lib/games/floorEngine";
import { FloorAudio } from "@/lib/games/floorAudio";
import "./oneMoreFloor.css";

type Phase =
  | "loading"
  | "ready"
  | "listen"
  | "count"
  | "respond"
  | "paused"
  | "decision"
  | "saving"
  | "result";
type Attempt = {
  sessionId: string;
  revision: number;
  presses: PadPress[];
  elapsed: number;
  responding: boolean;
};
type Timeline = {
  listen: number;
  count: number;
  response: number;
  end: number;
  preview: boolean;
  elapsed: number;
};
export function OneMoreFloor({
  profile,
  onExit,
  onVerified,
}: {
  profile: GameProfile;
  onExit: () => void;
  onVerified: (p: GameProfile, g: any[]) => void;
}) {
  const { user } = useAuth();
  const key = `musicinsta:floor:${user?.uid || "guest"}`;
  const [run, setRun] = useState<FloorRun | null>(null);
  const runRef = useRef(run);
  runRef.current = run;
  const [phase, setPhase] = useState<Phase>("loading");
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const [message, setMessage] = useState("Loading your tower…");
  const [flash, setFlash] = useState(-1);
  const [beat, setBeat] = useState(0);
  const [clockMs, setClockMs] = useState(0);
  const [progress, setProgress] = useState(0);
  const [tapFeedback, setTapFeedback] = useState("");
  const [muted, setMuted] = useState(
    () => localStorage.getItem("floor:mute") === "true",
  );
  const [offset, setOffset] = useState(
    profile.preferences?.pianoInputOffset || 0,
  );
  const audio = useRef<FloorAudio>();
  const timeline = useRef<Timeline>();
  const presses = useRef<PadPress[]>([]);
  const savedAttempt = useRef<Attempt>();
  const pending = useRef<Record<string, unknown>>();
  const busy = useRef(false);
  const mounted = useRef(true);
  const held = useRef(new Set<number>());
  const offsetRef = useRef(offset);
  offsetRef.current = offset;
  const muteRef = useRef(muted);
  muteRef.current = muted;
  const [retry, setRetry] = useState(false);
  function apply(r: FloorRun) {
    setRun(r);
    runRef.current = r;
    timeline.current = undefined;
    held.current.clear();
    setFlash(-1);
    setProgress(0);
    setTapFeedback("");
    if (r.phase === "committed") {
      setPhase("ready");
      setMessage("Listen. Watch. Tap it back.");
    } else if (r.phase === "offer") {
      setPhase("decision");
      audio.current?.setLayers(r.cleared);
      audio.current?.lift();
      setMessage(`Floor ${r.floor} cleared`);
      localStorage.removeItem(key + ":attempt");
    } else {
      setPhase("result");
      audio.current?.setLayers(r.banked ? r.cleared : 0);
      if (r.banked) audio.current?.resolve();
      setMessage(
        r.banked
          ? `Banked ${r.banked} run points`
          : `${r.feedback} · ${r.lost} unbanked points lost`,
      );
      if (r.award) onVerified(r.award.profile, r.award.milestones);
      localStorage.removeItem(key + ":attempt");
    }
  }
  useEffect(() => {
    mounted.current = true;
    window.scrollTo(0, 0);
    let alive = true;
    try {
      pending.current =
        JSON.parse(localStorage.getItem(key + ":pending") || "null") ||
        undefined;
      savedAttempt.current =
        JSON.parse(localStorage.getItem(key + ":attempt") || "null") ||
        undefined;
    } catch {}
    getFloorRun()
      .then((r) => {
        if (alive) {
          apply(r);
          if (pending.current) {
            if (
              pending.current.sessionId === r.sessionId &&
              r.revision > Number(pending.current.expectedRevision)
            ) {
              pending.current = undefined;
              localStorage.removeItem(key + ":pending");
            } else {
              setRetry(true);
              setPhase("saving");
              setMessage(
                "A saved decision is pending. Retry saving to recover it.",
              );
            }
          }
        }
      })
      .catch(() => {
        if (alive) {
          setPhase("ready");
          setMessage(
            "Enter the tower. Bank your score before risking another floor.",
          );
        }
      });
    return () => {
      mounted.current = false;
      alive = false;
      audio.current?.stop();
    };
  }, [key]);
  async function action(
    kind: "bank" | "climb" | "reply",
    inputs: PadPress[] = [],
  ) {
    const r = runRef.current;
    if (!r || busy.current) return;
    const payload = pending.current || {
      sessionId: r.sessionId,
      expectedRevision: r.revision,
      rulesetVersion: FLOOR_RULESET,
      requestId: crypto.randomUUID(),
      action: kind,
      presses: inputs,
    };
    pending.current = payload;
    localStorage.setItem(key + ":pending", JSON.stringify(payload));
    busy.current = true;
    setPhase("saving");
    setMessage("Saving…");
    setRetry(false);
    try {
      const next = await actFloorRun(payload);
      pending.current = undefined;
      localStorage.removeItem(key + ":pending");
      if (!mounted.current) return;
      apply(next);
      if (payload.action === "climb" && next.phase === "committed")
        await begin(next);
    } catch {
      try {
        const latest = await getFloorRun();
        if (
          latest.sessionId === r.sessionId &&
          latest.revision > Number(payload.expectedRevision)
        ) {
          pending.current = undefined;
          localStorage.removeItem(key + ":pending");
          if (!mounted.current) return;
          apply(latest);
          if (payload.action === "climb" && latest.phase === "committed")
            await begin(latest);
        } else {
          setRetry(true);
          setMessage(
            "Connection interrupted. Your decision is preserved. Retry saving.",
          );
        }
      } catch {
        setRetry(true);
        setMessage(
          "Saving is pending. Reconnect and retry; your run is preserved.",
        );
      }
    } finally {
      busy.current = false;
    }
  }
  async function enter() {
    if (busy.current) return;
    busy.current = true;
    setPhase("loading");
    setMessage("Opening the elevator…");
    try {
      const r = await startFloorRun();
      if (!mounted.current) return;
      savedAttempt.current = undefined;
      apply(r);
      if (r.phase === "committed") await begin(r);
    } catch {
      setPhase("ready");
      setMessage("Sign in or reconnect to enter the tower.");
    } finally {
      busy.current = false;
    }
  }
  async function begin(r: FloorRun, preview = false, resume?: Attempt) {
    const old = audio.current;
    if (old && phaseRef.current === "paused") old.stop();
    const a = old && phaseRef.current !== "paused" ? old : new FloorAudio();
    audio.current = a;
    a.mute(muteRef.current);
    a.setLayers(r.cleared);
    await a.start();
    if (!mounted.current) {
      a.stop();
      return;
    }
    held.current.clear();
    setFlash(-1);
    setProgress(0);
    const floor = preview ? r.floor + 1 : r.floor;
    const chart = FLOORS[floor - 1];
    if (!chart) return;
    const now = a.context.currentTime + 0.15;
    const responding = !!resume?.responding;
    const elapsed = responding ? resume!.elapsed : 0;
    presses.current = responding ? [...resume!.presses] : [];
    const listen = now,
      count = responding ? now : now + responseLength(floor) / 1000,
      response = count + 2.4;
    timeline.current = {
      listen,
      count,
      response: response - elapsed / 1000,
      end: response + (responseLength(floor) - elapsed) / 1000,
      preview,
      elapsed,
    };
    if (!responding)
      chart.beats.forEach((b, i) => a.cue(chart.pads[i], listen + b * 0.6));
    if (!preview) for (let i = 0; i < 4; i++) a.count(count + i * 0.6);
    setPhase(responding ? "count" : "listen");
    setMessage(
      preview
        ? `Preview floor ${floor} — free, no commitment`
        : "Listen. Watch. Tap it back.",
    );
  }
  function storeAttempt() {
    const r = runRef.current,
      t = timeline.current,
      a = audio.current;
    if (!r || !t || !a || t.preview) return;
    const responding =
      t.elapsed > 0 ||
      presses.current.length > 0 ||
      phaseRef.current === "respond";
    const attempt = {
      sessionId: r.sessionId,
      revision: r.revision,
      presses: [...presses.current],
      elapsed: responding
        ? phaseRef.current === "respond"
          ? Math.max(
              t.elapsed,
              Math.round((a.context.currentTime - t.response) * 1000),
            )
          : t.elapsed
        : 0,
      responding,
    };
    savedAttempt.current = attempt;
    localStorage.setItem(key + ":attempt", JSON.stringify(attempt));
  }
  useEffect(() => {
    const id = window.setInterval(() => {
      const a = audio.current,
        t = timeline.current,
        r = runRef.current;
      if (!a || !t || !r || phaseRef.current === "paused" || document.hidden)
        return;
      const now = a.context.currentTime;
      const floor = t.preview ? r.floor + 1 : r.floor;
      const chart = FLOORS[floor - 1];
      if (t.preview && now >= t.count) {
        timeline.current = undefined;
        setFlash(-1);
        setPhase("decision");
        setMessage(`Floor ${r.floor} cleared`);
        return;
      }
      if (now < t.count) {
        setClockMs(Math.max(0, Math.round((now - t.listen) * 1000)));
        setPhase("listen");
        const ms = (now - t.listen) * 1000;
        setFlash(
          chart.beats.findIndex((b) => ms >= b * 600 && ms < b * 600 + 180) >= 0
            ? chart.pads[
                chart.beats.findIndex(
                  (b) => ms >= b * 600 && ms < b * 600 + 180,
                )
              ]
            : -1,
        );
      } else if (now < t.response + t.elapsed / 1000) {
        setClockMs(Math.max(0, Math.round((now - t.count) * 1000)));
        setPhase("count");
        setFlash(-1);
        setBeat(Math.min(4, Math.floor((now - t.count) / 0.6) + 1));
        setMessage("Count in — get ready");
      } else if (now < t.end) {
        setClockMs(Math.max(0, Math.round((now - t.response) * 1000)));
        setPhase("respond");
        setMessage("Your turn — tap it back");
        setBeat(Math.floor((now - t.response) / 0.6) + 1);
        storeAttempt();
      } else {
        timeline.current = undefined;
        setFlash(-1);
        void action("reply", [...presses.current]);
      }
    }, 20);
    const visibility = () => {
      if (document.hidden) {
        storeAttempt();
        void audio.current?.suspend();
        if (timeline.current?.preview) {
          timeline.current = undefined;
          setFlash(-1);
          setPhase("decision");
          setMessage(`Floor ${runRef.current?.floor} cleared`);
        } else if (timeline.current) {
          setPhase("paused");
          phaseRef.current = "paused";
          held.current.clear();
          setMessage("Paused safely. Resume with a fresh count-in.");
        }
      } else if (!timeline.current) void audio.current?.resume();
    };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  function tap(pad: number) {
    const a = audio.current,
      t = timeline.current;
    if (
      !a ||
      !t ||
      t.preview ||
      phaseRef.current === "paused" ||
      a.context.currentTime < t.response + t.elapsed / 1000 ||
      a.context.currentTime >= t.end ||
      held.current.has(pad)
    )
      return;
    held.current.add(pad);
    const at =
      Math.round((a.context.currentTime - t.response) * 1000) +
      offsetRef.current;
    presses.current.push({ pad, at });
    const c = FLOORS[runRef.current!.floor - 1],
      index = presses.current.length - 1,
      delta = at - (c.beats[index] ?? 0) * 600;
    setTapFeedback(
      index >= c.pads.length
        ? "Extra tap"
        : pad !== c.pads[index]
          ? "Wrong pad"
          : delta < -140
            ? "Early"
            : delta > 140
              ? "Late"
              : `On beat · ${delta > 0 ? "+" : ""}${delta} ms`,
    );
    setProgress(presses.current.length);
    setFlash(pad);
    a.cue(pad, a.context.currentTime + 0.005);
    storeAttempt();
  }
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (
        !["f", "j"].includes(e.key.toLowerCase()) ||
        e.repeat ||
        ["INPUT", "SELECT", "TEXTAREA"].includes(
          (e.target as HTMLElement)?.tagName,
        )
      )
        return;
      e.preventDefault();
      tap(e.key.toLowerCase() === "f" ? 0 : 1);
    };
    const up = (e: KeyboardEvent) => {
      if (["f", "j"].includes(e.key.toLowerCase())) {
        held.current.delete(e.key.toLowerCase() === "f" ? 0 : 1);
        setFlash(-1);
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);
  const floor = run?.floor || 1,
    cleared = run?.cleared || 0,
    total = run?.unbanked || 0;
  const chart = FLOORS[(timeline.current?.preview ? floor + 1 : floor) - 1];
  const locked = [
    "loading",
    "saving",
    "listen",
    "count",
    "respond",
    "paused",
  ].includes(phase);
  const completed = phase === "result";
  return (
    <main className="floor-game min-h-screen pb-28">
      <header className="floor-header">
        <Button
          variant="ghost"
          onClick={() => {
            storeAttempt();
            onExit();
          }}
        >
          ← Games
        </Button>
        <div className="flex items-center gap-2">
          <img
            src="/musicinsta-universe-logo-v2.png"
            alt="MusicInsta"
            className="h-11 w-14 object-contain"
          />
          <b>One More Floor</b>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            setMuted((v) => {
              localStorage.setItem("floor:mute", String(!v));
              audio.current?.mute(!v);
              return !v;
            });
          }}
        >
          {muted ? "Sound off" : "Sound on"}
        </Button>
      </header>
      <div className="floor-layout">
        <section className="floor-elevator">
          <div
            className="floor-mobile-indicator"
            aria-label={`Floor ${floor} of 8`}
          >
            {FLOORS.map((_, i) => (
              <span key={i} className={i + 1 === floor ? "active" : ""}>
                {i + 1}
              </span>
            ))}
          </div>
          <div className="floor-marquee">
            <span>
              {phase === "decision"
                ? `FLOOR ${floor} CLEARED`
                : completed
                  ? run?.banked
                    ? "SCORE BANKED"
                    : "RUN ENDED"
                  : `FLOOR ${floor} · ${chart.name}`}
            </span>
          </div>
          <div className="floor-room">
            <div className="floor-room-lights" />
            <div className="floor-studio">
              <div className="floor-halo" />
              <img
                src="/musicinsta-universe-logo-v2.png"
                alt=""
                className="floor-room-logo"
              />
              <div className="floor-speaker left" />
              <div className="floor-speaker right" />
              <div className="floor-desk">
                <span>▥ ▥ ▥ ▥ ▥ ▥</span>
                <div className="floor-keys" />
              </div>
              <p className="floor-layer">
                {phase === "result" && !run?.banked
                  ? "Arrangement quiet · Your banked rewards are safe"
                  : cleared
                    ? `${cleared} layers playing · ${FLOORS[cleared - 1].layer}`
                    : "After Hours Ascent · Original MusicInsta composition"}
              </p>
            </div>
          </div>
          <div className="floor-score">
            <strong>{completed ? run?.banked || 0 : total}</strong>
            <span>{completed ? "BANKED RUN SCORE" : "UNBANKED"}</span>
          </div>
          <div className="floor-status" role="status" aria-live="polite">
            <strong>{message}</strong>
            {phase === "count" && <b className="floor-count">{beat}</b>}
            {phase === "respond" && (
              <span>
                Beat {beat} · {progress} taps
              </span>
            )}
          </div>
          {(phase === "listen" || phase === "count" || phase === "respond") && (
            <div
              className="floor-sequence"
              aria-label={
                phase === "respond" ? "Response in progress" : "Phrase preview"
              }
            >
              {chart.pads.map((p, i) => (
                <span
                  key={i}
                  className={i < progress && phase === "respond" ? "done" : ""}
                >
                  {phase === "respond" ? "•" : p ? "○" : "△"}
                </span>
              ))}
            </div>
          )}
          {["listen", "count", "respond"].includes(phase) && (
            <progress
              aria-label={
                phase === "count" ? "Count-in timing" : "Phrase timing"
              }
              value={clockMs}
              max={
                phase === "count"
                  ? 2400
                  : responseLength(
                      timeline.current?.preview ? floor + 1 : floor,
                    )
              }
              className="floor-timing"
            />
          )}
          <div className="floor-pads">
            {[0, 1].map((p) => (
              <button
                key={p}
                aria-label={
                  p ? "Pink circle pad, J key" : "Violet triangle pad, F key"
                }
                aria-disabled={phase !== "respond"}
                aria-pressed={flash === p}
                className={`floor-pad pad-${p} ${flash === p ? "lit" : ""}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  tap(p);
                }}
                onPointerUp={() => {
                  held.current.delete(p);
                  setFlash(-1);
                }}
                onPointerCancel={() => {
                  held.current.delete(p);
                  setFlash(-1);
                }}
              >
                <span>{p ? "○" : "△"}</span>
                <small>{p ? "J · Circle" : "F · Triangle"}</small>
              </button>
            ))}
          </div>
          {!!tapFeedback && (
            <p className="floor-risk" aria-live="polite">
              {tapFeedback}
            </p>
          )}
          {(phase === "result" || phase === "decision") &&
            presses.current.length > 0 && (
              <details className="floor-help">
                <summary>Your phrase timing</summary>
                <p>
                  {presses.current
                    .map((p) => `${p.pad ? "○" : "△"} ${p.at}ms`)
                    .join(" · ")}
                </p>
              </details>
            )}
          {phase === "decision" && (
            <>
              <div className="floor-decisions">
                <button
                  className="floor-bank"
                  disabled={busy.current}
                  onClick={() => void action("bank")}
                >
                  Bank & Exit <b>◉ {total}</b>
                </button>
                <button
                  className="floor-climb"
                  disabled={busy.current}
                  onClick={() => void action("climb")}
                >
                  One More Floor <b>◉ +{FLOORS[floor].payout}</b>
                </button>
              </div>
              <button
                className="floor-preview"
                onClick={() => run && void begin(run, true)}
              >
                ▶ Preview floor {floor + 1} <span>▂▅▇▃▆▂▅▇▃▅</span>
              </button>
              <p className="floor-risk">
                Bank to keep {total}. Miss the next phrase and lose {total}.
              </p>
            </>
          )}
          {phase === "ready" && (
            <Button
              size="lg"
              className="w-full bg-pink-600"
              onClick={() => {
                if (!run || run.phase === "settled") void enter();
                else {
                  const saved = savedAttempt.current;
                  void begin(
                    run,
                    false,
                    saved?.sessionId === run.sessionId &&
                      saved.revision === run.revision
                      ? saved
                      : undefined,
                  );
                }
              }}
            >
              {run?.phase === "committed"
                ? "Listen & play committed floor"
                : "Enter tower · Floor 1"}
            </Button>
          )}
          {phase === "paused" && (
            <Button
              className="w-full"
              onClick={() =>
                run && void begin(run, false, savedAttempt.current)
              }
            >
              Resume with count-in
            </Button>
          )}
          {retry && (
            <Button className="w-full" onClick={() => void action("reply")}>
              Retry saving / recover run
            </Button>
          )}
          {completed && (
            <div className="floor-result">
              <p>
                Floor reached: {floor} · Highest cleared: {cleared}
              </p>
              <p>
                {run?.banked
                  ? `${run.award?.pointsAwarded || 0} MusicInsta profile points awarded. Run score and promotional credits are separate.`
                  : `${run?.lost || 0} lost from this run. Previously banked rewards are safe.`}
              </p>
              {floor === 8 && !!run?.banked && (
                <strong>ROOFTOP FINALE · All eight layers unlocked</strong>
              )}
              <Button onClick={() => void enter()}>Try again</Button>{" "}
              <Button variant="outline" onClick={onExit}>
                Back to Games
              </Button>
            </div>
          )}
          <details className="floor-help">
            <summary>How to play & timing calibration</summary>
            <p>
              Listen and watch, wait for the four-count, then repeat with F and
              J or the two pads. Each note allows ±140 ms. Wrong pads, extra
              taps and missed beats end the run. Holds do not repeat. Previews
              are free.
            </p>
            <label>
              Input calibration: {offset} ms
              <input
                aria-label="Rhythm input offset"
                type="range"
                min="-150"
                max="150"
                step="5"
                value={offset}
                disabled={locked}
                onChange={(e) => setOffset(Number(e.target.value))}
                onPointerUp={() =>
                  void saveGamePreferences({ pianoInputOffset: offset }).catch(
                    () => {},
                  )
                }
              />
            </label>
            <p>
              Positive offset compensates for delayed headphones. Bank only at
              open elevator doors; a committed floor cannot be banked.
            </p>
          </details>
        </section>
        <aside className="floor-tower" aria-label="Musical tower progress">
          <div className="floor-planet" />
          <h2>THE AFTER HOURS TOWER</h2>
          <div className="tower-levels">
            <div
              className="tower-lift"
              aria-hidden="true"
              style={{ top: `${(8 - floor) * 75 + 8}px` }}
            >
              ♪
            </div>
            {[...FLOORS].reverse().map((f, i) => {
              const n = 8 - i;
              return (
                <div
                  className={`tower-storey ${n === floor ? "current" : ""} ${n <= cleared ? "cleared" : ""}`}
                  key={n}
                >
                  <span className="tower-instrument">
                    {["♩", "♬", "𝄢", "▥", "♮", "♫", "♩", "♬"][n - 1]}
                  </span>
                  <div>
                    <b>{f.name}</b>
                    <small>{f.layer}</small>
                  </div>
                  <strong>{n}</strong>
                </div>
              );
            })}
          </div>
          <p>Rooftop finale · Auto-bank on floor 8</p>
        </aside>
      </div>
    </main>
  );
}
