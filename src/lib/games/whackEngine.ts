/** Studio Socket Groove v1: 32 authored 4/4 bars at 120 BPM. */
export const WHACK_RULESET = "whack-a-mole-v1";
export const WHACK_DURATION = 64000;
export const WHACK_TIMING = {
  anticipation: 250,
  early: 150,
  late: 180,
  perfect: 65,
} as const;
export const WHACK_KEYS = ["a", "s", "d", "j", "k", "l"];
export const WHACK_SECTIONS = [
  { name: "Soundcheck", bar: 0, bars: 8 },
  { name: "In the Mix", bar: 8, bars: 16 },
  { name: "Final Chorus", bar: 24, bars: 8 },
] as const;
export type MoleTarget = {
  id: number;
  at: number;
  socket: number;
  section: number;
};
export type MolePress = { socket: number; at: number };
export function whackChart(seed: string): MoleTarget[] {
  let rng = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    rng ^= seed.charCodeAt(i);
    rng = Math.imul(rng, 16777619) >>> 0;
  }
  rng = rng || 1;
  const random = () => {
    rng ^= rng << 13;
    rng ^= rng >>> 17;
    rng ^= rng << 5;
    return (rng >>> 0) / 4294967296;
  };
  const intro = [0, 1, 2, 3, 4, 5];
  for (let i = 5; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [intro[i], intro[j]] = [intro[j], intro[i]];
  }
  const chart: MoleTarget[] = [];
  for (let bar = 0; bar < 32; bar++) {
    const beats =
      bar < 8
        ? [0]
        : bar < 24
          ? [0, 2]
          : (bar - 24) % 2 === 0
            ? [0, 2]
            : [0, 1, 2, 3];
    for (const beat of beats) {
      const at = (bar * 4 + beat) * 500,
        previous = chart[chart.length - 1];
      let socket = 0;
      if (chart.length < 6) socket = intro[chart.length];
      else {
        const options = [0, 1, 2, 3, 4, 5].filter(
          (s) =>
            s !== previous.socket &&
            (at - previous.at !== 500 ||
              (Math.abs((s % 3) - (previous.socket % 3)) <= 1 &&
                Math.abs(Math.floor(s / 3) - Math.floor(previous.socket / 3)) <=
                  1)),
        );
        socket = options[Math.floor(random() * options.length)];
      }
      chart.push({
        id: chart.length,
        at,
        socket,
        section: bar < 8 ? 0 : bar < 24 ? 1 : 2,
      });
    }
  }
  return chart;
}
export const WHACK_TARGET_COUNT = whackChart("count").length;
export const WHACK_MAX_SCORE = WHACK_TARGET_COUNT * 150;
export function replayWhack(
  chart: MoleTarget[],
  presses: MolePress[],
  now = WHACK_DURATION + 150,
) {
  const hitIds = new Set<number>(),
    missedIds = new Set<number>();
  let score = 0,
    hits = 0,
    perfects = 0,
    streak = 0,
    bestStreak = 0,
    last = "";
  const expire = (at: number) => {
    for (const target of chart)
      if (
        !hitIds.has(target.id) &&
        !missedIds.has(target.id) &&
        target.at + WHACK_TIMING.late < at
      ) {
        missedIds.add(target.id);
        streak = 0;
        last = "Miss";
      }
  };
  for (const press of presses) {
    if (press.at > now) break;
    expire(press.at);
    const target = chart.find(
      (t) =>
        !hitIds.has(t.id) &&
        !missedIds.has(t.id) &&
        t.socket === press.socket &&
        press.at >= t.at - WHACK_TIMING.early &&
        press.at <= t.at + WHACK_TIMING.late,
    );
    if (!target) {
      streak = 0;
      last = "Empty";
      continue;
    }
    hitIds.add(target.id);
    hits++;
    const perfect = Math.abs(press.at - target.at) <= WHACK_TIMING.perfect;
    if (perfect) perfects++;
    score += perfect ? 150 : 100;
    streak++;
    bestStreak = Math.max(bestStreak, streak);
    last = perfect ? "Perfect +150" : "Hit +100";
  }
  expire(now);
  return {
    score,
    hits,
    perfects,
    streak,
    bestStreak,
    misses: missedIds.size,
    hitIds,
    missedIds,
    last,
  };
}
