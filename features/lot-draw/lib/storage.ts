import type {
  DrawSettings,
  PrizeTier,
  StageOrientation,
  Winner,
} from "../types";

const STORAGE_KEY = "lightlink:lot-draw:session:v1";

export type SavedSession = {
  rosterText: string;
  settings: DrawSettings;
  winners: Winner[];
  /**
   * 이름 공개까지 마친 당첨자 수. 당첨자는 뽑자마자 기록하므로 공개 도중에
   * 새로고침하면 winners보다 하나 적을 수 있다.
   */
  revealed: number;
};

export class SavedSessionError extends Error {
  constructor(detail: string, options?: ErrorOptions) {
    super(`저장된 추첨 기록을 읽지 못했어요: ${detail}`, options);
    this.name = "SavedSessionError";
  }
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0;

const isTier = (value: unknown): value is PrizeTier =>
  value === 1 || value === 2 || value === 3;

const isOrientation = (value: unknown): value is StageOrientation =>
  value === "landscape" || value === "portrait";

function readSettings(value: unknown): DrawSettings {
  if (!isRecord(value) || !isRecord(value.counts))
    throw new SavedSessionError("설정이 빠져 있어요.");
  const {
    eventTitle,
    brandLine,
    counts,
    maxTicketsPerPerson,
    orientation,
    soundEnabled,
    ambientMotion,
    startFullscreen,
  } = value;
  if (typeof eventTitle !== "string" || typeof brandLine !== "string") {
    throw new SavedSessionError("행사 이름이 글자가 아니에요.");
  }
  if (
    !isCount(counts[1]) ||
    !isCount(counts[2]) ||
    !isCount(counts[3]) ||
    !isCount(maxTicketsPerPerson)
  ) {
    throw new SavedSessionError("인원이나 티켓 수가 숫자가 아니에요.");
  }
  if (orientation !== undefined && !isOrientation(orientation)) {
    throw new SavedSessionError("화면 방향이 올바르지 않아요.");
  }
  if (soundEnabled !== undefined && typeof soundEnabled !== "boolean") {
    throw new SavedSessionError("효과음 설정이 올바르지 않아요.");
  }
  if (ambientMotion !== undefined && typeof ambientMotion !== "boolean") {
    throw new SavedSessionError("배경 연출 설정이 올바르지 않아요.");
  }
  if (startFullscreen !== undefined && typeof startFullscreen !== "boolean") {
    throw new SavedSessionError("전체 화면 설정이 올바르지 않아요.");
  }
  return {
    eventTitle,
    brandLine,
    counts: { 1: counts[1], 2: counts[2], 3: counts[3] },
    maxTicketsPerPerson,
    orientation: orientation ?? "landscape",
    soundEnabled: soundEnabled ?? true,
    ambientMotion: ambientMotion ?? true,
    startFullscreen: startFullscreen ?? false,
  };
}

function readWinners(value: unknown): Winner[] {
  if (!Array.isArray(value))
    throw new SavedSessionError("당첨자 목록이 빠져 있어요.");
  return value.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.participantId !== "string" ||
      !isTier(item.tier)
    ) {
      throw new SavedSessionError("당첨자 항목의 모양이 달라요.");
    }
    return { participantId: item.participantId, tier: item.tier };
  });
}

/**
 * @returns 저장된 기록이 없으면 null
 * @throws {SavedSessionError} 저장된 값이 깨져 있을 때
 */
export function loadSession(storage: StorageLike): SavedSession | null {
  const raw = storage.getItem(STORAGE_KEY);
  if (raw === null) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (cause) {
    throw new SavedSessionError("JSON 형식이 아니에요.", { cause });
  }
  if (!isRecord(parsed) || typeof parsed.rosterText !== "string") {
    throw new SavedSessionError("명단이 빠져 있어요.");
  }
  const winners = readWinners(parsed.winners);
  const { revealed } = parsed;
  if (
    !isCount(revealed) ||
    revealed > winners.length ||
    revealed < winners.length - 1
  ) {
    throw new SavedSessionError("공개한 당첨자 수가 당첨 기록과 맞지 않아요.");
  }
  return {
    rosterText: parsed.rosterText,
    settings: readSettings(parsed.settings),
    winners,
    revealed,
  };
}

export function saveSession(storage: StorageLike, session: SavedSession): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearSession(storage: StorageLike): void {
  storage.removeItem(STORAGE_KEY);
}
