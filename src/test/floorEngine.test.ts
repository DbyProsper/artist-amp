import { describe, it, expect } from "vitest";
import {
  FLOORS,
  judgeFloor,
  WINDOW_MS,
  BEAT_MS,
} from "@/lib/games/floorEngine";
describe("One More Floor shared rhythm fixtures", () => {
  for (let floor = 1; floor <= 8; floor++)
    it(`judges floor ${floor} identically to the server fixture`, () => {
      const c = FLOORS[floor - 1];
      const notes = c.beats.map((b, i) => ({
        pad: c.pads[i],
        at: b * BEAT_MS,
      }));
      expect(judgeFloor(floor, notes).clear).toBe(true);
      for (const delta of [-WINDOW_MS, WINDOW_MS])
        expect(
          judgeFloor(
            floor,
            notes.map((n) => ({ ...n, at: n.at + delta })),
          ).clear,
        ).toBe(true);
      expect(
        judgeFloor(
          floor,
          notes.map((n) => ({ ...n, at: n.at + WINDOW_MS + 1 })),
        ).reason,
      ).toBe("Late");
      expect(
        judgeFloor(
          floor,
          notes.map((n) => ({ ...n, at: n.at - WINDOW_MS - 1 })),
        ).reason,
      ).toBe("Early");
      expect(
        judgeFloor(floor, [
          { ...notes[0], pad: 1 - notes[0].pad },
          ...notes.slice(1),
        ]).reason,
      ).toBe("Wrong pad");
      expect(
        judgeFloor(floor, [
          ...notes,
          { pad: 0, at: notes[notes.length - 1].at + 1 },
        ]).reason,
      ).toBe("Extra tap");
      expect(judgeFloor(floor, notes.slice(0, -1)).reason).toBe("Missed beat");
    });
  it("reproduces the offer and rooftop totals with unambiguous windows", () => {
    expect(FLOORS.slice(0, 4).reduce((n, f) => n + f.payout, 0)).toBe(480);
    expect(FLOORS[4].payout).toBe(160);
    expect(FLOORS.reduce((n, f) => n + f.payout, 0)).toBe(1400);
    for (const c of FLOORS)
      for (let i = 1; i < c.beats.length; i++)
        expect((c.beats[i] - c.beats[i - 1]) * BEAT_MS).toBeGreaterThan(
          WINDOW_MS * 2,
        );
  });
});
