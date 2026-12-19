import { afterEach, describe, expect, it, vi } from "vitest";
import { SoundBoard } from "./sound";

/** 실제 AudioParam처럼 지수 램프에 0 이하의 값을 주면 오류를 낸다. */
class FakeParam {
  setValueAtTime(value: number, time: number): void {
    if (!Number.isFinite(value) || !Number.isFinite(time))
      throw new TypeError("non-finite");
  }
  exponentialRampToValueAtTime(value: number, time: number): void {
    if (!(value > 0)) throw new RangeError("exponential ramp needs > 0");
    if (!Number.isFinite(time)) throw new TypeError("non-finite");
  }
}

class FakeNode {
  type = "sine";
  frequency = new FakeParam();
  gain = new FakeParam();
  started = 0;
  connect<T>(next: T): T {
    return next;
  }
  start(): void {
    this.started += 1;
  }
  stop(): void {}
}

function stubAudio(state: "running" | "suspended" = "running") {
  const contexts: FakeContext[] = [];
  class FakeContext {
    state: string = state;
    currentTime = 1;
    destination = {};
    oscillators: FakeNode[] = [];
    resume = vi.fn(async () => {
      this.state = "running";
    });
    close = vi.fn(async () => {
      this.state = "closed";
    });
    constructor() {
      contexts.push(this);
    }
    createOscillator(): FakeNode {
      const node = new FakeNode();
      this.oscillators.push(node);
      return node;
    }
    createGain(): FakeNode {
      return new FakeNode();
    }
  }
  vi.stubGlobal("window", { AudioContext: FakeContext });
  return contexts;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("SoundBoard", () => {
  it("오디오를 지원하지 않는 브라우저에서는 쓸 수 없다고 알린다", () => {
    vi.stubGlobal("window", {});
    const board = new SoundBoard(() => {});

    expect(board.available).toBe(false);
    expect(() => {
      board.unlock();
      board.thud();
    }).not.toThrow();
  });

  it("오디오 장치는 처음 한 번만 연다", () => {
    const contexts = stubAudio();
    const board = new SoundBoard(() => {});

    board.unlock();
    board.unlock();

    expect(contexts).toHaveLength(1);
  });

  it("멈춰 있는 장치는 깨우고, 깨우지 못하면 쓸 수 없다고 알린다", async () => {
    const contexts = stubAudio("suspended");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const onChange = vi.fn();
    const board = new SoundBoard(onChange);

    board.unlock();
    expect(contexts[0].resume).toHaveBeenCalledTimes(1);
    expect(board.available).toBe(true);

    contexts[0].state = "suspended";
    contexts[0].resume.mockRejectedValueOnce(new Error("blocked"));
    board.unlock();
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));

    expect(board.available).toBe(false);
  });

  it("모든 효과음이 오류 없이 소리를 낸다", () => {
    const contexts = stubAudio();
    const board = new SoundBoard(() => {});
    board.unlock();

    board.bell(0);
    board.thud();
    board.rattle();
    board.pop();
    board.whoosh();
    board.swell(4.2);
    board.boom();
    board.chime(1);
    board.chime(2);
    board.chime(3);

    expect(contexts[0].oscillators.length).toBeGreaterThan(10);
    expect(contexts[0].oscillators.every((node) => node.started === 1)).toBe(
      true,
    );
  });

  it("소리를 꺼 두면 아무 소리도 내지 않는다", () => {
    const contexts = stubAudio();
    const board = new SoundBoard(() => {});
    board.unlock();
    board.enabled = false;

    board.thud();
    board.swell(2);

    expect(contexts[0].oscillators).toHaveLength(0);
  });

  it("정리하면 장치를 닫고, 그 뒤에는 새 장치를 열지 않는다", () => {
    const contexts = stubAudio();
    const board = new SoundBoard(() => {});
    board.unlock();

    board.dispose();
    board.unlock();
    board.thud();

    expect(contexts).toHaveLength(1);
    expect(contexts[0].close).toHaveBeenCalledTimes(1);
  });
});
