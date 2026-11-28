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
  vi.useFakeTimers();
  fixture.clock = 0;
  fixture.get.mockReset().mockResolvedValue(offer);
  fixture.action.mockReset();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
describe("Tower decision and recovery UI", () => {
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
