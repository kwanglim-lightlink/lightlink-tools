import { describe, expect, it } from "vitest";
import type { Participant, Winner } from "../types";
import {
  MAX_TOTAL_TICKETS,
  NoEligibleTicketError,
  WinnerMismatchError,
  assertWinnersMatch,
  buildPlan,
  checkDrawSetup,
  drawTicket,
  eligibleTickets,
  expandTickets,
  formatResults,
  nextActionLabel,
  slotIndex,
} from "./draw";

const people: Participant[] = [
  { id: "p1", name: "김하늘", note: "", tickets: 3 },
  { id: "p2", name: "이서준", note: "1234", tickets: 1 },
  { id: "p3", name: "박지우", note: "", tickets: 2 },
];
const eventCounts = { 1: 1, 2: 3, 3: 5 };

describe("buildPlan", () => {
  it("3등부터 뽑고 1등을 마지막에 둔다", () => {
    expect(buildPlan(eventCounts)).toEqual([3, 3, 3, 3, 3, 2, 2, 2, 1]);
    expect(buildPlan({ 1: 1, 2: 0, 3: 2 })).toEqual([3, 3, 1]);
  });
});

describe("expandTickets", () => {
  it("티켓 수만큼 한 장씩 펼친다", () => {
    const tickets = expandTickets(people);

    expect(tickets.map((t) => t.participantId)).toEqual([
      "p1",
      "p1",
      "p1",
      "p2",
      "p3",
      "p3",
    ]);
    expect(new Set(tickets.map((t) => t.id)).size).toBe(6);
  });
});

describe("drawTicket", () => {
  const tickets = expandTickets(people);

  it("난수가 가리킨 자리의 티켓을 고른다", () => {
    expect(drawTicket(tickets, [], () => 0).participantId).toBe("p1");
    expect(drawTicket(tickets, [], () => 3).participantId).toBe("p2");
    expect(drawTicket(tickets, [], () => 5).participantId).toBe("p3");
  });

  it("남은 티켓 수를 난수 범위로 넘긴다", () => {
    const ranges: number[] = [];
    const record = (max: number) => {
      ranges.push(max);
      return 0;
    };

    drawTicket(tickets, [], record);
    drawTicket(tickets, [{ participantId: "p1", tier: 3 }], record);

    expect(ranges).toEqual([6, 3]);
  });

  it("이미 당첨된 사람의 남은 티켓은 뽑지 않는다", () => {
    const winners: Winner[] = [{ participantId: "p1", tier: 3 }];

    expect(
      eligibleTickets(tickets, winners).map((t) => t.participantId),
    ).toEqual(["p2", "p3", "p3"]);
    expect(drawTicket(tickets, winners, () => 0).participantId).toBe("p2");
  });

  it("남은 티켓이 없으면 오류를 던진다", () => {
    const everyone: Winner[] = people.map((p) => ({
      participantId: p.id,
      tier: 3,
    }));

    expect(() => drawTicket(tickets, everyone, () => 0)).toThrow(
      NoEligibleTicketError,
    );
  });

  it("아홉 번 뽑아도 같은 사람이 두 번 나오지 않는다", () => {
    const crowd: Participant[] = Array.from({ length: 12 }, (_, i) => ({
      id: `p${i + 1}`,
      name: `참가자${i + 1}`,
      note: "",
      tickets: 3,
    }));
    const pool = expandTickets(crowd);
    const winners: Winner[] = [];

    for (const tier of buildPlan(eventCounts)) {
      // 늘 첫 장을 고르면 당첨자의 다른 티켓이 그대로 남아 있을 때 중복이 드러난다
      winners.push({
        participantId: drawTicket(pool, winners, () => 0).participantId,
        tier,
      });
    }

    expect(new Set(winners.map((w) => w.participantId)).size).toBe(9);
  });
});

describe("checkDrawSetup", () => {
  it("명단과 경품 수가 맞으면 문제가 없다", () => {
    expect(checkDrawSetup(people, { 1: 1, 2: 1, 3: 1 })).toEqual([]);
  });

  it("경품이 참가자보다 많으면 막는다", () => {
    expect(checkDrawSetup(people, eventCounts)[0]).toContain(
      "경품이 9개인데 참가자는 3명",
    );
  });

  it("명단이 비어 있으면 막는다", () => {
    expect(checkDrawSetup([], eventCounts)).toEqual(["명단이 비어 있어요."]);
  });

  it("등수별 인원이 허용 범위를 벗어나면 막는다", () => {
    expect(checkDrawSetup(people, { 1: 0, 2: 1, 3: 1 })[0]).toContain(
      "1등 인원",
    );
    expect(checkDrawSetup(people, { 1: 1, 2: 6, 3: 1 })[0]).toContain(
      "2등 인원",
    );
    expect(checkDrawSetup(people, { 1: 1, 2: 1, 3: 1.5 })[0]).toContain(
      "3등 인원",
    );
  });

  it("트리에 걸 수 있는 장수를 넘으면 막는다", () => {
    const crowd: Participant[] = [
      { id: "p1", name: "가", note: "", tickets: MAX_TOTAL_TICKETS + 1 },
      ...people,
    ];

    expect(checkDrawSetup(crowd, { 1: 1, 2: 1, 3: 1 })[0]).toContain(
      `${MAX_TOTAL_TICKETS}장까지`,
    );
  });
});

describe("assertWinnersMatch", () => {
  const plan = buildPlan({ 1: 1, 2: 1, 3: 1 });

  it("추첨 순서와 맞는 기록은 통과한다", () => {
    expect(() =>
      assertWinnersMatch(people, plan, [
        { participantId: "p2", tier: 3 },
        { participantId: "p1", tier: 2 },
      ]),
    ).not.toThrow();
  });

  it.each<[string, Winner[]]>([
    ["명단에 없는 사람", [{ participantId: "p9", tier: 3 }]],
    [
      "중복 당첨",
      [
        { participantId: "p1", tier: 3 },
        { participantId: "p1", tier: 2 },
      ],
    ],
    ["순서와 다른 등수", [{ participantId: "p1", tier: 1 }]],
    [
      "경품보다 많은 당첨자",
      [
        { participantId: "p1", tier: 3 },
        { participantId: "p2", tier: 2 },
        { participantId: "p3", tier: 1 },
        { participantId: "p3", tier: 1 },
      ],
    ],
  ])("%s 이(가) 있으면 거부한다", (_label, winners) => {
    expect(() => assertWinnersMatch(people, plan, winners)).toThrow(
      WinnerMismatchError,
    );
  });
});

describe("slotIndex", () => {
  const winners = [
    { participantId: "p1", tier: 3 },
    { participantId: "p2", tier: 3 },
    { participantId: "p3", tier: 2 },
    { participantId: "p4", tier: 3 },
    { participantId: "p5", tier: 2 },
    { participantId: "p6", tier: 1 },
  ] as const;

  it("같은 등수 안에서 뽑힌 순서대로 칸을 채운다", () => {
    expect(slotIndex(winners, 0)).toBe(0);
    expect(slotIndex(winners, 1)).toBe(1);
    expect(slotIndex(winners, 3)).toBe(2);
  });

  it("등수가 바뀌면 그 등수의 첫 칸부터 다시 센다", () => {
    expect(slotIndex(winners, 2)).toBe(0);
    expect(slotIndex(winners, 4)).toBe(1);
    expect(slotIndex(winners, 5)).toBe(0);
  });

  it("아직 없는 당첨자를 물으면 오류를 낸다", () => {
    expect(() => slotIndex(winners, 6)).toThrow(RangeError);
    expect(() => slotIndex([], 0)).toThrow(RangeError);
  });
});

describe("nextActionLabel", () => {
  const plan = buildPlan(eventCounts);

  it("처음에는 가장 낮은 등수부터 시작한다고 알린다", () => {
    expect(nextActionLabel("idle", plan, 0, 0)).toBe("추첨 시작 · 3등부터");
    expect(nextActionLabel("idle", buildPlan({ 1: 1, 2: 2, 3: 0 }), 0, 0)).toBe(
      "추첨 시작 · 2등부터",
    );
  });

  it("같은 등수 안에서는 몇 번째인지 보여 준다", () => {
    expect(nextActionLabel("revealed", plan, 1, 1)).toBe(
      "다음 추첨 · 3등 (2/5)",
    );
    expect(nextActionLabel("revealed", plan, 4, 4)).toBe(
      "다음 추첨 · 3등 (5/5)",
    );
    expect(nextActionLabel("revealed", plan, 7, 7)).toBe(
      "다음 추첨 · 2등 (3/3)",
    );
  });

  it("등수가 바뀌면 새 등수의 시작을 알린다", () => {
    expect(nextActionLabel("revealed", plan, 5, 5)).toBe("2등 추첨 시작");
    expect(nextActionLabel("revealed", plan, 8, 8)).toBe("1등 추첨 시작");
  });

  it("다 뽑았으면 모아 보기로 넘어간다", () => {
    expect(nextActionLabel("revealed", plan, 9, 9)).toBe("당첨자 모아 보기");
  });

  it("공개가 끊긴 당첨자가 있으면 새로 뽑지 않고 공개부터 한다", () => {
    expect(nextActionLabel("revealed", plan, 6, 5)).toBe("2등 결과 공개");
    expect(nextActionLabel("revealed", plan, 9, 8)).toBe("1등 결과 공개");
  });

  it("진행할 수 없는 상태를 알린다", () => {
    expect(nextActionLabel("busy", plan, 3, 3)).toBe("추첨 중…");
    expect(nextActionLabel("finale", plan, 9, 9)).toBe("추첨 완료");
    expect(nextActionLabel("error", plan, 3, 3)).toBe("멈춤");
  });
});

describe("formatResults", () => {
  it("1등부터 등수별로 이름을 모은다", () => {
    const text = formatResults("미스터리 박스", people, [
      { participantId: "p3", tier: 3 },
      { participantId: "p2", tier: 2 },
      { participantId: "p1", tier: 1 },
    ]);

    expect(text).toBe(
      "[미스터리 박스 당첨자]\n1등: 김하늘\n2등: 이서준 (1234)\n3등: 박지우",
    );
  });

  it("명단에 없는 당첨자가 있으면 오류를 던진다", () => {
    expect(() =>
      formatResults("행사", people, [{ participantId: "p9", tier: 1 }]),
    ).toThrow(WinnerMismatchError);
  });
});
