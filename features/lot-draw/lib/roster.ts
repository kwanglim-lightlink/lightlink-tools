import type { Participant } from "../types";

export const MAX_NAME_LENGTH = 12;
export const MAX_NOTE_LENGTH = 12;

export const ROSTER_EXAMPLE = [
  "이름\t티켓수\t구분",
  "김하늘\t3\t1234",
  "이서준\t2",
  "박지우",
].join("\n");

export type RosterIssue = {
  /** 붙여 넣은 글에서 몇 번째 줄인지 (1부터) */
  line: number;
  message: string;
};

export type MergedEntry = {
  name: string;
  note: string;
  lines: number[];
  tickets: number;
};

export type RosterResult = {
  participants: Participant[];
  issues: RosterIssue[];
  /** 여러 줄에 걸쳐 나와 한 사람으로 합친 항목. 동명이인이 섞였는지 확인하는 용도. */
  merged: MergedEntry[];
  totalTickets: number;
};

const HEADER_NAMES = new Set(["이름", "성명", "name"]);

const splitCells = (line: string): string[] =>
  line.split(line.includes("\t") ? "\t" : ",").map((cell) => cell.trim());

const charCount = (value: string): number => Array.from(value).length;

/**
 * 명단 글을 참가자 목록으로 바꾼다.
 *
 * 한 줄에 한 명씩 `이름, 티켓수, 구분` 순서로 적는다. 칸은 탭이나 쉼표로
 * 나누고, 티켓수를 비우면 1장, 구분은 생략할 수 있다. 이름과 구분이 모두
 * 같은 줄은 한 사람으로 보고 티켓을 더한다.
 *
 * 형식이 틀린 줄은 버리지 않고 `issues`에 담아 돌려준다. `issues`가 비어
 * 있지 않으면 `participants`를 추첨에 쓰면 안 된다.
 */
export function parseRoster(
  text: string,
  options: { maxTicketsPerPerson: number },
): RosterResult {
  const { maxTicketsPerPerson } = options;
  const issues: RosterIssue[] = [];
  const byKey = new Map<
    string,
    { participant: Participant; lines: number[] }
  >();
  let sawContent = false;

  text.split(/\r?\n/).forEach((rawLine, index) => {
    const line = index + 1;
    if (rawLine.trim() === "") return;

    const cells = splitCells(rawLine);
    const isFirstContentLine = !sawContent;
    sawContent = true;
    if (isFirstContentLine && HEADER_NAMES.has(cells[0].toLowerCase())) return;

    const [name = "", ticketCell = "", note = "", ...rest] = cells;
    if (rest.some((cell) => cell !== "")) {
      issues.push({
        line,
        message:
          "칸이 너무 많아요. 이름, 티켓수, 구분 순서로 세 칸까지만 적어 주세요.",
      });
      return;
    }
    if (name === "") {
      issues.push({ line, message: "이름이 비어 있어요." });
      return;
    }
    if (charCount(name) > MAX_NAME_LENGTH) {
      issues.push({
        line,
        message: `이름은 ${MAX_NAME_LENGTH}자까지 쓸 수 있어요: ${name}`,
      });
      return;
    }
    if (charCount(note) > MAX_NOTE_LENGTH) {
      issues.push({
        line,
        message: `구분은 ${MAX_NOTE_LENGTH}자까지 쓸 수 있어요: ${note}`,
      });
      return;
    }
    if (ticketCell !== "" && !/^\d+$/.test(ticketCell)) {
      issues.push({
        line,
        message: `티켓수는 숫자만 적어 주세요: ${ticketCell}`,
      });
      return;
    }
    const tickets = ticketCell === "" ? 1 : Number(ticketCell);
    if (tickets < 1) {
      issues.push({ line, message: "티켓수는 1장 이상이어야 해요." });
      return;
    }

    const key = `${name}\u0000${note}`;
    const existing = byKey.get(key);
    if (existing) {
      existing.participant.tickets += tickets;
      existing.lines.push(line);
    } else {
      byKey.set(key, {
        participant: { id: `p${byKey.size + 1}`, name, note, tickets },
        lines: [line],
      });
    }
  });

  const participants: Participant[] = [];
  const merged: MergedEntry[] = [];
  for (const { participant, lines } of byKey.values()) {
    participants.push(participant);
    if (lines.length > 1) {
      merged.push({
        name: participant.name,
        note: participant.note,
        lines,
        tickets: participant.tickets,
      });
    }
    if (participant.tickets > maxTicketsPerPerson) {
      issues.push({
        line: lines[lines.length - 1],
        message: `${displayName(participant)}님의 티켓이 ${participant.tickets}장이에요. 한 사람은 ${maxTicketsPerPerson}장까지예요.`,
      });
    }
  }
  issues.sort((a, b) => a.line - b.line);

  return {
    participants,
    issues,
    merged,
    totalTickets: participants.reduce((sum, p) => sum + p.tickets, 0),
  };
}

export function displayName(
  participant: Pick<Participant, "name" | "note">,
): string {
  return participant.note
    ? `${participant.name} (${participant.note})`
    : participant.name;
}
