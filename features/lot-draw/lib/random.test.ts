import { afterEach, describe, expect, it, vi } from "vitest";
import { InsecureRandomError, secureRandomInt } from "./random";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubRandomValues(values: number[]) {
  const queue = [...values];
  vi.stubGlobal("crypto", {
    getRandomValues: (buffer: Uint32Array) => {
      const next = queue.shift();
      if (next === undefined) throw new Error("준비한 난수를 다 썼어요.");
      buffer[0] = next;
      return buffer;
    },
  });
}

describe("secureRandomInt", () => {
  it("범위 안의 정수를 돌려준다", () => {
    for (let i = 0; i < 200; i += 1) {
      const value = secureRandomInt(7);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(7);
    }
  });

  it("편향을 만드는 끝자락 값은 버리고 다시 뽑는다", () => {
    // 2^32 = 6 × 715827882 + 4 이므로 마지막 네 값은 6으로 나눈 나머지를 한쪽으로 쏠리게 한다
    stubRandomValues([0xffff_ffff, 0xffff_fffc, 13]);

    expect(secureRandomInt(6)).toBe(1);
  });

  it.each([0, -1, 1.5, Number.NaN, 0x1_0000_0001])(
    "범위 %s 은 거부한다",
    (max) => {
      expect(() => secureRandomInt(max)).toThrow(RangeError);
    },
  );

  it("Web Crypto가 없으면 다른 난수로 대체하지 않고 오류를 던진다", () => {
    vi.stubGlobal("crypto", undefined);

    expect(() => secureRandomInt(10)).toThrow(InsecureRandomError);
  });
});
