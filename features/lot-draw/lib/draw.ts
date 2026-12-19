import type {
  DrawPhase,
  Participant,
  PrizeCounts,
  PrizeTier,
  Ticket,
  Winner,
} from "../types";
import { displayName } from "./roster";
import type { RandomInt } from "./random";

/** 낮은 등수부터 뽑아 1등을 마지막에 공개한다. */
export const DRAW_ORDER: readonly PrizeTier[] = [3, 2, 1];

/** 화면의 당첨자 칸 수가 정해져 있어 등수별 인원에 상한이 있다. */
export const PRIZE_LIMITS: Record<PrizeTier, { min: number; max: number }> = {
  1: { min: 1, max: 1 },
  2: { min: 0, max: 5 },
  3: { min: 0, max: 7 },
};

/** 트리에 오너먼트를 겹치지 않게 걸 수 있는 한계. */
export const MAX_TOTAL_TICKETS = 1200;

export class NoEligibleTicketError extends Error {
  constructor() {
    super("추첨할 티켓이 남아 있지 않아요.");
    this.name = "NoEligibleTicketError";
  }
}

export class WinnerMismatchError extends Error {
  constructor(detail: string) {
    super(`저장된 당첨 기록이 지금 명단과 맞지 않아요: ${detail}`);
    this.name = "WinnerMismatchError";
  }
}

export function buildPlan(counts: PrizeCounts): PrizeTier[] {
  return DRAW_ORDER.flatMap((tier) =>
    Array.from({ length: counts[tier] }, () => tier),
  );
}

export function expandTickets(participants: readonly Participant[]): Ticket[] {
  return participants.flatMap((p) =>
    Array.from({ length: p.tickets }, (_, i) => ({
      id: `${p.id}-${i + 1}`,
      participantId: p.id,
    })),
  );
}

/** 경품은 1인 1개라서 이미 당첨된 사람의 티켓은 모두 뺀다. */
export function eligibleTickets(
  tickets: readonly Ticket[],
  winners: readonly Winner[],
): Ticket[] {
  const won = new Set(winners.map((w) => w.participantId));
  return tickets.filter((t) => !won.has(t.participantId));
}

/**
 * 남은 티켓 가운데 한 장을 같은 확률로 고른다. 티켓이 많은 사람일수록
 * 뽑힐 확률이 그만큼 높다.
 *
 * @throws {NoEligibleTicketError} 남은 티켓이 없을 때
 */
export function drawTicket(
  tickets: readonly Ticket[],
  winners: readonly Winner[],
  randomInt: RandomInt,
): Ticket {
  const pool = eligibleTickets(tickets, winners);
  if (pool.length === 0) throw new NoEligibleTicketError();
  return pool[randomInt(pool.length)];
}

/** 추첨을 시작할 수 없는 이유를 모아 돌려준다. 빈 배열이면 시작할 수 있다. */
export function checkDrawSetup(
  participants: readonly Participant[],
  counts: PrizeCounts,
): string[] {
  const problems: string[] = [];
  for (const tier of DRAW_ORDER) {
    const { min, max } = PRIZE_LIMITS[tier];
    const count = counts[tier];
    if (!Number.isInteger(count) || count < min || count > max) {
      problems.push(
        `${tier}등 인원은 ${min}명에서 ${max}명 사이로 정해 주세요.`,
      );
    }
  }
  if (participants.length === 0) {
    problems.push("명단이 비어 있어요.");
    return problems;
  }
  const prizeTotal = DRAW_ORDER.reduce((sum, tier) => sum + counts[tier], 0);
  if (prizeTotal > participants.length) {
    problems.push(
      `경품이 ${prizeTotal}개인데 참가자는 ${participants.length}명이에요. 경품은 1인 1개라서 참가자가 더 많아야 해요.`,
    );
  }
  const totalTickets = participants.reduce((sum, p) => sum + p.tickets, 0);
  if (totalTickets > MAX_TOTAL_TICKETS) {
    problems.push(
      `티켓이 ${totalTickets}장이에요. 트리에는 ${MAX_TOTAL_TICKETS}장까지 걸 수 있어요.`,
    );
  }
  return problems;
}

/**
 * 저장해 둔 당첨 기록을 이어서 쓸 수 있는지 확인한다.
 *
 * @throws {WinnerMismatchError} 명단에 없는 사람, 중복 당첨, 추첨 순서와 다른 등수가 있을 때
 */
export function assertWinnersMatch(
  participants: readonly Participant[],
  plan: readonly PrizeTier[],
  winners: readonly Winner[],
): void {
  if (winners.length > plan.length) {
    throw new WinnerMismatchError(
      `당첨자가 ${winners.length}명인데 경품은 ${plan.length}개예요.`,
    );
  }
  const ids = new Set(participants.map((p) => p.id));
  const seen = new Set<string>();
  winners.forEach((winner, index) => {
    if (!ids.has(winner.participantId)) {
      throw new WinnerMismatchError("명단에 없는 당첨자가 있어요.");
    }
    if (seen.has(winner.participantId)) {
      throw new WinnerMismatchError("같은 사람이 두 번 당첨되어 있어요.");
    }
    if (winner.tier !== plan[index]) {
      throw new WinnerMismatchError(`${index + 1}번째 추첨의 등수가 달라요.`);
    }
    seen.add(winner.participantId);
  });
}

/**
 * 진행 버튼에 적을 다음 할 일.
 *
 * @param drawn 지금까지 뽑힌 당첨자 수
 * @param revealed 그중 이름 공개까지 마친 수. drawn보다 작으면 새로고침으로
 *   공개가 끊긴 당첨자가 남아 있다는 뜻이다.
 */
/** 당첨자 목록의 position번째 사람이 자기 등수의 칸 가운데 몇 번째(0부터)에 들어가는지 */
export function slotIndex(
  winners: readonly Winner[],
  position: number,
): number {
  const winner = winners[position];
  if (!winner)
    throw new RangeError(`${position + 1}번째 당첨자가 아직 없어요.`);
  return winners.slice(0, position).filter((w) => w.tier === winner.tier)
    .length;
}

export function nextActionLabel(
  phase: DrawPhase,
  plan: readonly PrizeTier[],
  drawn: number,
  revealed: number,
): string {
  switch (phase) {
    case "busy":
      return "추첨 중…";
    case "finale":
      return "추첨 완료";
    case "error":
      return "멈춤";
    case "idle":
      return `추첨 시작 · ${plan[0]}등부터`;
    case "revealed": {
      if (revealed < drawn) return `${plan[revealed]}등 결과 공개`;
      if (drawn >= plan.length) return "당첨자 모아 보기";
      const tier = plan[drawn];
      const total = plan.filter((t) => t === tier).length;
      const nth = plan.slice(0, drawn).filter((t) => t === tier).length + 1;
      return nth === 1
        ? `${tier}등 추첨 시작`
        : `다음 추첨 · ${tier}등 (${nth}/${total})`;
    }
  }
}

export function formatResults(
  eventTitle: string,
  participants: readonly Participant[],
  winners: readonly Winner[],
): string {
  const byId = new Map(participants.map((p) => [p.id, p]));
  const lines = [`[${eventTitle} 당첨자]`];
  for (const tier of [1, 2, 3] as const) {
    const names = winners
      .filter((w) => w.tier === tier)
      .map((w) => {
        const participant = byId.get(w.participantId);
        if (!participant)
          throw new WinnerMismatchError("명단에 없는 당첨자가 있어요.");
        return displayName(participant);
      });
    if (names.length > 0) lines.push(`${tier}등: ${names.join(", ")}`);
  }
  return lines.join("\n");
}
