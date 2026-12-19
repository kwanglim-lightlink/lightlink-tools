import { describe, expect, it } from "vitest";
import { displayName, parseRoster } from "./roster";

const parse = (text: string, maxTicketsPerPerson = 3) =>
  parseRoster(text, { maxTicketsPerPerson });

describe("parseRoster", () => {
  it("탭과 쉼표로 나눈 줄을 모두 읽고 머리글 줄은 건너뛴다", () => {
    const result = parse(
      "이름\t티켓수\t구분\n김하늘\t3\t1234\n이서준, 2\n박지우",
    );

    expect(result.issues).toEqual([]);
    expect(result.participants).toEqual([
      { id: "p1", name: "김하늘", note: "1234", tickets: 3 },
      { id: "p2", name: "이서준", note: "", tickets: 2 },
      { id: "p3", name: "박지우", note: "", tickets: 1 },
    ]);
    expect(result.totalTickets).toBe(6);
  });

  it("빈 줄과 윈도우 줄바꿈을 무시한다", () => {
    const result = parse("\r\n김하늘,2\r\n\r\n이서준,1\r\n");

    expect(result.participants.map((p) => p.name)).toEqual([
      "김하늘",
      "이서준",
    ]);
  });

  it("이름과 구분이 같은 줄은 한 사람으로 합치고 합친 줄을 알려 준다", () => {
    const result = parse("김하늘\n이서준\n김하늘\n김하늘");

    expect(result.participants).toEqual([
      { id: "p1", name: "김하늘", note: "", tickets: 3 },
      { id: "p2", name: "이서준", note: "", tickets: 1 },
    ]);
    expect(result.merged).toEqual([
      { name: "김하늘", note: "", lines: [1, 3, 4], tickets: 3 },
    ]);
  });

  it("구분이 다르면 동명이인으로 따로 둔다", () => {
    const result = parse("김하늘,1,1234\n김하늘,2,5678");

    expect(result.participants).toHaveLength(2);
    expect(result.merged).toEqual([]);
  });

  it("구분이 숫자여도 둘째 칸만 티켓수로 읽는다", () => {
    const result = parse("김하늘,,1234");

    expect(result.participants).toEqual([
      { id: "p1", name: "김하늘", note: "1234", tickets: 1 },
    ]);
  });

  it.each([
    ["김하늘,세장", "티켓수는 숫자만"],
    ["김하늘,0", "1장 이상"],
    ["김하늘,-1", "티켓수는 숫자만"],
    ["김하늘,1.5", "티켓수는 숫자만"],
    [",2", "이름이 비어"],
    ["김하늘,1,가,나", "칸이 너무 많아요"],
    ["가나다라마바사아자차카타파,1", "12자까지"],
  ])("형식이 틀린 줄 %j 은 문제로 보고한다", (text, expected) => {
    const result = parse(text);

    expect(result.issues).toHaveLength(1);
    expect(result.issues[0].line).toBe(1);
    expect(result.issues[0].message).toContain(expected);
    expect(result.participants).toEqual([]);
  });

  it("한 사람의 티켓이 상한을 넘으면 문제로 보고한다", () => {
    expect(parse("김하늘,4").issues[0].message).toContain("3장까지");
    expect(parse("김하늘,2\n김하늘,2").issues[0]).toMatchObject({ line: 2 });
    expect(parse("김하늘,4", 5).issues).toEqual([]);
  });

  it("문제가 난 줄의 번호를 붙여 넣은 글 기준으로 알려 준다", () => {
    const result = parse("이름,티켓수\n김하늘,2\n\n이서준,많이");

    expect(result.issues).toEqual([
      { line: 4, message: "티켓수는 숫자만 적어 주세요: 많이" },
    ]);
  });
});

describe("displayName", () => {
  it("구분이 있으면 괄호로 붙인다", () => {
    expect(displayName({ name: "김하늘", note: "1234" })).toBe("김하늘 (1234)");
    expect(displayName({ name: "김하늘", note: "" })).toBe("김하늘");
  });
});
