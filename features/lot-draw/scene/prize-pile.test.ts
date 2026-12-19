import { describe, expect, it } from "vitest";
import { PRIZE_LIMITS } from "../lib/draw";
import {
  BOX_W,
  HERO_Z,
  PileOverflowError,
  TIER_SCALE,
  prizePile,
} from "./prize-pile";

const fullest = {
  1: PRIZE_LIMITS[1].max,
  2: PRIZE_LIMITS[2].max,
  3: PRIZE_LIMITS[3].max,
};

/** 어느 쪽으로 돌려 놓아도 상자가 벗어나지 않는 원의 반지름 */
const reach = (scale: number) => BOX_W * scale * Math.SQRT1_2;

describe("prizePile", () => {
  it("등수별 경품 수만큼 상자를 놓는다", () => {
    const pile = prizePile({ 1: 1, 2: 3, 3: 5 });

    expect(pile.filter((box) => box.tier === 1)).toHaveLength(1);
    expect(pile.filter((box) => box.tier === 2)).toHaveLength(3);
    expect(pile.filter((box) => box.tier === 3)).toHaveLength(5);
  });

  it("등수가 높을수록 상자가 크다", () => {
    const pile = prizePile({ 1: 1, 2: 1, 3: 1 });
    const scaleOf = (tier: number) =>
      pile.find((box) => box.tier === tier)?.scale ?? 0;

    expect(scaleOf(1)).toBeGreaterThan(scaleOf(2));
    expect(scaleOf(2)).toBeGreaterThan(scaleOf(3));
    expect(TIER_SCALE[1]).toBeGreaterThan(TIER_SCALE[2]);
    expect(TIER_SCALE[2]).toBeGreaterThan(TIER_SCALE[3]);
  });

  it("멀리 놓인 상자가 작아 보여도 화면에서 등수 순서가 뒤집히지 않는다", () => {
    // 기본 구도에서 카메라는 z = 13.3에 있다
    const apparent = (box: { scale: number; z: number }) =>
      box.scale / (13.3 - box.z);
    const pile = prizePile(fullest);
    const sizes = (tier: number) =>
      pile.filter((box) => box.tier === tier).map(apparent);

    expect(Math.min(...sizes(1))).toBeGreaterThan(Math.max(...sizes(2)));
    expect(Math.min(...sizes(2))).toBeGreaterThan(Math.max(...sizes(3)));
  });

  it("더미의 상자는 같은 등수의 주인공 상자보다 작다", () => {
    for (const box of prizePile(fullest))
      expect(box.scale).toBeLessThan(TIER_SCALE[box.tier]);
  });

  it("설정할 수 있는 최대 인원에서도 상자끼리 겹치지 않는다", () => {
    const pile = prizePile(fullest);

    for (let i = 0; i < pile.length; i++) {
      for (let j = i + 1; j < pile.length; j++) {
        const gap = Math.hypot(pile[i].x - pile[j].x, pile[i].z - pile[j].z);
        expect(gap).toBeGreaterThan(
          reach(pile[i].scale) + reach(pile[j].scale),
        );
      }
    }
  });

  it("가장 큰 주인공 상자가 설 자리를 비워 둔다", () => {
    for (const box of prizePile(fullest)) {
      const gap = Math.hypot(box.x, box.z - HERO_Z);
      expect(gap).toBeGreaterThan(reach(box.scale) + reach(TIER_SCALE[1]));
    }
  });

  it("트리 맨 아래 가지(반지름 2.2) 안쪽으로 파고들지 않는다", () => {
    for (const box of prizePile(fullest))
      expect(Math.hypot(box.x, box.z) - reach(box.scale)).toBeGreaterThan(2.2);
  });

  it("인원이 줄면 앞자리부터 채운 배치를 그대로 쓴다", () => {
    const few = prizePile({ 1: 1, 2: 2, 3: 0 });
    const many = prizePile(fullest);

    for (const box of few) expect(many).toContainEqual(box);
  });

  it("놓을 자리보다 많으면 오류를 낸다", () => {
    expect(() => prizePile({ ...fullest, 3: fullest[3] + 1 })).toThrow(
      PileOverflowError,
    );
    expect(() => prizePile({ ...fullest, 2: -1 })).toThrow(PileOverflowError);
  });
});
