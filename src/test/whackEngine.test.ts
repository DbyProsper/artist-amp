import { describe, expect, it } from "vitest";
import {
  whackChart,
  replayWhack,
  WHACK_MAX_SCORE,
  WHACK_TARGET_COUNT,
} from "@/lib/games/whackEngine";
const chart = whackChart("studio-fixture-v1");
const sequence = [
  3, 4, 1, 2, 5, 0, 1, 5, 3, 5, 2, 0, 4, 5, 4, 2, 0, 2, 0, 3, 4, 5, 3, 0, 3, 1,
  0, 1, 2, 0, 1, 4, 0, 5, 4, 5, 2, 4, 2, 4, 5, 2, 4, 0, 1, 0, 1, 4, 0, 1, 3, 0,
  1, 4, 1, 5, 2, 4, 3, 5, 1, 4, 5, 2,
];
describe("Whack-a-Mole shared replay rules", () => {
  it("matches the complete server seed fixture and section counts", () => {
    expect(chart.map((t) => t.socket)).toEqual(sequence);
    expect(
      [0, 1, 2].map((s) => chart.filter((t) => t.section === s).length),
    ).toEqual([8, 32, 24]);
    expect(new Set(sequence.slice(0, 6)).size).toBe(6);
    expect(WHACK_TARGET_COUNT).toBe(64);
    expect(WHACK_MAX_SCORE).toBe(9600);
    for (let i = 1; i < chart.length; i++) {
      const p = chart[i - 1],
        t = chart[i];
      expect(t.socket).not.toBe(p.socket);
      if (t.at - p.at === 500) {
        expect(Math.abs((t.socket % 3) - (p.socket % 3))).toBeLessThanOrEqual(
          1,
        );
        expect(
          Math.abs(Math.floor(t.socket / 3) - Math.floor(p.socket / 3)),
        ).toBeLessThanOrEqual(1);
      }
    }
    expect(chart[63].at).toBe(63500);
  });
  it("replays a perfect round and an all-miss round", () => {
    const perfect = replayWhack(
      chart,
      chart.map((t) => ({ socket: t.socket, at: t.at })),
    );
    expect([
      perfect.score,
      perfect.hits,
      perfect.perfects,
      perfect.bestStreak,
    ]).toEqual([9600, 64, 64, 64]);
    const empty = replayWhack(chart, []);
    expect([empty.score, empty.hits, empty.misses, empty.bestStreak]).toEqual([
      0, 0, 64, 0,
    ]);
  });
  it.each([
    [-151, 0],
    [-150, 100],
    [-66, 100],
    [-65, 150],
    [0, 150],
    [65, 150],
    [66, 100],
    [180, 100],
    [181, 0],
  ])("judges the inclusive boundary %i ms as %i points", (at, score) => {
    expect(replayWhack(chart, [{ socket: chart[0].socket, at }]).score).toBe(
      score,
    );
  });
  it("resets streak on empty or distinct duplicate taps without losing score", () => {
    const inputs = [
      { socket: chart[0].socket, at: 0 },
      { socket: chart[0].socket, at: 1 },
      { socket: chart[1].socket, at: 2000 },
    ];
    const s = replayWhack(chart, inputs, 2100);
    expect([s.score, s.hits, s.bestStreak, s.streak]).toEqual([300, 2, 1, 1]);
    const other = replayWhack(
      chart,
      [
        { socket: 0, at: 0 },
        { socket: chart[0].socket, at: 0 },
      ],
      100,
    );
    expect(other.score).toBe(150);
  });
  it("resolves a press before expiring the exact late boundary and counts the final fill", () => {
    const s = replayWhack(
      chart,
      chart.map((t) => ({
        socket: t.socket,
        at: t.at + (t.id === 63 ? 180 : 0),
      })),
    );
    expect([s.score, s.hits, s.perfects, s.bestStreak]).toEqual([
      9550, 64, 63, 64,
    ]);
  });
});
