import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/FirebaseAuthContext";
import {
  createGameSession,
  submitGameResult,
  type GameProfile,
} from "@/lib/games/gameApi";
import {
  whackChart,
  replayWhack,
  WHACK_KEYS,
  WHACK_DURATION,
  WHACK_RULESET,
  WHACK_TARGET_COUNT,
  WHACK_TIMING,
  WHACK_SECTIONS,
  type MolePress,
  type MoleTarget,
} from "@/lib/games/whackEngine";
import { WhackAudio } from "@/lib/games/whackAudio";
import "./whackAMole.css";

type Summary = {
  score: number;
  hits: number;
  perfects: number;
  bestStreak: number;
  misses: number;
  streak: number;
};
type Phase =
  | "ready"
  | "loading"
  | "count-in"
  | "playing"
  | "paused"
  | "resuming"
  | "results";
type Pending = { payload: Record<string, unknown>; summary: Summary };
type ActiveRound = {
  rulesetVersion: string;
  sessionId: string;
  seed: string;
  position: number;
  offset: number;
  presses: MolePress[];
};
const EMPTY: Summary = {
  score: 0,
  hits: 0,
  perfects: 0,
  bestStreak: 0,
  misses: 0,
  streak: 0,
};
const CHANNELS = ["Kick", "Clap", "Rim", "Hat", "Bass", "Synth"];
export function WhackAMole({
  profile,
  onExit,
  onVerified,
}: {
  profile: GameProfile;
  onExit: () => void;
  onVerified: (
    p: GameProfile,
    g: Array<{ points: number; kind: string; amount: number }>,
  ) => void;
}) {
  const { user } = useAuth();
  const storageKey = `musicinsta:whack:pending:${user?.uid || "guest"}`;
  const [phase, setPhase] = useState<Phase>("ready");
  const [hud, setHud] = useState<Summary>(EMPTY);
  const hudRef = useRef(hud);
  hudRef.current = hud;
  const [position, setPosition] = useState(-2000);
  const [count, setCount] = useState(1);
  const [chart, setChart] = useState<MoleTarget[]>([]);
  const chartRef = useRef(chart);
  chartRef.current = chart;
  const [feedback, setFeedback] = useState(
    "Tap the gold mic. Hit the beat for a Perfect.",
  );
  const feedbackUntil = useRef(-1);
  const [feedbackKind, setFeedbackKind] = useState("");
  const [lastSocket, setLastSocket] = useState(-1);
  const [muted, setMuted] = useState(
    () => localStorage.getItem("whack:muted") === "true",
  );
  const [musicVolume, setMusicVolume] = useState(
    profile.preferences?.pianoMusicVolume ?? 0.72,
  );
  const [effectVolume, setEffectVolume] = useState(
    profile.preferences?.pianoEffectsVolume ?? 0.7,
  );
  const [offset, setOffset] = useState(
    profile.preferences?.pianoInputOffset ?? 0,
  );
  const prefs = useRef({ muted, musicVolume, effectVolume, offset });
  prefs.current = { muted, musicVolume, effectVolume, offset };
  const [saveStatus, setSaveStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const pendingRef = useRef<Pending | null>(null);
  const saveBusy = useRef(false);
  const audio = useRef<WhackAudio>();
  const running = useRef(false);
  const mounted = useRef(true);
  const presses = useRef<MolePress[]>([]);
  const held = useRef(new Set<string>());
  const session = useRef("");
  const seed = useRef("");
  const activeRecord = useRef<ActiveRound>();
  const initBusy = useRef(false);
  function persistActive() {
    if (!running.current || !session.current) return;
    const at = audio.current?.position() ?? activeRecord.current?.position;
    if (at === undefined || at >= WHACK_DURATION) return;
    const record = {
      rulesetVersion: WHACK_RULESET,
      sessionId: session.current,
      seed: seed.current,
      position: at,
      offset: prefs.current.offset,
      presses: [...presses.current],
    };
    activeRecord.current = record;
    try {
      localStorage.setItem(storageKey + ":active", JSON.stringify(record));
    } catch {}
  }
  useEffect(() => {
    window.scrollTo(0, 0);
    mounted.current = true;
    pendingRef.current = null;
    setPending(null);
    try {
      const saved = JSON.parse(
        localStorage.getItem(storageKey) || "null",
      ) as Pending | null;
      if (saved?.payload?.game === "whack-a-mole") {
        pendingRef.current = saved;
        setPending(saved);
        setHud(saved.summary);
        setPhase("results");
        setPosition(WHACK_DURATION);
        setSaveStatus(
          "Finished round preserved. Retry saving this ranked result.",
        );
      } else {
        const active = JSON.parse(
          localStorage.getItem(storageKey + ":active") || "null",
        ) as ActiveRound | null;
        if (
          active?.rulesetVersion === WHACK_RULESET &&
          active.sessionId &&
          active.seed &&
          Array.isArray(active.presses) &&
          active.position >= -2000 &&
          active.position < WHACK_DURATION
        ) {
          activeRecord.current = active;
          session.current = active.sessionId;
          seed.current = active.seed;
          presses.current = active.presses;
          const restored = whackChart(active.seed);
          chartRef.current = restored;
          setChart(restored);
          setOffset(active.offset);
          setPosition(active.position);
          const stats = replayWhack(
            restored,
            active.presses,
            active.position + active.offset,
          );
          setHud(stats);
          hudRef.current = stats;
          running.current = true;
          setPhase("paused");
          setFeedback("Saved round restored. Resume from the same position.");
        }
      }
    } catch {}
    return () => {
      persistActive();
      mounted.current = false;
      running.current = false;
      audio.current?.stop();
      held.current.clear();
    };
  }, [storageKey]);
  useEffect(() => {
    localStorage.setItem("whack:muted", String(muted));
    audio.current?.volumes(musicVolume, effectVolume, muted);
  }, [muted, musicVolume, effectVolume]);
  async function save(record: Pending) {
    if (saveBusy.current) return;
    saveBusy.current = true;
    setSaving(true);
    setSaveStatus("Saving ranked progress…");
    let timeout = 0;
    try {
      const result = await Promise.race([
        submitGameResult(record.payload),
        new Promise<never>((_, reject) => {
          timeout = window.setTimeout(
            () => reject(new Error("timeout")),
            20000,
          );
        }),
      ]);
      try {
        localStorage.removeItem(storageKey);
      } catch {}
      pendingRef.current = null;
      if (mounted.current) {
        setPending(null);
        onVerified(result.profile, result.milestones);
        setSaveStatus(
          `Saved · ${result.pointsAwarded} MusicInsta profile points awarded`,
        );
      }
    } catch {
      let stored = true;
      try {
        localStorage.setItem(storageKey, JSON.stringify(record));
      } catch {
        stored = false;
      }
      if (mounted.current) {
        setPending(record);
        setSaveStatus(
          stored
            ? "Save pending. Your finished round is safe on this device. Reconnect and retry."
            : "Save pending and device storage is full. Keep this page open and retry saving.",
        );
      }
    } finally {
      clearTimeout(timeout);
      saveBusy.current = false;
      if (mounted.current) setSaving(false);
    }
  }
  function finish() {
    if (!running.current) return;
    running.current = false;
    activeRecord.current = undefined;
    try {
      localStorage.removeItem(storageKey + ":active");
    } catch {}
    const result = replayWhack(chartRef.current, presses.current);
    const summary = {
      score: result.score,
      hits: result.hits,
      perfects: result.perfects,
      bestStreak: result.bestStreak,
      misses: result.misses,
      streak: result.streak,
    };
    hudRef.current = summary;
    setHud(summary);
    setPosition(WHACK_DURATION);
    setPhase("results");
    setFeedback("Round complete");
    setFeedbackKind("");
    held.current.clear();
    audio.current?.stop();
    audio.current = undefined;
    const record = {
      payload: {
        sessionId: session.current,
        game: "whack-a-mole",
        level: 1,
        score: summary.score,
        durationMs: WHACK_DURATION,
        completed: true,
        actions: [...presses.current],
        rulesetVersion: WHACK_RULESET,
      },
      summary,
    };
    pendingRef.current = record;
    try {
      localStorage.setItem(storageKey, JSON.stringify(record));
    } catch {}
    setPending(record);
    void save(record);
  }
  async function start() {
    if (initBusy.current || pendingRef.current) return;
    initBusy.current = true;
    running.current = false;
    activeRecord.current = undefined;
    try {
      localStorage.removeItem(storageKey + ":active");
    } catch {}
    audio.current?.stop();
    audio.current = undefined;
    setPhase("loading");
    setFeedback("Preparing your ranked studio session…");
    setFeedbackKind("");
    setSaveStatus("");
    setHud(EMPTY);
    hudRef.current = EMPTY;
    setPosition(-2000);
    setCount(1);
    setLastSocket(-1);
    presses.current = [];
    held.current.clear();
    let a: WhackAudio | undefined;
    try {
      a = new WhackAudio();
      audio.current = a;
      await a.unlock();
      a.volumes(
        prefs.current.musicVolume,
        prefs.current.effectVolume,
        prefs.current.muted,
      );
      const s = await createGameSession(
        "whack-a-mole",
        1,
        crypto.randomUUID(),
        "ranked",
      );
      if (!mounted.current) {
        a.stop();
        return;
      }
      if (s.rulesetVersion !== WHACK_RULESET)
        throw new Error("Incompatible ruleset");
      session.current = s.sessionId;
      seed.current = s.seed;
      const next = whackChart(s.seed);
      chartRef.current = next;
      setChart(next);
      a.context.onstatechange = () => {
        if (
          mounted.current &&
          running.current &&
          audio.current === a &&
          !a!.paused &&
          a!.context.state !== "running"
        )
          pause();
      };
      a.begin();
      running.current = true;
      setPhase("count-in");
      setFeedback("Four beats — watch for the first gold mic");
    } catch (error) {
      a?.stop();
      if (audio.current === a) audio.current = undefined;
      if (mounted.current) {
        setPhase("ready");
        setFeedback(
          error instanceof Error && error.message.startsWith("Audio")
            ? error.message
            : "Could not start ranked play. Sign in or reconnect, then press Play.",
        );
      }
    } finally {
      initBusy.current = false;
    }
  }
  function pause() {
    const a = audio.current;
    if (!running.current || !a || a.paused) return;
    held.current.clear();
    setPhase("paused");
    void a.pause();
    persistActive();
    setFeedback("Paused safely — your targets and streak are preserved");
  }
  async function resume() {
    let a = audio.current;
    if (!running.current) return;
    held.current.clear();
    setPhase("resuming");
    setCount(1);
    try {
      if (!a) {
        const saved = activeRecord.current;
        if (!saved) return;
        a = new WhackAudio();
        audio.current = a;
        a.restore(saved.position);
        a.volumes(
          prefs.current.musicVolume,
          prefs.current.effectVolume,
          prefs.current.muted,
        );
        const restoredAudio = a;
        a.context.onstatechange = () => {
          if (
            mounted.current &&
            running.current &&
            audio.current === restoredAudio &&
            !restoredAudio.paused &&
            restoredAudio.context.state !== "running"
          )
            pause();
        };
      }
      await a.resume();
      setFeedback("Count back in — resume at the same position");
    } catch {
      setPhase("paused");
      setFeedback("Audio is still interrupted. Tap Resume again.");
    }
  }
  useEffect(() => {
    const timer = window.setInterval(() => {
      const a = audio.current;
      if (!a || !running.current || a.paused) return;
      if (a.resuming()) {
        setPhase("resuming");
        setCount(5 - a.countRemaining());
        return;
      }
      const raw = a.position(),
        now = raw + prefs.current.offset;
      if (raw >= WHACK_DURATION) {
        finish();
        return;
      }
      setPosition(raw);
      if (now < -WHACK_TIMING.early) {
        setPhase("count-in");
        setCount(Math.max(1, Math.min(4, 5 + Math.floor(raw / 500))));
        return;
      }
      setPhase("playing");
      const s = replayWhack(chartRef.current, presses.current, now);
      if (s.misses > hudRef.current.misses) {
        setFeedback("Miss · streak reset");
        setFeedbackKind("miss");
        feedbackUntil.current = raw + 850;
      } else if (raw > feedbackUntil.current && feedbackUntil.current >= 0) {
        setFeedback("Spot the glow. Tap the mic. Land on the beat.");
        setFeedbackKind("");
        feedbackUntil.current = -1;
      }
      const summary = {
        score: s.score,
        hits: s.hits,
        perfects: s.perfects,
        bestStreak: s.bestStreak,
        misses: s.misses,
        streak: s.streak,
      };
      hudRef.current = summary;
      setHud(summary);
    }, 20);
    const visibility = () => {
      if (document.hidden) pause();
    };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("beforeunload", persistActive);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("beforeunload", persistActive);
    };
  }, []);
  function press(socket: number, source: string) {
    const a = audio.current;
    if (
      !running.current ||
      !a ||
      a.paused ||
      a.resuming() ||
      a.context.state !== "running" ||
      presses.current.length >= 2048 ||
      held.current.has(source)
    )
      return;
    const raw = a.position(),
      at = raw + prefs.current.offset;
    if (at < -WHACK_TIMING.early || raw >= WHACK_DURATION) return;
    held.current.add(source);
    presses.current.push({ socket, at });
    const s = replayWhack(chartRef.current, presses.current, at),
      wasHit = s.hits > hudRef.current.hits,
      perfect = s.perfects > hudRef.current.perfects;
    setHud(s);
    hudRef.current = s;
    setPosition(raw);
    setLastSocket(socket);
    setFeedback(
      wasHit
        ? perfect
          ? "Perfect +150"
          : "Hit +100"
        : "Empty socket · streak reset",
    );
    setFeedbackKind(wasHit ? (perfect ? "perfect" : "hit") : "empty");
    feedbackUntil.current = raw + 800;
    if (wasHit) a.accent(socket, perfect);
  }
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const socket = WHACK_KEYS.indexOf(e.key.toLowerCase());
      if (
        socket < 0 ||
        e.repeat ||
        ["INPUT", "SELECT", "TEXTAREA"].includes(
          (e.target as HTMLElement)?.tagName,
        )
      )
        return;
      e.preventDefault();
      press(socket, `k:${socket}`);
    };
    const up = (e: KeyboardEvent) => {
      const socket = WHACK_KEYS.indexOf(e.key.toLowerCase());
      held.current.delete(`k:${socket}`);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);
  const now = position + offset;
  const judged = replayWhack(chart, presses.current, now);
  const section = position < 16000 ? 0 : position < 48000 ? 1 : 2;
  const seconds = Math.max(
    0,
    Math.ceil((WHACK_DURATION - Math.max(0, position)) / 1000),
  );
  const locked = !["ready", "results"].includes(phase);
  const visibleStage = ["count-in", "playing", "paused", "resuming"].includes(
    phase,
  );
  return (
    <main className="mole-game min-h-screen pb-28">
      <header className="mole-header">
        <Button variant="ghost" onClick={onExit}>
          ← Games
        </Button>
        <div className="flex items-center gap-2">
          <img src="/musicinsta-universe-logo-v2.png" alt="MusicInsta" />
          <strong>Whack-a-Mole</strong>
        </div>
        <Button variant="outline" onClick={() => setMuted(!muted)}>
          {muted ? "Sound off" : "Sound on"}
        </Button>
      </header>
      <div className="mole-layout">
        <section>
          <h1 className="mole-title">
            WHACK-A-MOLE <span>▂▅▇</span>
          </h1>
          <p className="mole-instruction">
            Tap the gold mic. Hit the beat for a Perfect.
          </p>
          <div className="mole-desk">
            <span className="mole-screw tl" />
            <span className="mole-screw tr" />
            <span className="mole-screw bl" />
            <span className="mole-screw br" />
            <div className="mole-hud">
              <div>
                <small>Score</small>
                <strong>{hud.score.toLocaleString()}</strong>
              </div>
              <div>
                <small>Time</small>
                <strong>
                  {Math.floor(seconds / 60)}:
                  {String(seconds % 60).padStart(2, "0")}
                </strong>
              </div>
              <div>
                <small>Streak</small>
                <strong>{hud.streak}</strong>
              </div>
            </div>
            <div
              className={`mole-feedback ${feedbackKind}`}
              role="status"
              aria-live="polite"
            >
              {phase === "count-in" || phase === "resuming"
                ? `${phase === "resuming" ? "Resume" : "Count in"} · ${count} / 4`
                : feedback}
            </div>
            <div className="mole-hardware left">
              <i />
              <b />
              <span />
            </div>
            <div className="mole-hardware right">
              <i />
              <b />
              <span />
            </div>
            <div className="mole-grid">
              {WHACK_KEYS.map((key, socket) => {
                const target = chart.find(
                  (t) =>
                    t.socket === socket &&
                    !judged.hitIds.has(t.id) &&
                    !judged.missedIds.has(t.id) &&
                    now >= t.at - WHACK_TIMING.anticipation &&
                    now <= t.at + WHACK_TIMING.late,
                );
                const active =
                  visibleStage &&
                  !!target &&
                  now >= target.at - WHACK_TIMING.early;
                const anticipation = visibleStage && !!target && !active;
                const pulse = target
                  ? Math.min(1, Math.abs(now - target.at) / 250)
                  : 1;
                return (
                  <button
                    type="button"
                    key={key}
                    className={`mole-socket ${active ? "active" : ""} ${anticipation ? "anticipation" : ""} ${lastSocket === socket && feedbackKind === "perfect" ? "celebrate" : ""}`}
                    aria-label={`Socket ${socket + 1}, ${CHANNELS[socket]}, ${key.toUpperCase()} key${active ? ", gold mic ready" : anticipation ? ", glowing cue" : ", empty"}`}
                    aria-keyshortcuts={key.toUpperCase()}
                    style={{ "--pulse": pulse } as CSSProperties}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      press(socket, `p:${e.pointerId}`);
                    }}
                    onPointerUp={(e) => held.current.delete(`p:${e.pointerId}`)}
                    onPointerCancel={(e) =>
                      held.current.delete(`p:${e.pointerId}`)
                    }
                  >
                    <span className="mole-rim" />
                    <span className="mole-beat-ring" />
                    <img
                      className="mole-mic"
                      src="/assets/games/whack/microphone.svg"
                      alt=""
                      draggable={false}
                    />
                    <span className="mole-cue">
                      {anticipation ? "GLOW" : active ? "TAP" : ""}
                    </span>
                    <span className="mole-key">
                      {key.toUpperCase()} <small>{CHANNELS[socket]}</small>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mole-equalizer" aria-hidden="true">
              {Array.from({ length: 32 }, (_, i) => (
                <i
                  key={i}
                  style={{
                    height: `${visibleStage ? 18 + ((Math.floor(position / 250) + i * 7) % 9) * 5 : 16 + ((i * 7) % 27)}%`,
                  }}
                />
              ))}
            </div>
          </div>
          <div className="mole-transport">
            <span className="mole-section">
              {phase === "ready"
                ? "64 seconds · 120 BPM"
                : WHACK_SECTIONS[section].name}
            </span>
            {phase === "ready" && (
              <Button size="lg" onClick={() => void start()}>
                Play
              </Button>
            )}
            {phase === "loading" && <Button disabled>Preparing…</Button>}
            {["count-in", "playing", "resuming"].includes(phase) && (
              <Button variant="outline" onClick={pause}>
                Pause
              </Button>
            )}
            {phase === "paused" && (
              <>
                <Button size="lg" onClick={() => void resume()}>
                  Resume · 4-count
                </Button>
                <Button variant="outline" onClick={() => void start()}>
                  Start new round
                </Button>
              </>
            )}
          </div>
          <progress
            className="mole-timeline"
            aria-label="Round timeline"
            max={WHACK_DURATION}
            value={Math.max(0, position)}
          />
          {phase === "results" && (
            <section className="mole-results" aria-label="Round results">
              <h2>Studio session complete</h2>
              <div>
                <strong>
                  {hud.score.toLocaleString()}
                  <small>Arcade score</small>
                </strong>
                <strong>
                  {hud.hits} / {WHACK_TARGET_COUNT}
                  <small>Targets hit</small>
                </strong>
                <strong>
                  {hud.perfects}
                  <small>Perfects</small>
                </strong>
                <strong>
                  {hud.bestStreak}
                  <small>Best streak</small>
                </strong>
              </div>
              <p role="status">{saveStatus}</p>
              {pending && (
                <Button disabled={saving} onClick={() => void save(pending)}>
                  {saving ? "Saving…" : "Retry saving result"}
                </Button>
              )}
              <Button
                disabled={!!pending || saving}
                onClick={() => void start()}
              >
                Play again
              </Button>
              <Button variant="outline" onClick={onExit}>
                Back to Games
              </Button>
              <p>
                Arcade score, MusicInsta profile points and promotional credits
                are separate.
              </p>
            </section>
          )}
          <details className="mole-settings">
            <summary>Sound & timing calibration</summary>
            <label>
              Backing groove {Math.round(musicVolume * 100)}%
              <input
                aria-label="Backing groove volume"
                type="range"
                min="0"
                max="1"
                step=".05"
                value={musicVolume}
                onChange={(e) => setMusicVolume(Number(e.target.value))}
              />
            </label>
            <label>
              Channel accents {Math.round(effectVolume * 100)}%
              <input
                aria-label="Channel accent volume"
                type="range"
                min="0"
                max="1"
                step=".05"
                value={effectVolume}
                onChange={(e) => setEffectVolume(Number(e.target.value))}
              />
            </label>
            <label>
              Input offset {offset} ms
              <input
                aria-label="Whack timing offset"
                type="range"
                min="-150"
                max="150"
                step="5"
                disabled={locked}
                value={offset}
                onChange={(e) => setOffset(Number(e.target.value))}
              />
            </label>
            <p>
              Uses your Piano sound and calibration settings initially. Positive
              offset follows MusicInsta's existing input convention.
            </p>
          </details>
        </section>
        <aside className="mole-guide">
          <h2>Find your groove</h2>
          <div>
            <span>1</span>
            <p>
              <b>Spot the glow</b>
              <small>A cue appears before each mic rises.</small>
            </p>
          </div>
          <div>
            <span>2</span>
            <p>
              <b>Tap the gold mic</b>
              <small>Spot it in time: Hit +100.</small>
            </p>
          </div>
          <div>
            <span>3</span>
            <p>
              <b>Land on the beat</b>
              <small>Within ±65 ms: Perfect +150 total.</small>
            </p>
          </div>
          <p className="mole-rule">
            Miss or tap an empty socket to reset the streak. Your score stays.
          </p>
          <div className="mole-section-list">
            {WHACK_SECTIONS.map((s, i) => (
              <p
                className={section === i && visibleStage ? "current" : ""}
                key={s.name}
              >
                <b>
                  {s.name} · {s.bars} bars
                </b>
                <small>
                  {chart.length
                    ? chart.filter((t) => t.section === i).length
                    : [8, 32, 24][i]}{" "}
                  targets ·{" "}
                  {i === 0
                    ? "one mic every four beats"
                    : i === 1
                      ? "one mic every two beats"
                      : "two-beat phrases and one-beat fills"}
                </small>
              </p>
            ))}
          </div>
          <p className="mole-best">
            Personal best{" "}
            <b>
              {(profile.progress["whack-a-mole"]?.best || 0).toLocaleString()}
            </b>
          </p>
          <img
            className="mole-brand"
            src="/musicinsta-universe-logo-v2.png"
            alt="MusicInsta Games"
          />
        </aside>
      </div>
    </main>
  );
}
