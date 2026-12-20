"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Jua } from "next/font/google";
import {
  ClipboardCopy,
  ListChecks,
  Maximize2,
  Minimize2,
  RectangleHorizontal,
  RectangleVertical,
  RotateCcw,
  Snowflake,
  Volume2,
  VolumeX,
} from "lucide-react";
import { buildPlan, formatResults, nextActionLabel } from "../lib/draw";
import { labelFontSize } from "../lib/fit";
import type { DrawDirector, DrawSnapshot } from "../scene/draw-director";
import type {
  DrawSettings,
  Participant,
  PrizeTier,
  StageOrientation,
  Winner,
} from "../types";
import styles from "./draw-stage.module.css";

const jua = Jua({ weight: "400", subsets: ["latin"], display: "swap" });

type Props = {
  participants: readonly Participant[];
  settings: DrawSettings;
  initialWinners: readonly Winner[];
  /** initialWinners 가운데 이름 공개까지 마친 수 */
  initialRevealed: number;
  /** 당첨자가 정해지거나 공개될 때마다 불린다. 기록을 남기지 못하면 예외를 던져야 한다. */
  onProgress(winners: Winner[], revealed: number): void;
  onOrientationChange(orientation: StageOrientation): void;
  onRestart(): void;
  onEditRoster(): void;
};

type Notice = { kind: "error" | "info"; text: string };

const TIER_COLUMNS: { side: "left" | "right"; tiers: PrizeTier[] }[] = [
  { side: "left", tiers: [1, 2] },
  { side: "right", tiers: [3] },
];

/*
 * 아래 숫자는 draw-stage.module.css의 글자 크기·칸 너비(cqw)와 짝을 이룬다.
 * 긴 이름이 말줄임표로 잘리지 않도록 칸 안쪽 너비에 맞춰 글자를 줄이는 데 쓴다.
 */
const SLOT_FONT = { main: 3.1, side: 2.1 };
const SLOT_ROOM = 18;
const FINALE_MANY = 5;

function portraitSlotCols(tier: PrizeTier, count: number): 1 | 2 | 3 | 4 {
  if (tier === 1 || count <= 1) return 1;
  if (tier === 2) {
    if (count === 2 || count === 4) return 2;
    return 3;
  }
  if (count === 2) return 2;
  if (count === 4 || count >= 7) return 4;
  return 3;
}

function portraitSlotFit(tier: PrizeTier, count: number): [number, number] {
  if (tier === 1) return [5.4, 54];
  const cols = portraitSlotCols(tier, count);
  if (cols === 1) return [4.0, 38];
  if (cols === 2) return [3.9, 36];
  if (cols === 3) return [3.7, 23.5];
  return [3.4, 16.8];
}

function finaleFit(
  orientation: StageOrientation,
  tier: PrizeTier,
  count: number,
): [number, number] {
  if (orientation === "portrait") {
    if (tier === 1) return [8.2, 64];
    const cols = portraitSlotCols(tier, count);
    if (cols === 1) return [4.8, 42];
    if (cols === 2) return [4.4, 34];
    if (cols === 3) return [4.0, 23];
    return [3.6, 17];
  }
  if (tier === 1) return [4.8, 29];
  return count > FINALE_MANY ? [1.9, 11.4] : [2.3, 20];
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function DrawStage({
  participants,
  settings,
  initialWinners,
  initialRevealed,
  onProgress,
  onOrientationChange,
  onRestart,
  onEditRoster,
}: Props) {
  const shellRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);
  const bannerTitleRef = useRef<HTMLDivElement>(null);
  const bannerSubRef = useRef<HTMLDivElement>(null);
  const revealRef = useRef<HTMLDivElement>(null);
  const revealBadgeRef = useRef<HTMLDivElement>(null);
  const revealNameRef = useRef<HTMLDivElement>(null);
  const revealSubRef = useRef<HTMLDivElement>(null);
  const toastRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const directorRef = useRef<DrawDirector | null>(null);
  const onProgressRef = useRef(onProgress);
  const orientationRef = useRef(settings.orientation);

  const [snapshot, setSnapshot] = useState<DrawSnapshot | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const [ambientOn, setAmbientOn] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);

  const orientation = settings.orientation;
  const portrait = orientation === "portrait";
  const plan = useMemo(() => buildPlan(settings.counts), [settings.counts]);
  const byId = useMemo(
    () => new Map(participants.map((p) => [p.id, p])),
    [participants],
  );

  useEffect(() => {
    onProgressRef.current = onProgress;
  }, [onProgress]);

  useEffect(() => {
    orientationRef.current = orientation;
    directorRef.current?.setOrientation(orientation);
  }, [orientation]);

  useEffect(() => {
    let cancelled = false;
    let director: DrawDirector | null = null;
    setAmbientOn(
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    );

    // three.js는 용량이 커서 명단 입력 화면에서는 받지 않고 무대가 열릴 때 받는다
    import("../scene/draw-director")
      .then(({ DrawDirector }) => {
        const refs = {
          stage: stageRef.current,
          canvas: canvasRef.current,
          banner: bannerRef.current,
          bannerTitle: bannerTitleRef.current,
          bannerSub: bannerSubRef.current,
          reveal: revealRef.current,
          revealBadge: revealBadgeRef.current,
          revealName: revealNameRef.current,
          revealSub: revealSubRef.current,
          toast: toastRef.current,
          tip: tipRef.current,
        };
        if (cancelled) return;
        const missing = Object.entries(refs).find(([, element]) => !element);
        if (missing)
          throw new Error(`무대 요소를 찾지 못했어요: ${missing[0]}`);
        director = new DrawDirector({
          elements: refs as {
            [K in keyof typeof refs]: NonNullable<(typeof refs)[K]>;
          },
          participants,
          plan,
          counts: settings.counts,
          winners: initialWinners,
          revealed: initialRevealed,
          eventTitle: settings.eventTitle,
          fontFamily: jua.style.fontFamily,
          orientation: orientationRef.current,
          onChange: setSnapshot,
          onProgress(winners, revealed) {
            try {
              onProgressRef.current(winners, revealed);
            } catch (error) {
              console.error(error);
              setNotice({
                kind: "error",
                text: `당첨 기록을 브라우저에 저장하지 못했어요. 새로고침하면 결과가 사라지니 끝나면 바로 결과를 복사해 두세요. (${errorText(error)})`,
              });
            }
          },
        });
        directorRef.current = director;
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        console.error(error);
        setLoadError(errorText(error));
      });

    return () => {
      cancelled = true;
      director?.dispose();
      directorRef.current = null;
    };
    // 무대는 한 번 세우면 끝까지 쓴다. 명단이나 설정이 바뀌면 부모가 key를 바꿔 통째로 다시 만든다.
  }, []);

  const advance = useCallback(() => {
    setNotice((current) => (current?.kind === "info" ? null : current));
    directorRef.current?.next();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== " " && event.key !== "Enter") return;
      // 키를 누르고 있으면 반복 입력이 다음 추첨까지 넘겨 버려 당첨자 화면이 금방 지나간다
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey)
        return;
      const target = event.target;
      if (
        target instanceof HTMLButtonElement ||
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLAnchorElement
      )
        return;
      event.preventDefault();
      advance();
    };
    const onFullscreen = () =>
      setFullscreen(document.fullscreenElement === shellRef.current);
    document.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFullscreen);
    };
  }, [advance]);

  const phase = snapshot?.phase ?? null;
  const busy = phase === "busy";
  const shownWinners = snapshot
    ? snapshot.winners.slice(0, snapshot.shown)
    : [];
  const namesOf = (tier: PrizeTier) =>
    shownWinners
      .filter((w) => w.tier === tier)
      .map((w) => byId.get(w.participantId) ?? null);

  const toggleSound = () => {
    const on = !soundOn;
    setSoundOn(on);
    directorRef.current?.setSound(on);
  };
  const toggleAmbient = () => {
    const on = !ambientOn;
    setAmbientOn(on);
    directorRef.current?.setAmbient(on);
  };
  const toggleFullscreen = () => {
    const shell = shellRef.current;
    if (!shell) return;
    const request = document.fullscreenElement
      ? document.exitFullscreen()
      : shell.requestFullscreen();
    request.catch((error: unknown) => {
      console.error(error);
      setNotice({
        kind: "error",
        text: `전체 화면으로 바꾸지 못했어요. (${errorText(error)})`,
      });
    });
  };
  const copyResults = () => {
    if (!snapshot) return;
    let text: string;
    try {
      text = formatResults(settings.eventTitle, participants, shownWinners);
    } catch (error) {
      console.error(error);
      setNotice({ kind: "error", text: errorText(error) });
      return;
    }
    navigator.clipboard.writeText(text).then(
      () => setNotice({ kind: "info", text: "당첨자 명단을 복사했어요." }),
      (error: unknown) => {
        console.error(error);
        setNotice({
          kind: "error",
          text: `복사하지 못했어요. 화면의 이름을 직접 옮겨 적어 주세요. (${errorText(error)})`,
        });
      },
    );
  };
  const restart = () => {
    const drawn = snapshot?.winners.length ?? 0;
    if (
      drawn > 0 &&
      !window.confirm(
        `지금까지 뽑은 당첨자 ${drawn}명의 기록을 지우고 처음부터 다시 뽑을까요?`,
      )
    )
      return;
    onRestart();
  };

  const titleLength = Math.max(1, Array.from(settings.eventTitle).length);
  const failure = snapshot?.error ?? null;

  const renderSlot = (
    tier: PrizeTier,
    index: number,
    person: Participant | null | undefined,
    fit: [number, number],
  ) => (
    <div
      key={index}
      className={styles.slot}
      data-tier={tier}
      data-slot={`${tier}-${index}`}
      data-filled={person ? "1" : "0"}
      style={
        person
          ? {
              fontSize: `${labelFontSize(person, ...fit)}cqw`,
            }
          : undefined
      }
    >
      {person ? (
        <>
          <span className={styles.slotName}>{person.name}</span>
          {person.note && (
            <span className={styles.slotNote}>{person.note}</span>
          )}
        </>
      ) : (
        "?"
      )}
    </div>
  );

  return (
    <div
      className={styles.shell}
      data-orientation={orientation}
      ref={shellRef}
    >
      <div
        className={`${styles.stage} ${jua.className}`}
        data-orientation={orientation}
        ref={stageRef}
      >
        <canvas className={styles.gl} ref={canvasRef} />
        {!snapshot && (
          <div className={styles.loading}>
            {loadError
              ? `무대를 열지 못했어요. ${loadError}`
              : "트리를 세우는 중이에요…"}
          </div>
        )}

        {portrait ? (
          <>
            <div className={styles.portraitTop}>
              <div className={styles.head}>
                <div className={styles.brand}>{settings.brandLine}</div>
                <div
                  className={`${styles.title1} ${styles.goldText}`}
                  style={{
                    fontSize: `${Math.min(7.6, 52 / titleLength)}cqw`,
                  }}
                >
                  {settings.eventTitle}
                </div>
                <div className={styles.title2}>당첨자 추첨</div>
              </div>
              <div className={`${styles.head} ${styles.stat}`}>
                <div className={styles.statKey}>트리에 걸린 티켓</div>
                <div className={styles.statValue}>
                  <b>{snapshot?.ticketsLeft ?? 0}</b>장 ·{" "}
                  <b>{snapshot?.peopleLeft ?? 0}</b>명
                </div>
              </div>
            </div>

            <div className={styles.portraitBoard}>
              {settings.counts[1] > 0 && (
                <div className={styles.portraitRow1}>
                  <div className={styles.groupHead}>
                    <i data-tier={1} />
                    1등 <small>{settings.counts[1]}명</small>
                  </div>
                  <div className={styles.portraitMainSlot}>
                    {renderSlot(
                      1,
                      0,
                      namesOf(1)[0],
                      portraitSlotFit(1, settings.counts[1]),
                    )}
                  </div>
                </div>
              )}
              {([2, 3] as const)
                .filter((tier) => settings.counts[tier] > 0)
                .map((tier) => {
                  const count = settings.counts[tier];
                  const names = namesOf(tier);
                  const cols = portraitSlotCols(tier, count);
                  const fit = portraitSlotFit(tier, count);
                  return (
                    <div key={tier} className={styles.portraitTier}>
                      <div className={styles.groupHead}>
                        <i data-tier={tier} />
                        {tier}등 <small>{count}명</small>
                      </div>
                      <div
                        className={styles.portraitSlots}
                        data-cols={cols}
                      >
                        {Array.from({ length: count }, (_, i) =>
                          renderSlot(tier, i, names[i], fit),
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </>
        ) : (
          TIER_COLUMNS.map(({ side, tiers }) => (
            <div key={side} className={`${styles.col} ${styles[side]}`}>
              {side === "left" ? (
                <div className={styles.head}>
                  <div className={styles.brand}>{settings.brandLine}</div>
                  <div
                    className={`${styles.title1} ${styles.goldText}`}
                    style={{
                      fontSize: `${Math.min(3.7, 23 / titleLength)}cqw`,
                    }}
                  >
                    {settings.eventTitle}
                  </div>
                  <div className={styles.title2}>당첨자 추첨</div>
                </div>
              ) : (
                <div className={`${styles.head} ${styles.stat}`}>
                  <div className={styles.statKey}>트리에 걸린 티켓</div>
                  <div className={styles.statValue}>
                    <b>{snapshot?.ticketsLeft ?? 0}</b>장 ·{" "}
                    <b>{snapshot?.peopleLeft ?? 0}</b>명
                  </div>
                </div>
              )}
              {tiers
                .filter((tier) => settings.counts[tier] > 0)
                .map((tier) => {
                  const names = namesOf(tier);
                  const fit: [number, number] = [
                    tier === 1 ? SLOT_FONT.main : SLOT_FONT.side,
                    SLOT_ROOM,
                  ];
                  return (
                    <div key={tier}>
                      <div className={styles.groupHead}>
                        <i data-tier={tier} />
                        {tier}등 <small>{settings.counts[tier]}명</small>
                      </div>
                      <div
                        className={styles.slots}
                        style={{ marginTop: "0.9cqw" }}
                      >
                        {Array.from({ length: settings.counts[tier] }, (_, i) =>
                          renderSlot(tier, i, names[i], fit),
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          ))
        )}

        <div className={styles.dimmer} />
        <div className={styles.banner} ref={bannerRef} hidden>
          <div
            className={`${styles.bannerTitle} ${styles.goldText}`}
            ref={bannerTitleRef}
          />
          <div className={styles.bannerSub} ref={bannerSubRef} />
        </div>
        <div className={styles.reveal} ref={revealRef} hidden>
          <div className={styles.revealBadge} ref={revealBadgeRef} />
          <div className={styles.revealName} ref={revealNameRef} />
          <div className={styles.revealSub} ref={revealSubRef} />
        </div>
        <div className={styles.toast} ref={toastRef} hidden />
        <div className={styles.tip} ref={tipRef} />

        {phase === "finale" && snapshot && (
          <div className={styles.finale}>
            <div className={styles.finBrand}>{settings.brandLine}</div>
            <div className={`${styles.finTitle} ${styles.goldText}`}>
              {settings.eventTitle} 당첨을 축하합니다!
            </div>
            <div className={styles.finCols}>
              {(portrait ? ([1, 2, 3] as const) : ([2, 1, 3] as const)).map(
                (tier) => {
                  const names = namesOf(tier);
                  if (portrait && names.length === 0) return null;
                  const cols = portraitSlotCols(tier, names.length);
                  return (
                    <div
                      key={tier}
                      className={`${styles.finCol} ${tier === 1 ? styles.finMain : ""}`}
                    >
                      {names.length > 0 && (
                        <>
                          <div className={styles.finBoxWrap}>
                            <div className={styles.box} data-tier={tier}>
                              <div className={styles.boxBody}>
                                <div className={styles.boxTag}>{tier}등</div>
                              </div>
                              <div className={styles.boxLid}>
                                <div className={styles.bow}>
                                  <i />
                                  <i />
                                  <b />
                                </div>
                              </div>
                            </div>
                          </div>
                          <div
                            className={styles.finList}
                            data-many={names.length > FINALE_MANY ? "1" : "0"}
                            data-cols={portrait ? cols : undefined}
                          >
                            {names.map((person, i) => (
                              <div
                                key={i}
                                className={styles.finName}
                                style={
                                  person
                                    ? {
                                        fontSize: `${labelFontSize(person, ...finaleFit(orientation, tier, names.length))}cqw`,
                                      }
                                    : undefined
                                }
                              >
                                {person?.name}
                                {person?.note && (
                                  <span className={styles.slotNote}>
                                    {" "}
                                    {person.note}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  );
                },
              )}
            </div>
          </div>
        )}
      </div>

      <div className={styles.bar}>
        <button
          type="button"
          className={styles.primary}
          onClick={advance}
          disabled={
            !snapshot || busy || phase === "finale" || phase === "error"
          }
        >
          {snapshot
            ? nextActionLabel(
                snapshot.phase,
                plan,
                snapshot.winners.length,
                snapshot.revealed,
              )
            : "불러오는 중…"}
        </button>
        <button
          type="button"
          onClick={restart}
          disabled={busy || !snapshot || snapshot.winners.length === 0}
        >
          <RotateCcw size={14} />
          처음부터
        </button>
        <button
          type="button"
          onClick={copyResults}
          disabled={shownWinners.length === 0}
        >
          <ClipboardCopy size={14} />
          결과 복사
        </button>
        <span className={styles.spacer} />
        <button
          type="button"
          onClick={() =>
            onOrientationChange(portrait ? "landscape" : "portrait")
          }
          disabled={busy}
          aria-pressed={portrait}
        >
          {portrait ? (
            <RectangleHorizontal size={14} />
          ) : (
            <RectangleVertical size={14} />
          )}
          {portrait ? "가로 모드" : "세로 모드"}
        </button>
        <button
          type="button"
          onClick={toggleSound}
          disabled={snapshot ? !snapshot.soundAvailable : false}
          aria-pressed={soundOn}
        >
          {soundOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
          {snapshot && !snapshot.soundAvailable
            ? "소리 지원 안 됨"
            : soundOn
              ? "소리 켜짐"
              : "소리 꺼짐"}
        </button>
        <button type="button" onClick={toggleAmbient} aria-pressed={ambientOn}>
          <Snowflake size={14} />
          {ambientOn ? "눈·회전 멈춤" : "눈·회전 재생"}
        </button>
        <button type="button" onClick={toggleFullscreen}>
          {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          {fullscreen ? "전체 화면 끝내기" : "전체 화면"}
        </button>
        <button type="button" onClick={onEditRoster} disabled={busy}>
          <ListChecks size={14} />
          명단 화면
        </button>
      </div>
      {failure && (
        <p className={styles.notice} role="alert">
          문제가 생겨 추첨을 멈췄어요: {failure} 새로고침하면 저장된 당첨
          기록에서 이어서 진행할 수 있어요.
        </p>
      )}
      {notice && (
        <p
          className={styles.notice}
          data-kind={notice.kind}
          role={notice.kind === "error" ? "alert" : "status"}
        >
          {notice.text}
        </p>
      )}
    </div>
  );
}
