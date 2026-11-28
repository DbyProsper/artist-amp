import { describe, it, expect } from "vitest";
import {
  newSling,
  launchSling,
  replaySling,
  slingScore,
  stepSling,
} from "@/lib/games/soundSlingEngine";
describe("Sound Sling browser/server fixtures", () => {
  it('resolves the whole final-shot collapse before declaring loss',()=>{
    const w=replaySling(3,[{x:8,y:0},{x:8,y:0},{x:35,y:-60}]);
    expect(w.hit).toHaveLength(2);expect(w.finished).toBe(true);expect(slingScore(w)).toBe(200);
  });
  for (const [level, x, y, score] of [
    [1, 38, -60, 200],
    [2, 69, -28, 200],
    [3, 35, -60, 300],
  ])
    it(`replays stage ${level}`, () => {
      const w = replaySling(level, [{ x, y }]);
      expect(w.finished).toBe(true);
      expect(slingScore(w)).toBe(score);
      if (level === 2) expect(w.banked).toBe(true);
    });
  it("rejects extra shots and resolves a three-shot loss", () => {
    const w = replaySling(1, [
      { x: 8, y: 0 },
      { x: 8, y: 0 },
      { x: 8, y: 0 },
    ]);
    expect(w.finished).toBe(true);
    expect(w.hit).toEqual([]);
    expect(launchSling(w, { x: 50, y: 0 })).toBe(false);
  });
  it("cancels zero-power gestures without spending a shot", () => {
    const w = newSling(1);
    expect(launchSling(w, { x: 0, y: 0 })).toBe(false);
    expect(w.shots).toBe(0);
    expect(launchSling(w, { x: 100, y: 90 })).toBe(false);
  });
  it("finds a real bank solution", () => {
    let found = false;
    for (let x = 35; x < 96 && !found; x += 2)
      for (let y = -30; y <= 40 && !found; y += 2) {
        const w = newSling(2);
        if (!launchSling(w, { x, y })) continue;
        while (w.active) stepSling(w);
        if (w.banked && w.hit.length) {
          console.log("BANK FIXTURE", x, y);
          found = true;
        }
      }
    expect(found).toBe(true);
  });
});
