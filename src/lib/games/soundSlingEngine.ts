// Fixed 120 Hz rules; rounding and collision order are mirrored by the server.
export const SLING_RULESET = "sound-sling-v1";
export type Shot = { x: number; y: number };
export type Body = {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  kind: string;
};
export const SLING_LEVELS = [
  {
    name: "Soundcheck",
    hint: "Line up a direct hit on the gold light.",
    targets: [[790, 350]],
    props: [[750, 380, 80, 90, "case"]],
  },
  {
    name: "Echo Wall",
    hint: "Bank a low shot off the glowing angled panel.",
    targets: [[810, 205]],
    props: [[775, 235, 70, 235, "case"]],
  },
  {
    name: "Encore",
    hint: "Strike the tall stack. Falling cabinets can hit both lights.",
    targets: [
      [735, 441],
      [880, 441],
    ],
    props: [
      [780, 365, 64, 105, "speaker"],
      [775, 285, 76, 80, "case"],
      [765, 180, 90, 105, "speaker"],
    ],
  },
] as const;
export const quantize = (n: number) => Math.floor(n * 1000 + 0.5) / 1000;
export function newSling(level: number) {
  return {
    level,
    shots: 0,
    tick: 0,
    active: false,
    finished: false,
    orb: { x: 160, y: 355, vx: 0, vy: 0 },
    hit: [] as number[],
    banked: false,
    events: [] as string[],
    props: SLING_LEVELS[level - 1].props.map((p) => ({
      x: p[0],
      y: p[1],
      w: p[2],
      h: p[3],
      kind: p[4],
      vx: 0,
      vy: 0,
    })) as Body[],
  };
}
export type SlingWorld = ReturnType<typeof newSling>;
export function launchSling(w: SlingWorld, s: Shot) {
  if (
    w.active ||
    w.finished ||
    w.shots >= 3 ||
    !Number.isInteger(s.x) ||
    !Number.isInteger(s.y) ||
    s.x < 0 ||
    s.x > 100 ||
    s.y < -90 ||
    s.y > 90 ||
    s.x * s.x + s.y * s.y > 10000 ||
    s.x < 8
  )
    return false;
  w.shots++;
  w.tick = 0;
  w.active = true;
  w.banked = false;
  w.orb = { x: 160, y: 355, vx: s.x * 9, vy: s.y * 9 };
  return true;
}
export function slingScore(w: SlingWorld) {
  return (
    w.hit.length * 100 +
    (w.hit.length === SLING_LEVELS[w.level - 1].targets.length
      ? (3 - w.shots) * 50
      : 0)
  );
}
export function stepSling(w: SlingWorld) {
  w.events = [];
  if (!w.active) return;
  w.tick++;
  const o = w.orb;
  const dt = 1 / 120;
  o.vy = quantize(o.vy + 600 * dt);
  o.x = quantize(o.x + o.vx * dt);
  o.y = quantize(o.y + o.vy * dt);
  if (o.y > 455) {
    o.y = 455;
    o.vy = quantize(-Math.abs(o.vy) * 0.43);
    o.vx = quantize(o.vx * 0.78);
  }
  // Panel segment (590,320) -> (710,368); reflect along its actual normal.
  if (
    w.level === 2 &&
    o.x >= 580 &&
    o.x <= 720 &&
    Math.abs(o.y - 0.4 * o.x - 84) < 20 &&
    o.vy - 0.4 * o.vx > 0
  ) {
    const dot = (o.vy - 0.4 * o.vx) / 1.16;
    o.vx = quantize((o.vx + 0.8 * dot) * 0.9);
    o.vy = quantize((o.vy - 2 * dot) * 0.9);
    o.y -= 22;
    w.banked = true;
    w.events.push("bank");
  }
  for (const p of w.props) {
    if (
      o.x + 15 > p.x &&
      o.x - 15 < p.x + p.w &&
      o.y + 15 > p.y &&
      o.y - 15 < p.y + p.h &&
      Math.abs(o.vx) + Math.abs(o.vy) > 100
    ) {
      p.vx = quantize(o.vx * 0.65);
      p.vy = quantize(-Math.abs(o.vx) * 0.18);
      o.vx = quantize(-o.vx * 0.3);
      o.vy = quantize(o.vy * 0.5);
      w.events.push("thump");
    }
    if (p.vx || p.vy) {
      p.vy = quantize(p.vy + 600 * dt);
      p.x = quantize(p.x + p.vx * dt);
      p.y = quantize(p.y + p.vy * dt);
      if (p.y + p.h > 470) {
        p.y = 470 - p.h;
        p.vy = quantize(-p.vy * 0.2);
        p.vx = quantize(p.vx * 0.97);
      }
    }
  }
  // Falling cabinets transfer momentum to neighboring cabinets, in authored order.
  for (let i = 0; i < w.props.length; i++)
    for (let j = i + 1; j < w.props.length; j++) {
      const a = w.props[i],
        b = w.props[j];
      if (
        a.x < b.x + b.w &&
        a.x + a.w > b.x &&
        Math.abs(b.y + b.h - a.y) < 18 &&
        Math.abs(a.vx) > 40
      ) {
        b.vx = a.vx;
        b.vy = -60;
      }
    }
  SLING_LEVELS[w.level - 1].targets.forEach(([x, y], i) => {
    if (w.hit.includes(i)) return;
    const orb =
      Math.hypot(o.x - x, o.y - y) < 36 && Math.abs(o.vx) + Math.abs(o.vy) > 90;
    const prop = w.props.some(
      (p) =>
        Math.abs(p.vx) + Math.abs(p.vy) > 85 &&
        x > p.x - 22 &&
        x < p.x + p.w + 22 &&
        y > p.y - 22 &&
        y < p.y + p.h + 22,
    );
    if (orb || prop) {
      w.hit.push(i);
      w.events.push("chime");
    }
  });
  if (w.hit.length === SLING_LEVELS[w.level - 1].targets.length) {
    w.active = false;
    w.finished = true;
    return;
  }
  if (
    w.tick >= 720 ||
    (w.tick > 180 &&
      (o.x > 1100 || o.x < -100) &&
      w.props.every((p) => Math.abs(p.vx) < 15))
  ) {
    w.active = false;
    w.finished = w.shots === 3;
    w.orb = { x: 160, y: 355, vx: 0, vy: 0 };
  }
}
export function replaySling(level: number, shots: Shot[]) {
  const w = newSling(level);
  for (const shot of shots) {
    if (!launchSling(w, shot)) throw new Error("Invalid launch");
    for (let i = 0; i < 720 && w.active; i++) stepSling(w);
  }
  return w;
}
