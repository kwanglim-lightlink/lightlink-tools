import type { LotTicket, NameDrawRecord, OrderEntry } from "../types";

const MAX_UINT32 = 0x1_0000_0000;

/**
 * Generates an unbiased random integer in [0, maxExclusive) using Web Crypto
 * rejection sampling so modulo bias never skews draw results.
 */
export function secureRandomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new Error("maxExclusive must be a positive integer.");
  }
  if (maxExclusive === 1) {
    return 0;
  }

  if (typeof globalThis.crypto?.getRandomValues === "function") {
    const limit = MAX_UINT32 - (MAX_UINT32 % maxExclusive);
    const buffer = new Uint32Array(1);
    while (true) {
      globalThis.crypto.getRandomValues(buffer);
      if (buffer[0] < limit) {
        return buffer[0] % maxExclusive;
      }
    }
  }

  return Math.floor(Math.random() * maxExclusive);
}

export function shuffleArray<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = secureRandomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function parseEntries(raw: string): string[] {
  return raw
    .split(/[\r\n,\t]+/)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

export function createPresetTickets(
  totalCount: number,
  winnerCount: number,
  winnerLabel: string,
  loserLabel: string,
  seedPrefix: string,
): LotTicket[] {
  const safeTotal = Math.max(2, Math.min(50, Math.floor(totalCount)));
  const safeWinners = Math.max(1, Math.min(safeTotal, Math.floor(winnerCount)));
  const cleanWinner = winnerLabel.trim() || "당첨";
  const cleanLoser = loserLabel.trim() || "꽝";

  const pool = [
    ...Array.from({ length: safeWinners }, () => ({
      label: cleanWinner,
      isWinner: true,
    })),
    ...Array.from({ length: safeTotal - safeWinners }, () => ({
      label: cleanLoser,
      isWinner: false,
    })),
  ];

  return shuffleArray(pool).map((item, index) => ({
    id: `${seedPrefix}-${index + 1}`,
    number: index + 1,
    label: item.label,
    isWinner: item.isWinner,
    revealed: false,
    revealedOrder: null,
  }));
}

export function createCustomTickets(
  items: readonly string[],
  seedPrefix: string,
): LotTicket[] {
  return shuffleArray(items).map((label, index) => ({
    id: `${seedPrefix}-${index + 1}`,
    number: index + 1,
    label,
    isWinner: true,
    revealed: false,
    revealedOrder: null,
  }));
}

export function createOrderEntries(
  items: readonly string[],
  revealAll: boolean,
  seedPrefix: string,
): OrderEntry[] {
  return shuffleArray(items).map((name, index) => ({
    id: `${seedPrefix}-${index + 1}`,
    rank: index + 1,
    name,
    revealed: revealAll,
  }));
}

export function formatTicketResults(
  tickets: readonly LotTicket[],
  isCustomMode: boolean,
): string {
  const revealed = tickets
    .filter((ticket) => ticket.revealed)
    .sort((a, b) => (a.revealedOrder ?? 0) - (b.revealedOrder ?? 0));

  if (revealed.length === 0) {
    return "";
  }

  const lines = ["[Lightlink 제비뽑기 결과]"];
  if (!isCustomMode) {
    const winners = revealed.filter((ticket) => ticket.isWinner);
    lines.push(
      `공개 ${revealed.length}/${tickets.length} · 당첨 ${winners.length}개`,
    );
  } else {
    lines.push(`공개 ${revealed.length}/${tickets.length}`);
  }
  lines.push("");

  for (const ticket of revealed) {
    lines.push(
      `${ticket.revealedOrder}. 제비 ${ticket.number} → ${ticket.label}`,
    );
  }

  return lines.join("\n");
}

export function formatNameDrawResults(
  records: readonly NameDrawRecord[],
): string {
  if (records.length === 0) {
    return "";
  }

  const lines = ["[Lightlink 이름 추첨 결과]", ""];
  for (const record of records) {
    lines.push(`${record.round}회차: ${record.winners.join(", ")}`);
  }
  return lines.join("\n");
}

export function formatOrderResults(entries: readonly OrderEntry[]): string {
  const revealed = entries.filter((entry) => entry.revealed);
  if (revealed.length === 0) {
    return "";
  }

  const lines = ["[Lightlink 순서 정하기 결과]", ""];
  for (const entry of revealed) {
    lines.push(`${entry.rank}번. ${entry.name}`);
  }
  return lines.join("\n");
}
