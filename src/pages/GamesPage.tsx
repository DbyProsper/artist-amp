import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  Award,
  Gamepad2,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/context/FirebaseAuthContext";
import { toast } from "sonner";
import {
  campaignEvents,
  applyReleaseChoice,
  initialReleaseState,
  releaseResult,
  type ReleaseState,
} from "@/lib/games/releaseDayEngine";
import {
  DAILY_REPEAT_CAP,
  FLAPPY_LEVELS,
  GAME_CATALOGUE,
  MEMORY_LEVELS,
  RELEASE_CAMPAIGNS,
  nextMilestone,
} from "@/lib/games/gameConfig";
import {
  createGameSession,
  getGameProfile,
  submitGameResult,
  type GameProfile,
} from "@/lib/games/gameApi";
import { FlappyGame as FlappyGameV2 } from "@/components/games/FlappyGame";
import { SoundSlingGame } from '@/components/games/SoundSlingGame';
import { OneMoreFloor } from '@/components/games/OneMoreFloor';
import { WhackAMole } from '@/components/games/WhackAMole';
import { MemoryHeistGame as MemoryHeistV2 } from "@/components/games/MemoryHeistGame";
import { ReleaseDaySimulator } from "@/components/games/ReleaseDaySimulator";
import { MusicInstaPiano } from "@/games/musicinsta-piano/components/MusicInstaPiano";
import { useNavigate, useSearchParams } from "react-router-dom";

type ActiveGame =
  "whack-a-mole" | "one-more-floor" | "sound-sling" | "release-day" | "musicinsta-piano" | "memory-heist" | "flappy" | null;
type RewardGrant = { points: number; kind: string; amount: number };
type ReleaseOption = {
  label: string;
  value: string;
  setter: (value: string) => void;
  options: string[];
};
const EMPTY_PROFILE: GameProfile = {
  points: 0,
  progress: {},
  promotionalCredits: { images: 0, beats: 0, fullSongs: 0 },
  claimedMilestones: [],
};
const MEMORY_IMAGES = [
  ["/landing/vocal-studio.webp", "Studio microphone"],
  ["/landing/daw-workspace.webp", "DAW workspace"],
  ["/landing/live-concert.webp", "Live performance"],
  ["/landing/music-discovery.webp", "Headphones"],
  ["/landing/artist-collaboration.webp", "Artist collaboration"],
  ["/musicinsta-default-cover.webp", "MusicInsta record"],
  ["/musicinsta-universe-logo-v2.png", "MusicInsta logo"],
  ["/Gemini_Generated_Image_hwb7wfhwb7wfhwb7.png", "Original music artwork"],
  ["/Gemini_Generated_Image_ybqu6mybqu6mybqu.png", "Original stage artwork"],
  ["/landing/vocal-studio.webp", "Vocal booth lights"],
] as const;

function formatReward(kind: string) {
  return kind === "fullSongs"
    ? "full-song generation"
    : kind === "beats"
      ? "beat generation"
      : "image generation";
}

export default function GamesPage() {
  const { user } = useAuth();
  const reduce = useReducedMotion();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const requestedChallenge = searchParams.get("challenge") as ActiveGame;
  const [active, setActive] = useState<ActiveGame>(() =>
    ["whack-a-mole", "one-more-floor", "sound-sling", "release-day", "musicinsta-piano", "memory-heist", "flappy"].includes(
      String(requestedChallenge),
    )
      ? requestedChallenge
      : null,
  );
  const [coming, setComing] = useState<(typeof GAME_CATALOGUE)[number] | null>(
    null,
  );
  const [profile, setProfile] = useState<GameProfile>(EMPTY_PROFILE);
  const [loading, setLoading] = useState(true);
  const load = useCallback(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    void getGameProfile()
      .then(setProfile)
      .catch(() =>
        toast.error("Saved game progress is temporarily unavailable."),
      )
      .finally(() => setLoading(false));
  }, [user]);
  useEffect(load, [load]);
  const verified = (
    next: GameProfile,
    grants: Array<{ points: number; kind: string; amount: number }>,
  ) => {
    setProfile(next);
    grants.forEach((g) =>
      toast.success(
        `You reached ${g.points.toLocaleString()} points and unlocked ${g.amount} ${formatReward(g.kind)}. Use it in AI Studio.`,
      ),
    );
  };
  const milestone = nextMilestone(profile.points);
  if (active === 'whack-a-mole') return <WhackAMole key={user?.uid} profile={profile} onExit={()=>setActive(null)} onVerified={verified}/>;
  if (active === 'one-more-floor') return <OneMoreFloor profile={profile} onExit={()=>setActive(null)} onVerified={verified}/>;
  if (active === 'sound-sling') return <SoundSlingGame profile={profile} onExit={()=>setActive(null)} onVerified={verified}/>;
  if (active === "release-day")
    return (
      <ReleaseDaySimulator
        profile={profile}
        onExit={() => setActive(null)}
        onVerified={verified}
      />
    );
  if (active === "musicinsta-piano")
    return (
      <MusicInstaPiano
        profile={profile}
        onExit={() => setActive(null)}
        onVerified={verified}
      />
    );
  if (active === "memory-heist")
    return (
      <MemoryHeistV2
        profile={profile}
        onExit={() => setActive(null)}
        onVerified={verified}
      />
    );
  if (active === "flappy")
    return (
      <FlappyGameV2
        profile={profile}
        onExit={() => setActive(null)}
        onVerified={verified}
      />
    );
  return (
    <main className="min-h-screen pb-28">
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 px-4 py-4 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3">
          <Gamepad2 className="h-7 w-7 text-primary" />
          <div>
            <h1 className="text-xl font-bold">MusicInsta Games</h1>
            <p className="text-xs text-muted-foreground">
              Play, learn and earn verified reward points.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="ml-auto"
            onClick={() => {
              toast.info(
                "Open a chat and tap the game controller to send a challenge.",
              );
              navigate("/messages");
            }}
          >
            <Gamepad2 className="mr-1 h-4 w-4" />
            Challenge a friend
          </Button>
        </div>
      </header>
      <div className="mx-auto max-w-6xl space-y-7 p-4 sm:p-6">
        <section className="relative overflow-hidden rounded-3xl bg-slate-950 p-6 text-white shadow-2xl sm:p-9">
          <img
            src="/assets/games/release-simulator/ui/game-cover.webp"
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black via-black/70 to-transparent" />
          <div className="relative max-w-2xl">
            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider">
              Featured flagship game
            </span>
            <h2 className="mt-4 text-3xl font-black sm:text-5xl">
              Release Day Simulator
            </h2>
            <p className="mt-3 max-w-xl text-white/80">
              Manage six genuinely different campaigns—from your first single to
              a regional strategy and release-day recovery.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button size="lg" onClick={() => setActive("release-day")}>
                <Play className="mr-2 h-4 w-4" />
                {profile.progress["release-day"]
                  ? "Continue playing"
                  : "Start campaign"}
              </Button>
              <span className="self-center text-sm text-white/70">
                6 workspaces · seeded consequences · replay variants
              </span>
            </div>
          </div>
        </section>
        <section className="grid gap-4 lg:grid-cols-[1fr_340px]">
          <div>
            <h2 className="mb-3 text-xl font-bold">Game catalogue</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {GAME_CATALOGUE.map((game, index) => {
                const progress = profile.progress[game.id];
                return (
                  <motion.button
                    key={game.id}
                    initial={reduce ? false : { opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.04 }}
                    onClick={() =>
                      game.playable
                        ? setActive(game.id as ActiveGame)
                        : setComing(game)
                    }
                    className="group min-h-48 overflow-hidden rounded-2xl border border-border bg-card text-left shadow-sm outline-none transition focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <div
                      className={`relative h-24 overflow-hidden bg-gradient-to-br ${game.colour} p-4 text-white`}
                    >
                      {game.cover ? (
                        <>
                          <img
                            src={game.cover}
                            alt=""
                            className={`absolute inset-0 h-full w-full transition duration-500 group-hover:scale-[1.02] ${game.id === "flappy" ? "object-fill bg-[#10061f]" : "object-cover"}`}
                          />
                          <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/30 to-black/45" />
                        </>
                      ) : null}
                      <div className="relative flex justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider drop-shadow">
                          {game.difficulty}
                        </span>
                        <span
                          className={`rounded-full px-2 py-1 text-[10px] font-bold backdrop-blur ${game.playable ? "bg-emerald-400/35" : "bg-black/25"}`}
                        >
                          {game.playable ? "Playable" : "Coming soon"}
                        </span>
                      </div>
                      <Gamepad2 className="relative mt-3 h-8 w-8 drop-shadow" />
                    </div>
                    <div className="p-4">
                      <h3 className="font-bold">
                        {index + 1}. {game.title}
                      </h3>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {game.summary}
                      </p>
                      {game.playable && (
                        <p className="mt-3 text-xs font-medium text-primary">
                          Level {progress?.unlocked || 1} unlocked · Best{" "}
                          {progress?.best || 0}
                        </p>
                      )}
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>
          <aside className="h-fit rounded-2xl border border-primary/25 bg-primary/5 p-5">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-primary" />
              <h2 className="font-bold">Verified rewards</h2>
            </div>
            {loading ? (
              <div className="mt-4 h-20 animate-pulse rounded-xl bg-muted" />
            ) : (
              <>
                <p className="mt-4 text-3xl font-black">
                  {profile.points.toLocaleString()}{" "}
                  <span className="text-sm font-medium text-muted-foreground">
                    points
                  </span>
                </p>
                {milestone ? (
                  <>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full bg-primary"
                        style={{
                          width: `${Math.min(100, (profile.points / milestone.points) * 100)}%`,
                        }}
                      />
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {(milestone.points - profile.points).toLocaleString()} to
                      1 {formatReward(milestone.kind)}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-sm text-emerald-500">
                    All initial milestones completed.
                  </p>
                )}
                <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                  {Object.entries(profile.promotionalCredits).map(
                    ([key, value]) => (
                      <div key={key} className="rounded-xl bg-background p-2">
                        <b className="block text-base">{value}</b>
                        {key === "fullSongs" ? "songs" : key}
                      </div>
                    ),
                  )}
                </div>
                <p className="mt-4 text-xs text-muted-foreground">
                  Game scores, reward points and AI credits are separate. Repeat
                  rewards are capped at {DAILY_REPEAT_CAP} points per UTC day.
                </p>
              </>
            )}
          </aside>
        </section>
      </div>
      <AnimatePresence>
        {coming && (
          <div
            className="fixed inset-0 z-[100] grid place-items-center bg-black/70 p-4"
            onClick={() => setComing(null)}
          >
            <motion.section
              role="dialog"
              aria-modal="true"
              aria-labelledby="coming-title"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-border bg-background p-5"
            >
              <div className="flex justify-between">
                <div>
                  <span className="text-xs font-bold uppercase text-primary">
                    Coming soon
                  </span>
                  <h2 id="coming-title" className="mt-1 text-2xl font-bold">
                    {coming.title}
                  </h2>
                </div>
                <button
                  aria-label="Close"
                  onClick={() => setComing(null)}
                  className="h-11 w-11 rounded-full hover:bg-muted"
                >
                  <X className="mx-auto h-5 w-5" />
                </button>
              </div>
              <p className="mt-4 text-muted-foreground">
                {coming.summary}{" "}
                {coming.id === "stack"
                  ? "Tap, click or press Space to place moving blocks; misaligned edges will be trimmed."
                  : coming.id === "2048"
                    ? "Swipe or use arrow keys to combine tiles."
                    : coming.id === "whack-a-mole"
                      ? "Tap or click targets in time with the music."
                      : "This original MusicInsta game is planned for a future update."}
              </p>
              <Button className="mt-5 w-full" onClick={() => setComing(null)}>
                Got it
              </Button>
            </motion.section>
          </div>
        )}
      </AnimatePresence>
    </main>
  );
}

function GameShell({
  title,
  onExit,
  children,
}: {
  title: string;
  onExit: () => void;
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-screen bg-background pb-12">
      <header className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur">
        <Button variant="ghost" size="icon" onClick={onExit}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <h1 className="font-bold">{title}</h1>
      </header>
      <div className="mx-auto max-w-5xl p-4 sm:p-6">{children}</div>
    </main>
  );
}

function LegacyReleaseDayGame({
  profile,
  onExit,
  onVerified,
}: {
  profile: GameProfile;
  onExit: () => void;
  onVerified: (p: GameProfile, g: RewardGrant[]) => void;
}) {
  const unlocked = Math.min(6, profile.progress["release-day"]?.unlocked || 1);
  const [level, setLevel] = useState(unlocked);
  const [phase, setPhase] = useState<"setup" | "intro" | "play" | "result">(
    "setup",
  );
  const [name, setName] = useState("");
  const [genre, setGenre] = useState("Amapiano");
  const [setting, setSetting] = useState("University town");
  const [language, setLanguage] = useState("Code-switching");
  const [budget, setBudget] = useState(6000);
  const [seed, setSeed] = useState("");
  const [session, setSession] = useState("");
  const [state, setState] = useState<ReleaseState>(() =>
    initialReleaseState(6000),
  );
  const started = useRef(0);
  const events = useMemo(
    () => campaignEvents(seed || "preview", level),
    [seed, level],
  );
  const result = useMemo(() => releaseResult(state), [state]);
  const start = async () => {
    if (!name.trim()) return toast.error("Add your artist name.");
    const localSeed = `${name}-${genre}-${level}`;
    try {
      const s = await createGameSession("release-day", level, localSeed);
      setSeed(s.seed);
      setSession(s.sessionId);
    } catch {
      setSeed(localSeed);
      toast.info(
        "Playing offline. Reward verification will be available when the server reconnects.",
      );
    }
    setState(initialReleaseState(budget));
    started.current = Date.now();
    setPhase("intro");
  };
  const choose = (id: string) => {
    const event = events[state.turn],
      choice = event.choices.find((c) => c.id === id);
    if (!choice) return;
    if (choice.cost > state.budget)
      return toast.error(
        "That choice is outside the remaining fictional budget.",
      );
    const next = applyReleaseChoice(state, event, choice);
    setState(next);
    if (next.turn >= events.length) setPhase("result");
  };
  const verify = async () => {
    if (!session)
      return toast.info(
        "Reward verification pending. Reconnect and replay this campaign to earn verified points.",
      );
    try {
      const response = await submitGameResult({
        sessionId: session,
        game: "release-day",
        level,
        score: result.score,
        durationMs: Date.now() - started.current,
        completed: true,
        actions: state.history.map(
          (h) =>
            events
              .find((e) => e.title === h.situation)
              ?.choices.find((c) => c.label === h.choice)?.id || "unknown",
        ),
      });
      onVerified(response.profile, response.milestones);
      toast.success(`${response.pointsAwarded} verified reward points earned.`);
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Reward verification pending.",
      );
    }
  };
  const releaseOptions: ReleaseOption[] = [
    {
      label: "Genre",
      value: genre,
      setter: setGenre,
      options: ["Amapiano", "Hip Hop", "Afro House", "R&B", "Maskandi"],
    },
    {
      label: "Setting",
      value: setting,
      setter: setSetting,
      options: ["University town", "Township", "Smaller town", "Major city"],
    },
    {
      label: "Release language",
      value: language,
      setter: setLanguage,
      options: ["English", "isiXhosa", "isiZulu", "Code-switching"],
    },
  ];
  if (phase === "setup")
    return (
      <GameShell title="Release Day Simulator" onExit={onExit}>
        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <section className="rounded-2xl border bg-card p-5">
            <h2 className="text-2xl font-bold">Artist setup</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              All budgets, streams, turnout and income are fictional gameplay
              estimates—not forecasts or current industry prices.
            </p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium">
                Artist name
                <Input
                  className="mt-1"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={40}
                />
              </label>
              {releaseOptions.map(({ label, value, setter, options }) => (
                <label key={label} className="text-sm font-medium">
                  {label}
                  <select
                    className="mt-1 h-10 w-full rounded-md border bg-background px-3"
                    value={value}
                    onChange={(e) => setter(e.target.value)}
                  >
                    {options.map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </select>
                </label>
              ))}
              <label className="text-sm font-medium">
                Starting scenario
                <select
                  className="mt-1 h-10 w-full rounded-md border bg-background px-3"
                  value={budget}
                  onChange={(e) => setBudget(Number(e.target.value))}
                >
                  <option value="8000">Supported start · R8,000</option>
                  <option value="6000">Independent start · R6,000</option>
                  <option value="4000">Lean start · R4,000</option>
                </select>
              </label>
            </div>
            <Button
              size="lg"
              className="mt-5 w-full"
              onClick={() => void start()}
            >
              Prepare campaign
            </Button>
          </section>
          <aside className="rounded-2xl border bg-muted/25 p-5">
            <h3 className="font-bold">Campaigns</h3>
            <div className="mt-3 space-y-2">
              {RELEASE_CAMPAIGNS.map((c, i) => (
                <button
                  key={c}
                  disabled={i + 1 > unlocked}
                  onClick={() => setLevel(i + 1)}
                  className={`w-full rounded-xl border p-3 text-left text-sm ${level === i + 1 ? "border-primary bg-primary/10" : ""} disabled:opacity-40`}
                >
                  <b>
                    {i + 1}. {c}
                  </b>
                  <span className="block text-xs text-muted-foreground">
                    {i + 1 > unlocked ? "Locked" : "Available"}
                  </span>
                </button>
              ))}
            </div>
          </aside>
        </div>
      </GameShell>
    );
  if (phase === "intro")
    return (
      <GameShell title={RELEASE_CAMPAIGNS[level - 1]} onExit={onExit}>
        <section className="mx-auto max-w-xl rounded-2xl border bg-card p-6">
          <Sparkles className="h-8 w-8 text-primary" />
          <h2 className="mt-3 text-2xl font-bold">Practice introduction</h2>
          <p className="mt-3 text-muted-foreground">
            You will make seven short decisions across preparation, promotion,
            release day and follow-up. Known costs are shown before every
            choice. Outcomes reward balanced preparation, audience fit, trust
            and adaptability—not streams alone.
          </p>
          <Button className="mt-6 w-full" onClick={() => setPhase("play")}>
            Start turn 1
          </Button>
        </section>
      </GameShell>
    );
  if (phase === "result")
    return (
      <GameShell title="Campaign result" onExit={onExit}>
        <section className="mx-auto max-w-3xl space-y-5">
          <div className="rounded-3xl bg-gradient-to-br from-primary to-purple-800 p-7 text-white">
            <p className="text-sm uppercase tracking-widest">Overall score</p>
            <p className="text-6xl font-black">{result.score}</p>
            <p className="mt-2">
              {result.score >= 75
                ? "A prepared, audience-aware release with resilient trust."
                : "A promising release with clear lessons for the next campaign."}
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-5">
            {Object.entries(result.components).map(([k, v]) => (
              <div key={k} className="rounded-xl border p-3">
                <b className="text-xl">{v}</b>
                <span className="block text-xs capitalize text-muted-foreground">
                  {k}
                </span>
              </div>
            ))}
          </div>
          <div className="rounded-2xl border p-5">
            <h3 className="font-bold">Fictional campaign estimates</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              {result.streams.toLocaleString()} streams · {result.turnout}{" "}
              attendees · R{result.income.toLocaleString()} income. These are
              gameplay estimates only.
            </p>
            <h3 className="mt-4 font-bold">
              Three lessons from your decisions
            </h3>
            <ul className="mt-2 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
              {result.lessons.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
            <p className="mt-4 text-sm">
              <b>Stronger replay:</b> {result.suggestion}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => void verify()}>
              Verify result and rewards
            </Button>
            <Button variant="outline" onClick={() => setPhase("setup")}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Replay
            </Button>
          </div>
        </section>
      </GameShell>
    );
  const event = events[state.turn];
  return (
    <GameShell title={RELEASE_CAMPAIGNS[level - 1]} onExit={onExit}>
      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <section>
          <div className="mb-4 flex gap-1">
            {events.map((_, i) => (
              <div
                key={i}
                className={`h-2 flex-1 rounded ${i <= state.turn ? "bg-primary" : "bg-muted"}`}
              />
            ))}
          </div>
          <p className="text-sm text-primary">
            Turn {state.turn + 1} of {events.length}
          </p>
          <h2 className="mt-1 text-3xl font-bold">{event.title}</h2>
          <p className="mt-3 text-muted-foreground">{event.body}</p>
          <div className="mt-5 grid gap-3">
            {event.choices.map((c) => (
              <button
                key={c.id}
                onClick={() => choose(c.id)}
                disabled={c.cost > state.budget}
                className="rounded-2xl border bg-card p-4 text-left transition hover:border-primary disabled:opacity-40"
              >
                <div className="flex justify-between gap-3">
                  <b>{c.label}</b>
                  <span className="shrink-0 text-sm">R{c.cost}</span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{c.detail}</p>
                <p className="mt-2 text-xs text-primary">
                  Time {c.energy} · Readiness {c.readiness >= 0 ? "+" : ""}
                  {c.readiness} · Interest {c.interest >= 0 ? "+" : ""}
                  {c.interest} · Trust {c.trust >= 0 ? "+" : ""}
                  {c.trust}
                </p>
              </button>
            ))}
          </div>
        </section>
        <ResourcePanel state={state} />
      </div>
    </GameShell>
  );
}
function ResourcePanel({ state }: { state: ReleaseState }) {
  return (
    <aside className="h-fit rounded-2xl border bg-card p-4">
      <h3 className="font-bold">Release resources</h3>
      <p className="mt-3 text-2xl font-black">
        R{state.budget.toLocaleString()}
      </p>
      <p className="text-xs text-muted-foreground">
        fictional budget remaining
      </p>
      {[
        ["Energy", state.energy],
        ["Song readiness", state.readiness],
        ["Audience interest", state.interest],
        ["Fan trust", state.trust],
      ].map(([k, v]) => (
        <div key={String(k)} className="mt-4">
          <div className="flex justify-between text-xs">
            <span>{k}</span>
            <b>{v}</b>
          </div>
          <div className="mt-1 h-2 rounded bg-muted">
            <div
              className="h-full rounded bg-primary"
              style={{ width: `${v}%` }}
            />
          </div>
        </div>
      ))}
      <details className="mt-5">
        <summary className="cursor-pointer text-sm font-semibold">
          Campaign history
        </summary>
        <div className="mt-2 space-y-2 text-xs text-muted-foreground">
          {state.history.map((h, i) => (
            <p key={i}>
              <b>{h.situation}:</b> {h.choice}
            </p>
          ))}
        </div>
      </details>
    </aside>
  );
}

function MemoryHeist({
  profile,
  onExit,
  onVerified,
}: {
  profile: GameProfile;
  onExit: () => void;
  onVerified: (p: GameProfile, g: RewardGrant[]) => void;
}) {
  const unlocked = Math.min(
    12,
    profile.progress["memory-heist"]?.unlocked || 1,
  );
  const [level, setLevel] = useState(unlocked);
  const [practice, setPractice] = useState(false);
  const [phase, setPhase] = useState<"intro" | "preview" | "play" | "result">(
    "intro",
  );
  const [tiles, setTiles] = useState<
    Array<{
      key: number;
      pair: number;
      face: string;
      alt: string;
      matched: boolean;
      open: boolean;
    }>
  >([]);
  const [moves, setMoves] = useState(0);
  const [lock, setLock] = useState(false);
  const [session, setSession] = useState("");
  const flips = useRef<number[]>([]);
  const timers = useRef<number[]>([]);
  const started = useRef(0);
  const config = MEMORY_LEVELS[level - 1];
  useEffect(() => () => timers.current.forEach(window.clearTimeout), []);
  const begin = async () => {
    timers.current.forEach(window.clearTimeout);
    const faces = MEMORY_IMAGES.slice(0, config.pairs);
    await Promise.all(
      faces.map(
        ([src]) =>
          new Promise<void>((resolve) => {
            const image = new Image();
            image.onload = () => resolve();
            image.onerror = () => resolve();
            image.src = src;
          }),
      ),
    );
    const shuffled = [...faces, ...faces]
      .map((f, i) => ({
        key: i,
        pair: i % config.pairs,
        face: f[0],
        alt: f[1],
        matched: false,
        open: true,
      }))
      .sort(
        (a, b) =>
          ((a.key * 37 + level * 13) % 101) - ((b.key * 37 + level * 13) % 101),
      );
    setTiles(shuffled);
    setMoves(0);
    flips.current = [];
    if (!practice)
      try {
        const s = await createGameSession(
          "memory-heist",
          level,
          `memory-${level}`,
        );
        setSession(s.sessionId);
      } catch {
        setSession("");
      }
    setPhase("preview");
    started.current = Date.now();
    timers.current = [
      window.setTimeout(() => {
        setTiles((t) => t.map((x) => ({ ...x, open: false })));
        setPhase("play");
      }, config.preview * 1000),
    ];
  };
  const flip = (index: number) => {
    if (lock || phase !== "play") return;
    const tile = tiles[index];
    if (tile.open || tile.matched) return;
    const open = tiles.map((t, i) => (i === index ? { ...t, open: true } : t));
    flips.current.push(index);
    setTiles(open);
    const shown = open
      .map((t, i) => (t.open && !t.matched ? i : -1))
      .filter((i) => i >= 0);
    if (shown.length < 2) return;
    setMoves((m) => m + 1);
    setLock(true);
    timers.current.push(
      window.setTimeout(() => {
        setTiles((current) => {
          const [a, b] = shown;
          const match = current[a].pair === current[b].pair;
          const next = current.map((t, i) =>
            i === a || i === b ? { ...t, open: match, matched: match } : t,
          );
          if (next.every((t) => t.matched)) setPhase("result");
          return next;
        });
        setLock(false);
      }, 650),
    );
  };
  const score = Math.max(
    100,
    level * 180 - moves * 8 - Math.round((Date.now() - started.current) / 1000),
  );
  const verify = async () => {
    if (practice)
      return toast.info("Practice mode does not award reward points.");
    if (!session) return toast.info("Reward verification pending.");
    try {
      const r = await submitGameResult({
        sessionId: session,
        game: "memory-heist",
        level,
        score,
        durationMs: Date.now() - started.current,
        completed: true,
        actions: flips.current,
      });
      onVerified(r.profile, r.milestones);
      toast.success(`${r.pointsAwarded} verified points earned.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Verification pending.");
    }
  };
  return (
    <GameShell title="Memory Heist" onExit={onExit}>
      {phase === "intro" ? (
        <section className="mx-auto max-w-2xl rounded-2xl border bg-card p-6">
          <h2 className="text-2xl font-bold">Level {level}</h2>
          <p className="mt-2 text-muted-foreground">
            Study {config.pairs} image pairs for {config.preview.toFixed(1)}{" "}
            seconds, then recover them with as few moves as possible.
          </p>
          <label className="mt-4 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={practice}
              onChange={(e) => setPractice(e.target.checked)}
            />{" "}
            Relaxed practice mode (no timer, no reward points)
          </label>
          <div className="mt-5 flex flex-wrap gap-2">
            {MEMORY_LEVELS.map((x) => (
              <button
                key={x.level}
                disabled={x.level > unlocked}
                onClick={() => setLevel(x.level)}
                className={`h-11 w-11 rounded-xl border ${level === x.level ? "border-primary bg-primary/10" : ""} disabled:opacity-30`}
              >
                {x.level}
              </button>
            ))}
          </div>
          <Button
            size="lg"
            className="mt-5 w-full"
            onClick={() => void begin()}
          >
            Preview board
          </Button>
        </section>
      ) : phase === "result" ? (
        <section className="mx-auto max-w-lg rounded-2xl border bg-card p-6 text-center">
          <Award className="mx-auto h-10 w-10 text-primary" />
          <h2 className="mt-2 text-3xl font-bold">Heist complete</h2>
          <p className="mt-3">
            {moves} moves · Score {score}
          </p>
          <p className="text-sm text-muted-foreground">
            Accuracy{" "}
            {Math.round((config.pairs / Math.max(config.pairs, moves)) * 100)}%
          </p>
          <div className="mt-5 flex justify-center gap-3">
            {!practice && (
              <Button onClick={() => void verify()}>Verify rewards</Button>
            )}
            <Button variant="outline" onClick={() => setPhase("intro")}>
              Play again
            </Button>
          </div>
        </section>
      ) : (
        <>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <b>Level {level}</b>
              <p className="text-xs text-muted-foreground">
                {phase === "preview"
                  ? `Memorise the images · ${config.preview.toFixed(1)}s preview`
                  : `${moves} moves`}
              </p>
            </div>
            <Button variant="outline" onClick={() => setPhase("intro")}>
              Restart
            </Button>
          </div>
          <div
            className={`mx-auto grid max-w-3xl gap-2 ${config.pairs <= 4 ? "grid-cols-3 sm:grid-cols-4" : config.pairs <= 6 ? "grid-cols-4" : "grid-cols-4 sm:grid-cols-5"}`}
          >
            {tiles.map((t, i) => (
              <button
                key={t.key}
                aria-label={t.open ? t.alt : "Hidden MusicInsta tile"}
                disabled={lock || t.matched}
                onClick={() => flip(i)}
                className="relative aspect-square min-h-16 overflow-hidden rounded-xl border bg-gradient-to-br from-primary/20 to-purple-900/30 focus-visible:ring-2 focus-visible:ring-primary"
              >
                {t.open || t.matched ? (
                  <img
                    src={t.face}
                    alt={t.alt}
                    className="h-full w-full object-cover"
                    onError={(e) => {
                      e.currentTarget.src = "/musicinsta-default-cover.webp";
                    }}
                  />
                ) : (
                  <img
                    src="/musicinsta-universe-logo-v2.png"
                    alt=""
                    className="musicinsta-brand-logo h-full w-full object-contain p-3"
                  />
                )}
              </button>
            ))}
          </div>
        </>
      )}
    </GameShell>
  );
}

function LegacyFlappyGame({
  profile,
  onExit,
  onVerified,
}: {
  profile: GameProfile;
  onExit: () => void;
  onVerified: (p: GameProfile, g: RewardGrant[]) => void;
}) {
  const unlocked = Math.min(10, profile.progress.flappy?.unlocked || 1);
  const [level, setLevel] = useState(unlocked);
  const [endless, setEndless] = useState(false);
  const [status, setStatus] = useState<
    "intro" | "countdown" | "playing" | "paused" | "result"
  >("intro");
  const statusRef = useRef(status);
  const [score, setScore] = useState(0);
  const scoreRef = useRef(0);
  const [sound, setSound] = useState(false);
  const soundRef = useRef(sound);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useRef(0);
  const countdownTimer = useRef<number>();
  const game = useRef({
    y: 280,
    v: 0,
    obstacles: [] as Array<{ x: number; gap: number; passed: boolean }>,
    acc: 0,
    last: 0,
    flaps: [] as number[],
  });
  const session = useRef("");
  const started = useRef(0);
  const cfg = useMemo(
    () =>
      endless
        ? { ...FLAPPY_LEVELS[9], target: Number.POSITIVE_INFINITY }
        : FLAPPY_LEVELS[level - 1],
    [endless, level],
  );
  const draw = useCallback(() => {
    const c = canvas.current;
    if (!c) return;
    const x = c.getContext("2d");
    if (!x) return;
    x.clearRect(0, 0, 360, 560);
    const g = x.createLinearGradient(0, 0, 0, 560);
    g.addColorStop(0, "#211044");
    g.addColorStop(1, "#08050f");
    x.fillStyle = g;
    x.fillRect(0, 0, 360, 560);
    x.fillStyle = "#ec4899";
    for (const o of game.current.obstacles) {
      x.fillRect(o.x, 0, 52, o.gap - cfg.gap / 2);
      x.fillRect(o.x, o.gap + cfg.gap / 2, 52, 560);
      x.fillStyle = "#f9a8d4";
      x.fillRect(o.x - 4, o.gap - cfg.gap / 2 - 14, 60, 14);
      x.fillRect(o.x - 4, o.gap + cfg.gap / 2, 60, 14);
      x.fillStyle = "#ec4899";
    }
    x.save();
    x.translate(82, game.current.y);
    x.fillStyle = "#f472b6";
    x.beginPath();
    x.arc(0, 0, 18, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = "white";
    x.font = "bold 20px sans-serif";
    x.fillText("♫", -9, 7);
    x.restore();
    x.fillStyle = "white";
    x.font = "bold 24px sans-serif";
    x.fillText(String(scoreRef.current), 170, 40);
  }, [cfg.gap]);
  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    if (countdownTimer.current) window.clearTimeout(countdownTimer.current);
  }, []);
  const finish = useCallback(() => {
    stop();
    setStatus("result");
  }, [stop]);
  const loop = useCallback(
    (now: number) => {
      const s = game.current;
      if (!s.last) s.last = now;
      const dt = Math.min(0.05, (now - s.last) / 1000);
      s.last = now;
      s.acc += dt;
      while (s.acc >= 1 / 120) {
        s.v += 760 / 120;
        s.y += s.v / 120;
        for (const o of s.obstacles) o.x -= cfg.speed / 120;
        if (
          !s.obstacles.length ||
          s.obstacles[s.obstacles.length - 1].x < 360 - cfg.spacing
        ) {
          const previous = s.obstacles.at(-1)?.gap || 280;
          const variation = ((s.obstacles.length * 73 + level * 41) % 121) - 60;
          s.obstacles.push({
            x: 390,
            gap: Math.max(145, Math.min(415, previous + variation * 0.55)),
            passed: false,
          });
        }
        s.obstacles = s.obstacles.filter((o) => o.x > -70);
        for (const o of s.obstacles) {
          if (!o.passed && o.x + 52 < 64) {
            o.passed = true;
            scoreRef.current += 1;
            setScore(scoreRef.current);
          }
          if (
            82 + 14 > o.x &&
            82 - 14 < o.x + 52 &&
            (s.y - 14 < o.gap - cfg.gap / 2 || s.y + 14 > o.gap + cfg.gap / 2)
          )
            return finish();
        }
        if (s.y < 15 || s.y > 545) return finish();
        s.acc -= 1 / 120;
      }
      draw();
      frame.current = requestAnimationFrame(loop);
    },
    [cfg.gap, cfg.spacing, cfg.speed, draw, finish, level],
  );
  const start = async () => {
    stop();
    if (!endless) {
      try {
        const s = await createGameSession("flappy", level, `flappy-${level}`);
        session.current = s.sessionId;
      } catch {
        session.current = "";
      }
    } else session.current = "";
    game.current = {
      y: 280,
      v: 0,
      obstacles: [{ x: 390, gap: 280, passed: false }],
      acc: 0,
      last: 0,
      flaps: [],
    };
    scoreRef.current = 0;
    setScore(0);
    started.current = Date.now();
    setStatus("countdown");
    countdownTimer.current = window.setTimeout(() => {
      setStatus("playing");
      frame.current = requestAnimationFrame(loop);
    }, 900);
  };
  useEffect(() => {
    statusRef.current = status;
  }, [status]);
  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);
  const flap = useCallback(() => {
    if (statusRef.current !== "playing") return;
    game.current.v = -300;
    game.current.flaps.push(Date.now() - started.current);
    if (soundRef.current) {
      const audio = new AudioContext();
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.frequency.value = 520;
      gain.gain.setValueAtTime(0.035, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.08);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start();
      oscillator.stop(audio.currentTime + 0.08);
      oscillator.onended = () => void audio.close();
    }
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        flap();
      }
    };
    window.addEventListener("keydown", key);
    const vis = () => {
      if (document.hidden && statusRef.current === "playing") {
        stop();
        setStatus("paused");
      }
    };
    document.addEventListener("visibilitychange", vis);
    return () => {
      stop();
      window.removeEventListener("keydown", key);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [flap, stop]);
  const resume = () => {
    stop();
    setStatus("countdown");
    countdownTimer.current = window.setTimeout(() => {
      game.current.last = 0;
      setStatus("playing");
      frame.current = requestAnimationFrame(loop);
    }, 900);
  };
  const verify = async () => {
    if (endless) return;
    if (!session.current) return toast.info("Reward verification pending.");
    try {
      const r = await submitGameResult({
        sessionId: session.current,
        game: "flappy",
        level,
        score,
        durationMs: Date.now() - started.current,
        completed: score >= cfg.target,
        actions: game.current.flaps,
      });
      onVerified(r.profile, r.milestones);
      toast.success(`${r.pointsAwarded} verified points earned.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Verification pending.");
    }
  };
  useEffect(draw, [draw, status]);
  return (
    <GameShell title="Flappy Bird · MusicInsta" onExit={onExit}>
      <div className="grid gap-5 lg:grid-cols-[minmax(560px,1fr)_300px] lg:items-start">
        <section>
          <div
            onPointerDown={(e) => {
              e.preventDefault();
              flap();
            }}
            className="relative mx-auto aspect-[360/560] max-h-[80vh] w-full max-w-[520px] touch-none overflow-hidden rounded-2xl border-2 border-primary/40 bg-black xl:max-w-[580px] 2xl:max-w-[640px]"
          >
            <canvas
              ref={canvas}
              width={360}
              height={560}
              className="h-full w-full"
            />
            {status !== "playing" && (
              <div className="absolute inset-0 grid place-items-center bg-black/45 p-6 text-center text-white">
                <div>
                  {status === "intro" ? (
                    <>
                      <h2 className="text-3xl font-black">
                        {endless ? "Endless mode" : `Level ${level}`}
                      </h2>
                      <p className="mt-2">
                        {endless
                          ? "Keep flying for your highest score. Endless mode is for practice and does not award points."
                          : `Pass ${cfg.target} obstacle pairs.`}{" "}
                        Tap, click or press Space to flap.
                      </p>
                      <Button
                        className="mt-5"
                        onClick={(e) => {
                          e.stopPropagation();
                          void start();
                        }}
                      >
                        Start
                      </Button>
                    </>
                  ) : status === "countdown" ? (
                    <p className="text-5xl font-black">Ready…</p>
                  ) : status === "paused" ? (
                    <>
                      <Pause className="mx-auto h-10 w-10" />
                      <h2 className="mt-2 text-2xl font-bold">Paused</h2>
                      <Button
                        className="mt-4"
                        onClick={(e) => {
                          e.stopPropagation();
                          resume();
                        }}
                      >
                        Resume
                      </Button>
                    </>
                  ) : (
                    <>
                      <h2 className="text-3xl font-black">Score {score}</h2>
                      <p className="mt-2">
                        {endless
                          ? "Endless run complete."
                          : score >= cfg.target
                            ? "Level cleared!"
                            : "Keep practising the rhythm."}
                      </p>
                      <div className="mt-4 flex gap-2">
                        <Button
                          onClick={(e) => {
                            e.stopPropagation();
                            void start();
                          }}
                        >
                          Restart
                        </Button>
                        {!endless && score >= cfg.target && (
                          <Button
                            variant="secondary"
                            onClick={(e) => {
                              e.stopPropagation();
                              void verify();
                            }}
                          >
                            Verify rewards
                          </Button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
        <aside className="rounded-2xl border bg-card p-4">
          <h3 className="font-bold">Level progression</h3>
          <div className="mt-3 grid grid-cols-5 gap-2">
            {FLAPPY_LEVELS.map((x) => (
              <button
                key={x.level}
                disabled={x.level > unlocked || status === "playing"}
                onClick={() => {
                  setEndless(false);
                  setLevel(x.level);
                  setStatus("intro");
                }}
                className={`h-11 rounded-xl border ${!endless && level === x.level ? "border-primary bg-primary/10" : ""} disabled:opacity-30`}
              >
                {x.level}
              </button>
            ))}
          </div>
          {unlocked >= 3 && (
            <Button
              variant={endless ? "default" : "outline"}
              disabled={status === "playing"}
              className="mt-3 w-full"
              onClick={() => {
                setEndless(true);
                setStatus("intro");
              }}
            >
              Endless mode
            </Button>
          )}
          <p className="mt-4 text-sm text-muted-foreground">
            {endless ? "No target · " : `Target: ${cfg.target} · `}Gap:{" "}
            {cfg.gap}px · Fixed 120 Hz simulation. Device refresh rate does not
            change difficulty.
          </p>
          <button
            onClick={() => setSound((v) => !v)}
            className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl border"
          >
            {sound ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
            Sound {sound ? "on" : "off"}
          </button>
          {status === "playing" && (
            <Button
              variant="outline"
              className="mt-3 w-full"
              onClick={() => {
                stop();
                setStatus("paused");
              }}
            >
              <Pause className="mr-2 h-4 w-4" />
              Pause
            </Button>
          )}
        </aside>
      </div>
    </GameShell>
  );
}
