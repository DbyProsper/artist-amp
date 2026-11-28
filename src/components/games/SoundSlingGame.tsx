import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/FirebaseAuthContext";
import { Button } from "@/components/ui/button";
import {
  createGameSession,
  submitGameResult,
  type GameProfile,
} from "@/lib/games/gameApi";
import {
  launchSling,
  newSling,
  stepSling,
  slingScore,
  SLING_LEVELS,
  SLING_RULESET,
  quantize,
  type Shot,
} from "@/lib/games/soundSlingEngine";

export function SoundSlingGame({
  profile,
  onExit,
  onVerified,
}: {
  profile: GameProfile;
  onExit: () => void;
  onVerified: (p: GameProfile, g: any[]) => void;
}) {
  const { user } = useAuth();
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef(newSling(1));
  const shots = useRef<Shot[]>([]);
  const session = useRef("");
  const generation = useRef(0);
  const started = useRef(Date.now());
  const audio = useRef<AudioContext>();
  const drag = useRef(false);
  const [level, setLevel] = useState(1);
  const [aim, setAim] = useState<Shot>({ x: 70, y: -25 });
  const aimRef = useRef(aim);
  aimRef.current = aim;
  const [hud, setHud] = useState("");
  const [muted, setMuted] = useState(
    () => localStorage.getItem("sound-sling:muted") === "true",
  );
  useEffect(() => {
    localStorage.setItem("sound-sling:muted", String(muted));
  }, [muted]);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const [status, setStatus] = useState("");
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Record<string, unknown> | null>(null);
  const key = `sound-sling:pending:${user?.uid || "guest"}`;
  const tone = (kind: string) => {
    if (mutedRef.current) return;
    try {
      const a = audio.current ?? (audio.current = new AudioContext());
      void a.resume();
      const o = a.createOscillator(),
        g = a.createGain();
      o.connect(g);
      g.connect(a.destination);
      o.type = kind === "thump" ? "triangle" : "sine";
      o.frequency.setValueAtTime(
        kind === "chime"
          ? 880
          : kind === "bank"
            ? 620
            : kind === "thump"
              ? 90
              : 330,
        a.currentTime,
      );
      o.frequency.exponentialRampToValueAtTime(
        kind === "chime" ? 1320 : 180,
        a.currentTime + 0.18,
      );
      g.gain.setValueAtTime(0.09, a.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.3);
      o.start();
      o.stop(a.currentTime + 0.32);
    } catch {}
  };
  async function reset(n: number) {
    const request = ++generation.current;
    session.current = "";
    setReady(false);
    setSaved(false);
    setStatus("Preparing stage…");
    world.current = newSling(n);
    shots.current = [];
    setLevel(n);
    started.current = Date.now();
    try {
      const s = await createGameSession("sound-sling", n, crypto.randomUUID());
      if (request !== generation.current) return;
      session.current = s.sessionId;
      setStatus("");
      setReady(true);
    } catch {
      if (request !== generation.current) return;
      setStatus("Sign in or reconnect to start a ranked attempt.");
    }
  }
  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(key) || "null");
      if (p) setPending(p);
    } catch {}
    void reset(1);
    return () => {
      void audio.current?.close();
    };
  }, [key]);
  async function save(payload: Record<string, unknown>) {
    localStorage.setItem(key, JSON.stringify(payload));
    setPending(payload);
    setBusy(true);
    setStatus("Verifying your shots…");
    try {
      const r = await submitGameResult(payload);
      onVerified(r.profile, r.milestones);
      localStorage.removeItem(key);
      setPending(null);
      setSaved(true);
      setStatus(`Saved · ${r.pointsAwarded} profile points awarded`);
    } catch {
      localStorage.setItem(key, JSON.stringify(payload));
      setPending(payload);
      setStatus(
        "Result pending. Reconnect and retry saving before starting another attempt.",
      );
    } finally {
      setBusy(false);
    }
  }
  const fire = () => {
    if (!ready || pending) return;
    const s = aimRef.current;
    if (launchSling(world.current, s)) {
      shots.current.push({ ...s });
      tone("release");
    }
  };
  useEffect(() => {
    let id = 0,
      last = 0,
      acc = 0;
    const c = canvas.current!;
    const ctx = c.getContext("2d")!;
    const frame = (now: number) => {
      if (!document.hidden) {
        acc += Math.min((now - last) / 1000, 0.05);
        while (acc >= 1 / 120) {
          stepSling(world.current);
          world.current.events.forEach(tone);
          acc -= 1 / 120;
        }
        draw(ctx, world.current, aimRef.current, drag.current);
        const w = world.current;
        setHud(
          `${3 - w.shots} shots left · ${SLING_LEVELS[w.level - 1].targets.length - w.hit.length} targets remaining${w.finished ? " · Attempt finished" : w.active ? " · Shot in flight" : ""}`,
        );
      } else acc = 0;
      last = now;
      id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, []);
  useEffect(() => {
    if (!world.current.finished || !session.current || saved || pending || busy)
      return;
    const w = world.current;
    const payload = {
      sessionId: session.current,
      game: "sound-sling",
      level: w.level,
      score: slingScore(w),
      completed: w.hit.length === SLING_LEVELS[w.level - 1].targets.length,
      durationMs: Math.max(1500, Date.now() - started.current),
      actions: shots.current,
      rulesetVersion: SLING_RULESET,
    };
    void save(payload);
  }, [hud]);
  function pointer(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    let x = 160 - ((e.clientX - r.left) * 1000) / r.width,
      y = 355 - ((e.clientY - r.top) * 500) / r.height;
    const len = Math.hypot(x, y);
    if (len > 100) {
      x = (x / len) * 99;
      y = (y / len) * 99;
    }
    setAim({
      x: Math.max(0, Math.round(x)),
      y: Math.max(-90, Math.min(90, Math.round(y))),
    });
  }
  const w = world.current,
    won = w.hit.length === SLING_LEVELS[level - 1].targets.length;
  return (
    <main className="min-h-screen bg-[#10051d] pb-28 text-white">
      <header className="flex items-center justify-between border-b border-fuchsia-500/30 p-4">
        <Button variant="ghost" onClick={onExit}>
          ← Back to Games
        </Button>
        <div className="flex items-center gap-2">
          <img
            src="/musicinsta-universe-logo-v2.png"
            alt="MusicInsta"
            className="h-10 w-10 object-contain"
          />
          <strong>Sound Sling</strong>
        </div>
        <Button variant="outline" onClick={() => setMuted(!muted)}>
          {muted ? "Sound off" : "Sound on"}
        </Button>
      </header>
      <div className="mx-auto max-w-6xl space-y-4 px-3 py-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm uppercase tracking-[.2em] text-fuchsia-400">
              0{level} / 03 · Clear the stage in three shots.
            </p>
            <h1 className="text-3xl font-black">
              {SLING_LEVELS[level - 1].name}
            </h1>
            <p className="text-sm text-purple-200">
              {SLING_LEVELS[level - 1].hint}
            </p>
          </div>
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-fuchsia-400/40 bg-purple-950 px-4 py-3 font-bold tabular-nums"
          >
            {hud}
          </div>
        </div>
        <p className="font-semibold text-pink-200">
          Drag to aim. Release to launch.
        </p>
        <canvas
          ref={canvas}
          width={1000}
          height={500}
          aria-label="Sound Sling stage. Arrow keys adjust aim and power. Space launches, Escape cancels, R retries."
          tabIndex={0}
          style={{ width: "min(100%, max(320px, calc((100dvh - 340px) * 2)))" }}
          className="mx-auto block aspect-[2/1] max-w-full touch-none rounded-2xl border-2 border-fuchsia-500 shadow-[0_0_45px_#ad19bb30] focus:outline focus:outline-2 focus:outline-white"
          onPointerDown={(e) => {
            if (!ready || w.active || w.finished) return;
            const r = e.currentTarget.getBoundingClientRect();
            const x = ((e.clientX - r.left) * 1000) / r.width,
              y = ((e.clientY - r.top) * 500) / r.height;
            if (Math.hypot(x - 160, y - 355) > 85) return;
            drag.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            pointer(e);
            tone("pluck");
          }}
          onPointerMove={(e) => {
            if (drag.current) pointer(e);
          }}
          onPointerUp={() => {
            if (drag.current) {
              drag.current = false;
              fire();
            }
          }}
          onPointerCancel={() => {
            drag.current = false;
          }}
          onKeyDown={(e) => {
            if (
              ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(
                e.key,
              )
            )
              e.preventDefault();
            if (e.key === "Escape") drag.current = false;
            else if (e.key === " ") fire();
            else if (e.key === "r" && !pending) void reset(level);
            else {
              const s = { ...aim };
              if (e.key === "ArrowLeft") s.x -= 2;
              if (e.key === "ArrowRight") s.x += 2;
              if (e.key === "ArrowUp") s.y -= 2;
              if (e.key === "ArrowDown") s.y += 2;
              if (
                Math.hypot(s.x, s.y) <= 100 &&
                s.x >= 8 &&
                Math.abs(s.y) <= 90
              )
                setAim(s);
            }
          }}
        />
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-sm">
            Power{" "}
            <input
              aria-label="Horizontal power"
              type="range"
              min="8"
              max="80"
              value={aim.x}
              onChange={(e) => setAim({ ...aim, x: Number(e.target.value) })}
            />
          </label>
          <label className="text-sm">
            Lift{" "}
            <input
              aria-label="Vertical aim"
              type="range"
              min="-60"
              max="40"
              value={aim.y}
              onChange={(e) => setAim({ ...aim, y: Number(e.target.value) })}
            />
          </label>
          <Button
            disabled={!ready || w.active || w.finished || !!pending}
            onClick={fire}
          >
            Launch ♪
          </Button>
          <Button
            variant="outline"
            disabled={!!pending || busy}
            onClick={() => void reset(level)}
          >
            Retry stage
          </Button>
          <span className="text-xs text-purple-200">
            Arrows: aim/power · Space: launch · Esc: cancel · R: retry
          </span>
        </div>
        {w.finished && (
          <section className="rounded-xl border border-fuchsia-400/50 bg-purple-950/70 p-5">
            <h2 className="text-2xl font-bold">
              {won ? "Stage cleared!" : "Out of shots — try a new angle"}
            </h2>
            <p>
              {slingScore(w)} puzzle score · {status}
            </p>
            {won && level < 3 && (
              <Button disabled={!saved} onClick={() => void reset(level + 1)}>
                Next level →
              </Button>
            )}
            {won && level === 3 && (
              <Button onClick={onExit}>Back to Games</Button>
            )}
          </section>
        )}
        {!w.finished && <p role="status">{status}</p>}
        {pending && (
          <Button disabled={busy} onClick={() => void save(pending)}>
            Retry saving finished attempt
          </Button>
        )}
        <div className="grid grid-cols-3 gap-2">
          {SLING_LEVELS.map((l, i) => (
            <Button
              variant={level === i + 1 ? "default" : "outline"}
              key={l.name}
              disabled={
                !!pending ||
                busy ||
                i + 1 >
                  Math.max(1, profile.progress["sound-sling"]?.unlocked || 1)
              }
              onClick={() => void reset(i + 1)}
            >
              {i + 1} · {l.name}
            </Button>
          ))}
        </div>
      </div>
    </main>
  );
}

function draw(
  c: CanvasRenderingContext2D,
  w: ReturnType<typeof newSling>,
  aim: Shot,
  drag: boolean,
) {
  c.clearRect(0, 0, 1000, 500);
  const bg = c.createLinearGradient(0, 0, 0, 500);
  bg.addColorStop(0, "#170a39");
  bg.addColorStop(1, "#4c155f");
  c.fillStyle = bg;
  c.fillRect(0, 0, 1000, 500);
  c.save();
  c.globalAlpha = 0.3;
  c.fillStyle = "#9d46df";
  c.beginPath();
  c.arc(750, 55, 180, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "#ee7ee7";
  c.lineWidth = 12;
  c.beginPath();
  c.ellipse(750, 55, 220, 45, -0.3, 0, Math.PI * 2);
  c.stroke();
  c.restore();
  for (let i = 0; i < 65; i++) {
    c.fillStyle = i % 3 ? "#d7b1ed" : "#fff";
    c.fillRect((i * 137) % 1000, (i * 71) % 300, 2, 2);
  }
  c.strokeStyle = "#6a377e";
  c.lineWidth = 4;
  for (const x of [30, 435, 965]) {
    c.strokeRect(x, 0, 20, 470);
    for (let y = 0; y < 460; y += 40) {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 20, y + 40);
      c.stroke();
    }
  }
  for (let x = 75; x < 420; x += 95) {
    const light = c.createLinearGradient(x, 30, x, 330);
    light.addColorStop(0, "#f639cf60");
    light.addColorStop(1, "#eb30ce00");
    c.fillStyle = light;
    c.beginPath();
    c.moveTo(x, 30);
    c.lineTo(x + 90, 330);
    c.lineTo(x - 90, 330);
    c.fill();
    c.fillStyle = "#ffa0ed";
    c.beginPath();
    c.arc(x, 30, 8, 0, 7);
    c.fill();
  }
  c.fillStyle = "#281038";
  c.fillRect(0, 470, 1000, 30);
  c.fillStyle = "#f95ce0";
  c.fillRect(0, 470, 1000, 4);
  for (const p of w.props) {
    c.save();
    c.translate(p.x + p.w / 2, p.y + p.h / 2);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      c.rotate(Math.max(-0.25, Math.min(0.25, p.vx / 1500)));
    const g = c.createLinearGradient(-p.w / 2, 0, p.w / 2, 0);
    g.addColorStop(0, "#572065");
    g.addColorStop(0.5, "#351144");
    g.addColorStop(1, "#8c459e");
    c.fillStyle = g;
    c.strokeStyle = "#e8b7f2";
    c.lineWidth = 3;
    c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    c.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
    if (p.kind === "speaker") {
      for (const y of [-p.h * 0.23, p.h * 0.23]) {
        c.fillStyle = "#1a092c";
        c.beginPath();
        c.arc(0, y, p.w * 0.32, 0, 7);
        c.fill();
        c.strokeStyle = "#c94df2";
        c.stroke();
        c.fillStyle = "#77309f";
        c.beginPath();
        c.arc(0, y, p.w * 0.13, 0, 7);
        c.fill();
      }
    } else {
      c.strokeRect(-12, -8, 24, 16);
      c.fillStyle = "#dfc7ee";
      for (const x of [-p.w / 2, p.w / 2 - 9])
        for (const y of [-p.h / 2, p.h / 2 - 9]) c.fillRect(x, y, 9, 9);
    }
    c.restore();
  }
  if (w.level === 2) {
    c.strokeStyle = "#eec4ff";
    c.lineWidth = 14;
    c.beginPath();
    c.moveTo(590, 320);
    c.lineTo(710, 368);
    c.stroke();
    c.strokeStyle = "#cf38ee";
    c.lineWidth = 7;
    c.stroke();
  }
  SLING_LEVELS[w.level - 1].targets.forEach(([x, y], i) => {
    c.save();
    c.translate(x, y);
    c.shadowColor = w.hit.includes(i) ? "#a6ffc5" : "#ffd350";
    c.shadowBlur = 16;
    c.fillStyle = w.hit.includes(i) ? "#80e6b7" : "#ffbf35";
    c.strokeStyle = "#fff2b1";
    c.lineWidth = 3;
    c.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = (k * Math.PI) / 5 - Math.PI / 2,
        r = k % 2 ? 12 : 25;
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  });
  for (const x of [115, 205]) {
    c.strokeStyle = "#e7bce9";
    c.lineWidth = 9;
    c.beginPath();
    c.moveTo(x, 440);
    c.lineTo(x, 325);
    c.moveTo(x - 12, 295);
    c.lineTo(x - 12, 330);
    c.quadraticCurveTo(x, 350, x + 12, 330);
    c.lineTo(x + 12, 295);
    c.stroke();
    c.strokeStyle = "#fd4ed5";
    c.lineWidth = 3;
    c.stroke();
  }
  const o = w.active
    ? w.orb
    : { x: 160 - (drag ? aim.x : 0), y: 355 - (drag ? aim.y : 0) };
  c.strokeStyle = "#fc56db";
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(115, 333);
  c.lineTo(o.x, o.y);
  c.lineTo(205, 333);
  c.stroke();
  if (!w.active && !w.finished) {
    let x = 160,
      y = 355,
      vx = aim.x * 9,
      vy = aim.y * 9;
    c.fillStyle = "#ffb6ec";
    for (let i = 0; i < 28; i++) {
      for (let t = 0; t < 4; t++) {
        vy = quantize(vy + 5);
        x = quantize(x + vx / 120);
        y = quantize(y + vy / 120);
      }
      if (y > 460) break;
      c.beginPath();
      c.arc(x, y, 2.5, 0, 7);
      c.fill();
    }
  }
  c.save();
  c.shadowColor = "#ff26c5";
  c.shadowBlur = 25;
  c.fillStyle = "#ed25bb";
  c.strokeStyle = "white";
  c.lineWidth = 2;
  c.beginPath();
  c.arc(o.x, o.y, 16, 0, 7);
  c.fill();
  c.stroke();
  c.beginPath();
  for (let i = -12; i <= 12; i++) {
    const y = o.y + Math.sin(i * 0.4) * 5;
    if (i === -12) c.moveTo(o.x + i, y);
    else c.lineTo(o.x + i, y);
  }
  c.stroke();
  c.restore();
}
