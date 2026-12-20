import { describe, expect, it } from "vitest";
import {
  SavedSessionError,
  clearSession,
  loadSession,
  saveSession,
  type SavedSession,
} from "./storage";

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

const KEY = "lightlink:lot-draw:session:v1";
const session: SavedSession = {
  rosterText: "김하늘,3\n이서준,1",
  settings: {
    eventTitle: "미스터리 박스",
    brandLine: "LightLink",
    counts: { 1: 1, 2: 3, 3: 5 },
    maxTicketsPerPerson: 3,
    orientation: "landscape",
    soundEnabled: true,
    ambientMotion: true,
    startFullscreen: false,
  },
  winners: [{ participantId: "p2", tier: 3 }],
  revealed: 1,
};

describe("추첨 기록 저장", () => {
  it("저장한 기록을 그대로 다시 읽는다", () => {
    const storage = fakeStorage();

    saveSession(storage, session);

    expect(loadSession(storage)).toEqual(session);
  });

  it("공개가 끝나지 않은 당첨자 한 명까지는 그대로 읽는다", () => {
    const storage = fakeStorage();
    saveSession(storage, { ...session, revealed: 0 });

    expect(loadSession(storage)?.revealed).toBe(0);
  });

  it("저장된 기록이 없으면 null을 돌려준다", () => {
    expect(loadSession(fakeStorage())).toBeNull();
  });

  it("세로 모드와 연출·전체 화면 설정도 그대로 다시 읽는다", () => {
    const storage = fakeStorage();
    const custom: SavedSession = {
      ...session,
      settings: {
        ...session.settings,
        orientation: "portrait",
        soundEnabled: false,
        ambientMotion: false,
        startFullscreen: true,
      },
    };

    saveSession(storage, custom);

    expect(loadSession(storage)).toEqual(custom);
  });

  it("예전 기록에 화면 방향이나 연출 설정이 없으면 기본값으로 읽는다", () => {
    const {
      orientation: _o,
      soundEnabled: _s,
      ambientMotion: _a,
      startFullscreen: _f,
      ...legacySettings
    } = session.settings;
    const legacy = JSON.stringify({ ...session, settings: legacySettings });

    expect(loadSession(fakeStorage({ [KEY]: legacy }))?.settings).toEqual({
      ...legacySettings,
      orientation: "landscape",
      soundEnabled: true,
      ambientMotion: true,
      startFullscreen: false,
    });
  });

  it("지우면 다시 읽히지 않는다", () => {
    const storage = fakeStorage();
    saveSession(storage, session);

    clearSession(storage);

    expect(loadSession(storage)).toBeNull();
  });

  it.each([
    ["JSON이 아닌 값", "{oops"],
    ["명단이 없는 값", JSON.stringify({ ...session, rosterText: undefined })],
    ["설정이 없는 값", JSON.stringify({ ...session, settings: null })],
    [
      "인원이 숫자가 아닌 값",
      JSON.stringify({
        ...session,
        settings: { ...session.settings, counts: { 1: "1", 2: 3, 3: 5 } },
      }),
    ],
    [
      "잘못된 화면 방향",
      JSON.stringify({
        ...session,
        settings: { ...session.settings, orientation: "square" },
      }),
    ],
    [
      "잘못된 효과음 설정",
      JSON.stringify({
        ...session,
        settings: { ...session.settings, soundEnabled: "on" },
      }),
    ],
    [
      "잘못된 배경 연출 설정",
      JSON.stringify({
        ...session,
        settings: { ...session.settings, ambientMotion: 1 },
      }),
    ],
    [
      "잘못된 전체 화면 설정",
      JSON.stringify({
        ...session,
        settings: { ...session.settings, startFullscreen: "yes" },
      }),
    ],
    ["당첨자가 배열이 아닌 값", JSON.stringify({ ...session, winners: {} })],
    [
      "없는 등수의 당첨자",
      JSON.stringify({
        ...session,
        winners: [{ participantId: "p1", tier: 4 }],
      }),
    ],
    ["배열로 저장된 값", "[]"],
    ["공개 수가 없는 값", JSON.stringify({ ...session, revealed: undefined })],
    ["당첨자보다 많은 공개 수", JSON.stringify({ ...session, revealed: 2 })],
    [
      "두 명 넘게 밀린 공개 수",
      JSON.stringify({
        ...session,
        winners: [
          { participantId: "p1", tier: 3 },
          { participantId: "p2", tier: 3 },
        ],
        revealed: 0,
      }),
    ],
  ])("%s 은 오류로 알린다", (_label, raw) => {
    expect(() => loadSession(fakeStorage({ [KEY]: raw }))).toThrow(
      SavedSessionError,
    );
  });
});
