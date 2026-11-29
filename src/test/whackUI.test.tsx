import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WhackAMole } from "@/components/games/WhackAMole";
import { whackChart, WHACK_KEYS } from "@/lib/games/whackEngine";
const fx = vi.hoisted(() => ({
  clock: -2000,
  resuming: false,
  session: vi.fn(),
  submit: vi.fn(),
  stop: vi.fn(),
  accent: vi.fn(),
}));
vi.mock("@/context/FirebaseAuthContext", () => ({
  useAuth: () => ({ user: { uid: "whack-fixture" } }),
}));
vi.mock("@/lib/games/gameApi", () => ({
  createGameSession: fx.session,
  submitGameResult: fx.submit,
}));
vi.mock("@/lib/games/whackAudio", () => ({
  WhackAudio: class {
    context = { state: "running", onstatechange: null };
    paused = false;
    frozen = -2000;
    unlock = async () => {};
    volumes() {}
    begin() {
      fx.clock = -2000;
    }
    position() {
      return this.paused ? this.frozen : fx.clock;
    }
    resuming() {
      return fx.resuming;
    }
    countRemaining() {
      return 4;
    }
    async pause() {
      this.frozen = this.position();
      this.paused = true;
    }
    restore(position: number) {
      this.frozen = position;
      this.paused = true;
    }
    async resume() {
      fx.clock = this.frozen;
      this.paused = false;
      fx.resuming = true;
    }
    stop = fx.stop;
    accent = fx.accent;
  },
}));
const profile = {
  points: 0,
  progress: {},
  promotionalCredits: { images: 0, beats: 0, fullSongs: 0 },
  claimedMilestones: [],
};
const pad = (n = 4) =>
  screen.getByRole("button", { name: new RegExp(`^Socket ${n},`) });
async function mount() {
  await act(async () =>
    render(
      <WhackAMole profile={profile} onExit={() => {}} onVerified={() => {}} />,
    ),
  );
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "Play" })),
  );
}
async function time(at: number) {
  fx.clock = at;
  await act(async () => {
    vi.advanceTimersByTime(40);
  });
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  localStorage.clear();
  fx.clock = -2000;
  fx.resuming = false;
  fx.stop.mockClear();
  fx.accent.mockClear();
  fx.session.mockReset().mockResolvedValue({
    sessionId: "whack-session",
    seed: "studio-fixture-v1",
    rulesetVersion: "whack-a-mole-v1",
  });
  fx.submit.mockReset().mockResolvedValue({
    verified: true,
    pointsAwarded: 100,
    profile,
    milestones: [],
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
describe("Whack-a-Mole live controller", () => {
  it("restores a paused round after reload without replacing its seed or judged targets", async () => {
    await mount();
    await time(0);
    await act(async () => {
      fireEvent.keyDown(window, { key: "j" });
      fireEvent.keyUp(window, { key: "j" });
    });
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Pause" })),
    );
    expect(
      JSON.parse(
        localStorage.getItem("musicinsta:whack:pending:whack-fixture:active")!,
      ).presses,
    ).toHaveLength(1);
    cleanup();
    fx.clock = 50000;
    await act(async () =>
      render(
        <WhackAMole
          profile={profile}
          onExit={() => {}}
          onVerified={() => {}}
        />,
      ),
    );
    expect(
      screen.getByText("Saved round restored. Resume from the same position."),
    ).toBeInTheDocument();
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: /Resume ·/ })),
    );
    fx.resuming = false;
    await time(0);
    expect(pad().getAttribute("aria-label")).toContain("empty");
    await time(64000);
    expect(fx.session).toHaveBeenCalledTimes(1);
    expect(fx.submit.mock.calls[0][0].sessionId).toBe("whack-session");
    expect(fx.submit.mock.calls[0][0].score).toBe(150);
  });
  it("submits a 9,600 point perfect run with all 64 controller inputs", async () => {
    await mount();
    for (const t of whackChart("studio-fixture-v1")) {
      await time(t.at);
      await act(async () => {
        const key = WHACK_KEYS[t.socket];
        fireEvent.keyDown(window, { key });
        fireEvent.keyUp(window, { key });
      });
    }
    await time(64000);
    expect(fx.submit.mock.calls[0][0].score).toBe(9600);
    expect(fx.submit.mock.calls[0][0].actions).toHaveLength(64);
    const results = screen.getByRole("region", { name: "Round results" });
    expect(results.textContent).toContain((9600).toLocaleString());
    expect(results.textContent).toContain("64 / 64");
  });
  it("distinguishes anticipation from a tappable early opening mic and suppresses duplicate pointer events", async () => {
    await mount();
    await time(-250);
    expect(pad().getAttribute("aria-label")).toContain("glowing cue");
    Object.defineProperty(pad(), "setPointerCapture", { value: vi.fn() });
    await act(async () => fireEvent.pointerDown(pad(), { pointerId: 1 }));
    expect(fx.accent).not.toHaveBeenCalled();
    await time(-150);
    expect(pad().getAttribute("aria-label")).toContain("gold mic ready");
    await act(async () => {
      fireEvent.pointerDown(pad(), { pointerId: 1 });
      fireEvent.pointerDown(pad(), { pointerId: 1 });
      fireEvent.pointerUp(pad(), { pointerId: 1 });
    });
    expect(screen.getByText("Hit +100")).toBeInTheDocument();
    expect(fx.accent).toHaveBeenCalledTimes(1);
    await time(64000);
    expect(fx.submit.mock.calls[0][0].actions).toEqual([
      { socket: 3, at: -150 },
    ]);
    expect(fx.submit.mock.calls[0][0].score).toBe(100);
  });
  it("ignores held keys and count-in input, while a distinct empty press resets only the streak", async () => {
    await mount();
    await act(async () => {
      fireEvent.keyDown(window, { key: "j" });
      fireEvent.keyUp(window, { key: "j" });
    });
    await time(0);
    await act(async () => {
      fireEvent.keyDown(window, { key: "j" });
      fireEvent.keyDown(window, { key: "j", repeat: true });
      fireEvent.keyUp(window, { key: "j" });
    });
    expect(screen.getByText("Perfect +150")).toBeInTheDocument();
    await time(1);
    await act(async () => {
      fireEvent.keyDown(window, { key: "j" });
      fireEvent.keyUp(window, { key: "j" });
    });
    expect(screen.getByText("Empty socket · streak reset")).toBeInTheDocument();
    expect(fx.accent).toHaveBeenCalledTimes(1);
    await time(64000);
    expect(fx.submit.mock.calls[0][0].score).toBe(150);
    expect(fx.submit.mock.calls[0][0].actions).toHaveLength(2);
  });
  it("freezes an active mic during pause and ignores input during resume count-in", async () => {
    await mount();
    await time(0);
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Pause" })),
    );
    await time(5000);
    await act(async () => {
      fireEvent.keyDown(window, { key: "j" });
      fireEvent.keyUp(window, { key: "j" });
    });
    expect(fx.accent).not.toHaveBeenCalled();
    expect(pad().getAttribute("aria-label")).toContain("gold mic ready");
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: /Resume ·/ })),
    );
    await time(0);
    await act(async () => {
      fireEvent.keyDown(window, { key: "j" });
      fireEvent.keyUp(window, { key: "j" });
    });
    expect(fx.accent).not.toHaveBeenCalled();
    fx.resuming = false;
    await time(0);
    await act(async () => {
      fireEvent.keyDown(window, { key: "j" });
      fireEvent.keyUp(window, { key: "j" });
    });
    expect(screen.getByText("Perfect +150")).toBeInTheDocument();
  });
  it("keeps an all-miss result pending and retries the identical session after a lost response", async () => {
    fx.submit.mockRejectedValueOnce(new Error("lost response"));
    await mount();
    await time(64000);
    expect(
      screen.getByRole("region", { name: "Round results" }),
    ).toBeInTheDocument();
    expect(screen.getByText("0 / 64")).toBeInTheDocument();
    expect(
      localStorage.getItem("musicinsta:whack:pending:whack-fixture"),
    ).not.toBeNull();
    expect(screen.getByRole("button", { name: "Play again" })).toBeDisabled();
    await act(async () =>
      fireEvent.click(
        screen.getByRole("button", { name: "Retry saving result" }),
      ),
    );
    expect(fx.submit).toHaveBeenCalledTimes(2);
    expect(fx.submit.mock.calls[1][0]).toEqual(fx.submit.mock.calls[0][0]);
    expect(
      localStorage.getItem("musicinsta:whack:pending:whack-fixture"),
    ).toBeNull();
    expect(
      screen.getByText("Saved · 100 MusicInsta profile points awarded"),
    ).toBeInTheDocument();
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Play again" })),
    );
    expect(fx.session).toHaveBeenCalledTimes(2);
    expect(fx.stop).toHaveBeenCalledTimes(1);
  });
});
