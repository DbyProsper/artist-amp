export const FLOOR_RULESET = "one-more-floor-v1";
export const BEAT_MS = 600;
export const WINDOW_MS = 140;
export const FLOORS = [
  {
    name: "Mic Check",
    layer: "Vocal pulse",
    payout: 120,
    beats: [0, 1, 2, 3],
    pads: [0, 1, 0, 1],
  },
  {
    name: "Brass Room",
    layer: "Saxophone",
    payout: 120,
    beats: [0, 1, 2, 3],
    pads: [1, 0, 1, 0],
  },
  {
    name: "String Room",
    layer: "Low strings",
    payout: 120,
    beats: [0, 1, 2, 3],
    pads: [0, 0, 1, 1],
  },
  {
    name: "Mix Room",
    layer: "Synth chords",
    payout: 120,
    beats: [0, 1, 2, 3],
    pads: [0, 1, 1, 0],
  },
  {
    name: "Keys Room",
    layer: "Electric keys",
    payout: 160,
    beats: [0, 1, 2.5, 3],
    pads: [0, 1, 0, 1],
  },
  {
    name: "Guitar Room",
    layer: "Muted guitar",
    payout: 200,
    beats: [0, 0.5, 2, 3],
    pads: [1, 0, 1, 0],
  },
  {
    name: "Drum Room",
    layer: "Full drum groove",
    payout: 240,
    beats: [0, 0.5, 1, 2.5, 3, 3.5],
    pads: [0, 1, 0, 1, 0, 1],
  },
  {
    name: "Rooftop",
    layer: "Piano lead",
    payout: 320,
    beats: [0, 1, 2, 3, 4, 4.5, 5, 5.5],
    pads: [0, 1, 0, 1, 0, 0, 0, 1],
  },
];
export type PadPress = { pad: number; at: number };
export const responseLength = (floor: number) =>
  FLOORS[floor - 1].beats.at(-1)! * BEAT_MS + 600;
export function judgeFloor(
  floor: number,
  presses: PadPress[],
): { clear: boolean; reason: string } {
  const chart = FLOORS[floor - 1];
  if (!chart) return { clear: false, reason: "Invalid floor" };
  for (let i = 0; i < presses.length; i++) {
    const p = presses[i];
    if (
      !Number.isInteger(p.at) ||
      !Number.isInteger(p.pad) ||
      ![0, 1].includes(p.pad) ||
      p.at < -500 ||
      p.at > 15000 ||
      (i > 0 && p.at < presses[i - 1].at)
    )
      return { clear: false, reason: "Invalid input" };
    if (i >= chart.beats.length) return { clear: false, reason: "Extra tap" };
    if (p.pad !== chart.pads[i]) return { clear: false, reason: "Wrong pad" };
    const delta = p.at - chart.beats[i] * BEAT_MS;
    if (delta < -WINDOW_MS) return { clear: false, reason: "Early" };
    if (delta > WINDOW_MS) return { clear: false, reason: "Late" };
  }
  return presses.length === chart.beats.length
    ? { clear: true, reason: "Floor cleared" }
    : { clear: false, reason: "Missed beat" };
}
