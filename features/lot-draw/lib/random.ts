const UINT32_RANGE = 0x1_0000_0000;

export class InsecureRandomError extends Error {
  constructor() {
    super(
      "이 브라우저는 안전한 난수(crypto.getRandomValues)를 지원하지 않아요.",
    );
    this.name = "InsecureRandomError";
  }
}

export type RandomInt = (maxExclusive: number) => number;

/**
 * [0, maxExclusive) 범위의 정수를 편향 없이 뽑는다.
 *
 * @throws {RangeError} maxExclusive가 양의 정수가 아니거나 2^32보다 클 때
 * @throws {InsecureRandomError} Web Crypto를 쓸 수 없을 때. 추첨 결과가
 *   예측 가능한 난수로 정해지지 않도록 Math.random으로 대체하지 않는다.
 */
export const secureRandomInt: RandomInt = (maxExclusive) => {
  if (
    !Number.isInteger(maxExclusive) ||
    maxExclusive <= 0 ||
    maxExclusive > UINT32_RANGE
  ) {
    throw new RangeError(
      `난수 범위는 1 이상 ${UINT32_RANGE} 이하의 정수여야 해요: ${maxExclusive}`,
    );
  }
  if (typeof globalThis.crypto?.getRandomValues !== "function") {
    throw new InsecureRandomError();
  }

  // 나머지 연산 편향을 없애려고 범위 밖 값은 버리고 다시 뽑는다
  const limit = UINT32_RANGE - (UINT32_RANGE % maxExclusive);
  const buffer = new Uint32Array(1);
  do {
    globalThis.crypto.getRandomValues(buffer);
  } while (buffer[0] >= limit);
  return buffer[0] % maxExclusive;
};
