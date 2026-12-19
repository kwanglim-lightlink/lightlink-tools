import type { PrizeCounts, PrizeTier } from "../types";

export const BOX_W = 1.0;
export const BOX_H = 0.85;
/** 추첨 때 주인공 상자가 서는 자리(트리 앞쪽 가운데)의 z 좌표 */
export const HERO_Z = 3.3;

/** 추첨 때 앞에 나오는 주인공 상자의 배율. 등수가 높을수록 크다. */
export const TIER_SCALE: Record<PrizeTier, number> = {
  1: 1.2,
  2: 0.95,
  3: 0.74,
};

/**
 * 트리 둘레에 쌓아 두는 상자의 배율. 멀리 놓인 상자는 원근 때문에 작아 보이므로,
 * 어디에 놓여도 등수 순서가 뒤집혀 보이지 않게 주인공 상자보다 차이를 크게 둔다.
 */
const PILE_SCALE: Record<PrizeTier, number> = {
  1: 1.1,
  2: 0.76,
  3: 0.52,
};

type Spot = { x: number; z: number; turn: number };

/**
 * 등수별로 상자를 놓을 자리. 앞에서부터 채우며, 인원이 적어도 좌우가 비슷하게 차도록
 * 왼쪽과 오른쪽을 번갈아 적었다. 큰 상자를 카메라 쪽 안쪽에, 작은 상자를 뒤와 바깥에 두어
 * 작은 상자가 큰 상자를 가리지 않게 했다. 자리를 옮기면 겹치지 않는지 테스트가 확인한다.
 */
const SPOTS: Record<PrizeTier, readonly Spot[]> = {
  1: [{ x: -2.35, z: 3.2, turn: 0.3 }],
  2: [
    { x: 2.3, z: 3.3, turn: -0.35 },
    { x: -3.75, z: 2.3, turn: 0.5 },
    { x: 3.7, z: 2.4, turn: -0.15 },
    { x: -4.9, z: 2.7, turn: 0.2 },
    { x: 4.9, z: 2.7, turn: -0.5 },
  ],
  3: [
    { x: -4.6, z: 1.3, turn: 0.7 },
    { x: 4.6, z: 1.4, turn: 0.25 },
    { x: -4.2, z: 3.6, turn: -0.2 },
    { x: 4.2, z: 3.6, turn: 0.5 },
    { x: 1.5, z: 4.3, turn: -0.3 },
    { x: -1.55, z: 4.3, turn: 0.35 },
    { x: -5.4, z: 1.0, turn: 0.15 },
  ],
};

export type PileBox = Spot & {
  tier: PrizeTier;
  /** BOX_W·BOX_H에 곱하는 배율 */
  scale: number;
};

export class PileOverflowError extends RangeError {
  constructor(tier: PrizeTier, count: number, room: number) {
    super(`${tier}등 상자 ${count}개를 놓을 자리가 없어요. (최대 ${room}개)`);
    this.name = "PileOverflowError";
  }
}

/** 트리 둘레에 쌓아 둘 경품 상자. 등수별 개수가 실제 경품 수와 같다. */
export function prizePile(counts: PrizeCounts): PileBox[] {
  const boxes: PileBox[] = [];
  for (const tier of [1, 2, 3] as const) {
    const count = counts[tier];
    const spots = SPOTS[tier];
    if (!Number.isInteger(count) || count < 0 || count > spots.length)
      throw new PileOverflowError(tier, count, spots.length);
    for (const spot of spots.slice(0, count))
      boxes.push({ ...spot, tier, scale: PILE_SCALE[tier] });
  }
  return boxes;
}
