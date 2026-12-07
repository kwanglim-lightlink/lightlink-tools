import { secureRandomInt } from "../lib/random";

export type WeightedExclusionPolicy =
  | "remove-person"
  | "remove-ticket"
  | "keep-all";

export type ParticipantWeight = {
  key: string;
  name: string;
  count: number;
  probability: number;
};

export type WeightedSample = {
  index: number;
  name: string;
  count: number;
  totalTickets: number;
  probability: number;
};

export type WeightedDrawRecord = {
  round: number;
  name: string;
  slotNumber: number;
  ticketCountAtDraw: number;
  totalTicketsAtDraw: number;
  probabilityAtDraw: number;
};

const MAX_MULTIPLIER_PER_LINE = 200;
const MAX_TOTAL_TICKETS = 5_000;

/**
 * Parses raw participant entries while preserving duplicates so repeated names
 * naturally carry higher weight. Also supports explicit multiplier syntax such
 * as `김민수 x3`, `김민수 ×3`, or `김민수 *3`.
 */
export function parseWeightedEntries(raw: string): string[] {
  const tokens = raw
    .split(/[\r\n,\t]+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0);

  const tickets: string[] = [];

  for (const token of tokens) {
    if (tickets.length >= MAX_TOTAL_TICKETS) break;

    const match = token.match(/^(.+?)\s*[x×*]\s*(\d+)$/i);
    if (match) {
      const name = match[1].trim();
      const requested = Number.parseInt(match[2], 10);
      if (name.length > 0 && Number.isInteger(requested) && requested > 0) {
        const count = Math.min(
          requested,
          MAX_MULTIPLIER_PER_LINE,
          MAX_TOTAL_TICKETS - tickets.length,
        );
        for (let i = 0; i < count; i += 1) {
          tickets.push(name);
        }
        continue;
      }
    }

    tickets.push(token);
  }

  return tickets;
}

export function normalizeParticipantKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export function summarizeParticipants(
  tickets: readonly string[],
): ParticipantWeight[] {
  const total = tickets.length;
  if (total === 0) return [];

  const map = new Map<string, { name: string; count: number; order: number }>();

  tickets.forEach((rawName, index) => {
    const key = normalizeParticipantKey(rawName);
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(key, { name: rawName.trim(), count: 1, order: index });
    }
  });

  return Array.from(map.entries())
    .sort((a, b) => b[1].count - a[1].count || a[1].order - b[1].order)
    .map(([key, info]) => ({
      key,
      name: info.name,
      count: info.count,
      probability: info.count / total,
    }));
}

export function formatRawFromSummary(
  participants: readonly Pick<ParticipantWeight, "name" | "count">[],
): string {
  const lines: string[] = [];
  for (const participant of participants) {
    for (let i = 0; i < participant.count; i += 1) {
      lines.push(participant.name);
    }
  }
  return lines.join("\n");
}

export function adjustParticipantWeight(
  tickets: readonly string[],
  targetKey: string,
  delta: number,
): string[] {
  if (delta === 0) return [...tickets];

  if (delta > 0) {
    const existing = tickets.find(
      (ticket) => normalizeParticipantKey(ticket) === targetKey,
    );
    if (!existing) return [...tickets];
    const additions = Array.from(
      { length: Math.min(delta, MAX_TOTAL_TICKETS - tickets.length) },
      () => existing,
    );
    return [...tickets, ...additions];
  }

  let toRemove = Math.abs(delta);
  const next: string[] = [];
  for (let i = tickets.length - 1; i >= 0; i -= 1) {
    if (
      toRemove > 0 &&
      normalizeParticipantKey(tickets[i]) === targetKey
    ) {
      toRemove -= 1;
      continue;
    }
    next.push(tickets[i]);
  }
  next.reverse();
  return next;
}

/**
 * Draws one ticket uniformly from the expanded ticket array using unbiased
 * CSPRNG (`secureRandomInt`), so a person with k tickets out of N total
 * tickets has exact probability k / N.
 */
export function sampleWeightedTicket(
  tickets: readonly string[],
): WeightedSample | null {
  if (tickets.length === 0) return null;

  const index = secureRandomInt(tickets.length);
  const name = tickets[index];
  const key = normalizeParticipantKey(name);
  let count = 0;
  for (const ticket of tickets) {
    if (normalizeParticipantKey(ticket) === key) {
      count += 1;
    }
  }

  return {
    index,
    name,
    count,
    totalTickets: tickets.length,
    probability: count / tickets.length,
  };
}

export function applyExclusionPolicy(
  tickets: readonly string[],
  drawnIndex: number,
  drawnName: string,
  policy: WeightedExclusionPolicy,
): string[] {
  if (policy === "keep-all") {
    return [...tickets];
  }

  if (policy === "remove-ticket") {
    if (drawnIndex < 0 || drawnIndex >= tickets.length) {
      const fallbackIdx = tickets.findIndex(
        (ticket) =>
          normalizeParticipantKey(ticket) ===
          normalizeParticipantKey(drawnName),
      );
      if (fallbackIdx === -1) return [...tickets];
      return [
        ...tickets.slice(0, fallbackIdx),
        ...tickets.slice(fallbackIdx + 1),
      ];
    }
    return [...tickets.slice(0, drawnIndex), ...tickets.slice(drawnIndex + 1)];
  }

  const targetKey = normalizeParticipantKey(drawnName);
  return tickets.filter(
    (ticket) => normalizeParticipantKey(ticket) !== targetKey,
  );
}

export function formatProbabilityPercent(probability: number): string {
  const percent = probability * 100;
  if (percent >= 10 || Number.isInteger(percent)) {
    return `${percent.toFixed(1).replace(/\.0$/, "")}%`;
  }
  return `${percent.toFixed(1)}%`;
}

export function formatWeightedDrawResults(
  records: readonly WeightedDrawRecord[],
  includeProbability: boolean,
): string {
  if (records.length === 0) return "";

  const lines = ["[Lightlink 제비뽑기 결과]", ""];
  for (const record of records) {
    const suffix = includeProbability
      ? ` (${record.ticketCountAtDraw}/${record.totalTicketsAtDraw} · ${formatProbabilityPercent(record.probabilityAtDraw)})`
      : "";
    lines.push(`${record.round}회차: ${record.name}${suffix}`);
  }
  return lines.join("\n");
}
