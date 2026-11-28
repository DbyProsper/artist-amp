import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OneMoreFloor } from "@/components/games/OneMoreFloor";
const fixture = vi.hoisted(() => ({ clock: 0, get: vi.fn(), action: vi.fn() }));
vi.mock("@/context/FirebaseAuthContext", () => ({
  useAuth: () => ({ user: { uid: "fixture" } }),
}));
vi.mock("@/lib/games/gameApi", () => ({
  getFloorRun: fixture.get,
  actFloorRun: fixture.action,
  startFloorRun: vi.fn(),
  saveGamePreferences: vi.fn().mockResolvedValue({}),
}));
vi.mock("@/lib/games/floorAudio", () => ({
  FloorAudio: class {
    context = {
      get currentTime() {
        return fixture.clock;
      },
    };
    start = async () => {};
    stop() {}
    mute() {}
    setLayers() {}
    lift() {}
    resolve() {}
    cue() {}
    count() {}
    suspend = async () => {};
    resume = async () => {};
  },
}));
const offer = {
  sessionId: "run",
  floor: 4,
  cleared: 4,
  phase: "offer",
  revision: 7,
  unbanked: 480,
  banked: 0,
  lost: 0,
  feedback: "",
};
const profile = {
  points: 0,
  progress: {},
  promotionalCredits: { images: 0, beats: 0, fullSongs: 0 },
  claimedMilestones: [],
};
async function mount() {
  await act(async () => {
    render(
      <OneMoreFloor
        profile={profile}
        onExit={() => {}}
        onVerified={() => {}}
      />,
    );
  });
}
beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  vi.useFakeTimers();
  fixture.clock = 0;
  fixture.get.mockReset().mockResolvedValue(offer);
  fixture.action.mockReset();
  localStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
  vi.useRealTimers();
});
describe("Tower decision and recovery UI", () => {
  it("records pointer presses once without requiring keyboard events", async () => {
    fixture.get.mockResolvedValue({
      ...offer,
      floor: 1,
      cleared: 0,
      revision: 0,
      unbanked: 0,
      phase: "committed",
    });
    fixture.action.mockImplementation(() => new Promise(() => {}));
    await mount();
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: /Listen & play/ })),
    );
    const pads = [
      screen.getByRole("button", { name: "Violet triangle pad, F key" }),
      screen.getByRole("button", { name: "Pink circle pad, J key" }),
    ];
    pads.forEach((p) =>
      Object.defineProperty(p, "setPointerCapture", { value: vi.fn() }),
    );
    for (let i = 0; i < 4; i++) {
      fixture.clock = 4.95 + i * 0.6;
      await act(async () => {
        vi.advanceTimersByTime(40);
      });
      await act(async () => {
        fireEvent.pointerDown(pads[i % 2], { pointerId: 1 });
        fireEvent.pointerDown(pads[i % 2], { pointerId: 1 });
        fireEvent.pointerUp(pads[i % 2], { pointerId: 1 });
      });
    }
    fixture.clock = 7.5;
    await act(async () => {
      vi.advanceTimersByTime(40);
    });
    expect(fixture.action.mock.calls[0][0].presses).toEqual([
      { pad: 0, at: 0 },
      { pad: 1, at: 600 },
      { pad: 0, at: 1200 },
      { pad: 1, at: 1800 },
    ]);
  });
  it("resumes a committed response with judged taps intact and ignores held keys", async () => {
    fixture.get.mockResolvedValue({
      ...offer,
      floor: 1,
      cleared: 0,
      revision: 0,
      unbanked: 0,
      phase: "committed",
    });
    fixture.action.mockImplementation(() => new Promise(() => {}));
    await mount();
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: /Listen & play/ })),
    );
    fixture.clock = 4.95;
    await act(async () => {
      vi.advanceTimersByTime(40);
    });
    await act(async () => {
      fireEvent.keyDown(window, { key: "f" });
      fireEvent.keyDown(window, { key: "f", repeat: true });
      fireEvent.keyUp(window, { key: "f" });
    });
    fixture.clock = 5.55;
    await act(async () => {
      vi.advanceTimersByTime(40);
      fireEvent.keyDown(window, { key: "j" });
      fireEvent.keyUp(window, { key: "j" });
    });
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    await act(async () =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    expect(
      screen.queryByRole("button", { name: /Bank & Exit/ }),
    ).not.toBeInTheDocument();
    expect(
      JSON.parse(localStorage.getItem("musicinsta:floor:fixture:attempt")!)
        .presses,
    ).toHaveLength(2);
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
    await act(async () =>
      fireEvent.click(
        screen.getByRole("button", { name: /Resume with count-in/ }),
      ),
    );
    fixture.clock = 8.7;
    await act(async () => {
      vi.advanceTimersByTime(40);
      fireEvent.keyDown(window, { key: "f" });
      fireEvent.keyUp(window, { key: "f" });
    });
    fixture.clock = 9.3;
    await act(async () => {
      vi.advanceTimersByTime(40);
      fireEvent.keyDown(window, { key: "j" });
      fireEvent.keyUp(window, { key: "j" });
    });
    fixture.clock = 10;
    await act(async () => {
      vi.advanceTimersByTime(40);
    });
    expect(fixture.action).toHaveBeenCalledTimes(1);
    expect(fixture.action.mock.calls[0][0].presses).toEqual([
      { pad: 0, at: 0 },
      { pad: 1, at: 600 },
      { pad: 0, at: 1200 },
      { pad: 1, at: 1800 },
    ]);
  });
  it("keeps Floor 4 at 480 and +160 after two free previews", async () => {
    await mount();
    for (let i = 0; i < 2; i++) {
      await act(async () =>
        fireEvent.click(
          screen.getByRole("button", { name: /Preview floor 5/ }),
        ),
      );
      fixture.clock += 3;
      await act(async () => {
        vi.advanceTimersByTime(40);
      });
    }
    expect(fixture.action).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: /Bank & Exit.*480/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /One More Floor.*160/ }),
    ).toBeInTheDocument();
  });
  it("does not submit two competing decisions from a double tap", async () => {
    fixture.action.mockImplementation(() => new Promise(() => {}));
    await mount();
    const bank = screen.getByRole("button", { name: /Bank & Exit/ });
    await act(async () => {
      fireEvent.click(bank);
      fireEvent.click(bank);
    });
    expect(fixture.action).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Saving…")).toBeInTheDocument();
    expect(
      JSON.parse(localStorage.getItem("musicinsta:floor:fixture:pending")!)
        .action,
    ).toBe("bank");
  });
  it("recovers a lost banking response from the persisted settlement", async () => {
    fixture.action.mockRejectedValue(new Error("lost response"));
    await mount();
    fixture.get.mockResolvedValue({
      ...offer,
      revision: 8,
      phase: "settled",
      banked: 480,
    });
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: /Bank & Exit/ })),
    );
    expect(screen.getByText("Banked 480 run points")).toBeInTheDocument();
    expect(localStorage.getItem("musicinsta:floor:fixture:pending")).toBeNull();
  });
  it("preserves a pending action when the network is unavailable", async () => {
    fixture.action.mockRejectedValue(new Error("offline"));
    await mount();
    fixture.get.mockRejectedValue(new Error("offline"));
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: /Bank & Exit/ })),
    );
    expect(
      screen.getByRole("button", { name: /Retry saving/ }),
    ).toBeInTheDocument();
    expect(
      localStorage.getItem("musicinsta:floor:fixture:pending"),
    ).not.toBeNull();
  });
});
