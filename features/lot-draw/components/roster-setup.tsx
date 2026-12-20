"use client";

import { useId, useMemo } from "react";
import {
  AlertTriangle,
  Gift,
  LockKeyhole,
  Maximize2,
  Monitor,
  Pause,
  Play,
  RectangleHorizontal,
  RectangleVertical,
  Snowflake,
  Sparkles,
  Trash2,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PRIZE_LIMITS, checkDrawSetup } from "../lib/draw";
import { ROSTER_EXAMPLE, displayName, parseRoster } from "../lib/roster";
import type { SavedSession } from "../lib/storage";
import type {
  DrawSettings,
  Participant,
  PrizeTier,
  StageOrientation,
} from "../types";

const SAMPLE_ROSTER = [
  "이름\t티켓수\t구분",
  ...[
    ["김하늘", 3],
    ["이서준", 2],
    ["박지우", 3],
    ["최예린", 1],
    ["정민재", 2],
    ["강수아", 3],
    ["조은호", 1],
    ["윤채원", 2],
    ["장도현", 3],
    ["임소율", 1],
    ["한지호", 2],
    ["오유나", 3],
    ["서태윤", 1],
    ["신가은", 2],
    ["권시우", 2],
    ["황다인", 1],
    ["안준서", 3],
    ["송하린", 2],
    ["전우진", 1],
    ["홍서아", 2],
    ["유건우", 1],
    ["문지안", 3],
    ["양서윤", 2],
    ["배현우", 1],
  ].map(([name, tickets]) => `${name}\t${tickets}`),
].join("\n");

const MAX_TICKETS_LIMIT = 99;

type Props = {
  rosterText: string;
  onRosterTextChange(text: string): void;
  settings: DrawSettings;
  onSettingsChange(settings: DrawSettings): void;
  saved: SavedSession | null;
  /** 저장된 값이 깨져 읽지 못했을 때도 지울 수 있어야 한다. */
  canClearSaved: boolean;
  problem: string | null;
  onStart(participants: Participant[]): void;
  onResume(): void;
  onClearSaved(): void;
};

function clampInt(raw: string, min: number, max: number): number {
  const value = Number.parseInt(raw, 10);
  return Number.isNaN(value) ? min : Math.min(max, Math.max(min, value));
}

export function RosterSetup({
  rosterText,
  onRosterTextChange,
  settings,
  onSettingsChange,
  saved,
  canClearSaved,
  problem,
  onStart,
  onResume,
  onClearSaved,
}: Props) {
  const ids = {
    roster: useId(),
    title: useId(),
    brand: useId(),
    second: useId(),
    third: useId(),
    max: useId(),
  };
  const roster = useMemo(
    () =>
      parseRoster(rosterText, {
        maxTicketsPerPerson: settings.maxTicketsPerPerson,
      }),
    [rosterText, settings.maxTicketsPerPerson],
  );
  const hasRoster = rosterText.trim() !== "";
  const setupProblems = useMemo(
    () =>
      roster.issues.length > 0
        ? []
        : checkDrawSetup(roster.participants, settings.counts),
    [roster, settings.counts],
  );
  const canStart =
    hasRoster &&
    roster.issues.length === 0 &&
    setupProblems.length === 0 &&
    settings.eventTitle.trim() !== "";
  const savedWinners = saved?.winners.length ?? 0;

  const setCount = (tier: PrizeTier, raw: string) =>
    onSettingsChange({
      ...settings,
      counts: {
        ...settings.counts,
        [tier]: clampInt(raw, PRIZE_LIMITS[tier].min, PRIZE_LIMITS[tier].max),
      },
    });

  const start = () => {
    if (!canStart) return;
    if (
      savedWinners > 0 &&
      !window.confirm(
        `저장된 당첨 기록 ${savedWinners}명을 지우고 새로 추첨할까요?`,
      )
    )
      return;
    onStart(roster.participants);
  };

  return (
    <div className="flex flex-col gap-5">
      {savedWinners > 0 && saved && (
        <section className="lot-draw-panel border-primary/30 p-5 sm:p-6">
          <p className="text-base font-bold">진행하던 추첨이 있어요</p>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            당첨자 {savedWinners}명까지 뽑은 기록이 이 브라우저에 남아 있어요.
            그때의 명단과 설정 그대로 이어서 진행해요.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" onClick={onResume}>
              <Play className="size-4" />
              이어서 하기
            </Button>
            <Button type="button" variant="outline" onClick={onClearSaved}>
              <Trash2 className="size-4" />
              기록 지우기
            </Button>
          </div>
        </section>
      )}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <section className="lot-draw-panel p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label htmlFor={ids.roster} className="text-base">
              <Users className="size-4 text-primary" />
              참가자 명단
            </Label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onRosterTextChange(SAMPLE_ROSTER)}
            >
              <Sparkles className="size-3.5" />
              연습용 예시 넣기
            </Button>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            한 줄에 한 명씩{" "}
            <strong className="text-foreground">이름, 티켓수, 구분</strong>{" "}
            순서로 적어요. 엑셀에서 세 칸을 그대로 복사해 붙여 넣어도 돼요.
            티켓수를 비우면 1장이고, 구분은 동명이인이 있을 때만 적으면 돼요(예:
            전화번호 뒷자리).
          </p>
          <textarea
            id={ids.roster}
            value={rosterText}
            onChange={(event) => onRosterTextChange(event.target.value)}
            placeholder={ROSTER_EXAMPLE}
            spellCheck={false}
            className="mt-3 h-80 w-full resize-y rounded-xl border border-input bg-background p-3 font-mono text-sm leading-relaxed shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
          />

          {roster.issues.length > 0 && (
            <div
              role="alert"
              className="mt-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm"
            >
              <p className="flex items-center gap-1.5 font-semibold text-destructive">
                <AlertTriangle className="size-4" />
                고쳐야 할 줄이 {roster.issues.length}개 있어요
              </p>
              <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-foreground/80">
                {roster.issues.map((issue, i) => (
                  <li key={i}>
                    <span className="font-semibold">{issue.line}번째 줄</span> ·{" "}
                    {issue.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {roster.merged.length > 0 && (
            <div className="mt-3 rounded-xl border border-[#e9c46a]/60 bg-[#fff8e1] p-3 text-sm text-[#6b5312]">
              <p className="font-semibold">
                같은 이름이 여러 줄에 있어 한 사람으로 합쳤어요
              </p>
              <p className="mt-1 leading-relaxed">
                {roster.merged
                  .map((entry) => `${displayName(entry)} ${entry.tickets}장`)
                  .join(", ")}
              </p>
              <p className="mt-1 leading-relaxed">
                서로 다른 사람이라면 셋째 칸(구분)에 다른 값을 적어 주세요.
              </p>
            </div>
          )}
        </section>

        <div className="flex flex-col gap-5">
          <section className="lot-draw-panel p-5 sm:p-6">
            <p className="flex items-center gap-2 text-base font-bold">
              <Gift className="size-4 text-primary" />
              추첨 설정
            </p>
            <div className="mt-4 grid gap-4">
              <div className="grid gap-1.5">
                <Label htmlFor={ids.title}>행사 이름</Label>
                <Input
                  id={ids.title}
                  value={settings.eventTitle}
                  maxLength={12}
                  onChange={(event) =>
                    onSettingsChange({
                      ...settings,
                      eventTitle: event.target.value,
                    })
                  }
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor={ids.brand}>주최 표시</Label>
                <Input
                  id={ids.brand}
                  value={settings.brandLine}
                  maxLength={40}
                  onChange={(event) =>
                    onSettingsChange({
                      ...settings,
                      brandLine: event.target.value,
                    })
                  }
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="grid gap-1.5">
                  <Label>1등</Label>
                  <p className="flex h-9 items-center rounded-md border border-input bg-secondary px-3 text-sm">
                    1명
                  </p>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={ids.second}>2등 (명)</Label>
                  <Input
                    id={ids.second}
                    type="number"
                    min={PRIZE_LIMITS[2].min}
                    max={PRIZE_LIMITS[2].max}
                    value={settings.counts[2]}
                    onChange={(event) => setCount(2, event.target.value)}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={ids.third}>3등 (명)</Label>
                  <Input
                    id={ids.third}
                    type="number"
                    min={PRIZE_LIMITS[3].min}
                    max={PRIZE_LIMITS[3].max}
                    value={settings.counts[3]}
                    onChange={(event) => setCount(3, event.target.value)}
                  />
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor={ids.max}>
                  한 사람이 가질 수 있는 티켓 (장)
                </Label>
                <Input
                  id={ids.max}
                  type="number"
                  min={1}
                  max={MAX_TICKETS_LIMIT}
                  value={settings.maxTicketsPerPerson}
                  onChange={(event) =>
                    onSettingsChange({
                      ...settings,
                      maxTicketsPerPerson: clampInt(
                        event.target.value,
                        1,
                        MAX_TICKETS_LIMIT,
                      ),
                    })
                  }
                />
                <p className="text-xs text-muted-foreground">
                  이보다 많이 적힌 줄은 오타로 보고 알려 드려요.
                </p>
              </div>
              <div className="grid gap-1.5">
                <Label>무대 방향</Label>
                <div
                  className="grid grid-cols-2 gap-2"
                  role="group"
                  aria-label="무대 방향"
                >
                  {(
                    [
                      {
                        value: "landscape",
                        label: "가로 (16:9)",
                        Icon: RectangleHorizontal,
                      },
                      {
                        value: "portrait",
                        label: "세로 (9:16)",
                        Icon: RectangleVertical,
                      },
                    ] as const satisfies readonly {
                      value: StageOrientation;
                      label: string;
                      Icon: typeof RectangleHorizontal;
                    }[]
                  ).map(({ value, label, Icon }) => {
                    const active = settings.orientation === value;
                    return (
                      <Button
                        key={value}
                        type="button"
                        variant={active ? "default" : "outline"}
                        size="sm"
                        aria-pressed={active}
                        onClick={() =>
                          onSettingsChange({ ...settings, orientation: value })
                        }
                      >
                        <Icon className="size-4" />
                        {label}
                      </Button>
                    );
                  })}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label>효과음</Label>
                  <div
                    className="grid grid-cols-2 gap-2"
                    role="group"
                    aria-label="효과음"
                  >
                    {(
                      [
                        { value: true, label: "켜짐", Icon: Volume2 },
                        { value: false, label: "꺼짐", Icon: VolumeX },
                      ] as const
                    ).map(({ value, label, Icon }) => {
                      const active = settings.soundEnabled === value;
                      return (
                        <Button
                          key={label}
                          type="button"
                          variant={active ? "default" : "outline"}
                          size="sm"
                          aria-pressed={active}
                          onClick={() =>
                            onSettingsChange({
                              ...settings,
                              soundEnabled: value,
                            })
                          }
                        >
                          <Icon className="size-4" />
                          {label}
                        </Button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid gap-1.5">
                  <Label>눈·회전 연출</Label>
                  <div
                    className="grid grid-cols-2 gap-2"
                    role="group"
                    aria-label="눈·회전 연출"
                  >
                    {(
                      [
                        { value: true, label: "켜짐", Icon: Snowflake },
                        { value: false, label: "멈춤", Icon: Pause },
                      ] as const
                    ).map(({ value, label, Icon }) => {
                      const active = settings.ambientMotion === value;
                      return (
                        <Button
                          key={label}
                          type="button"
                          variant={active ? "default" : "outline"}
                          size="sm"
                          aria-pressed={active}
                          onClick={() =>
                            onSettingsChange({
                              ...settings,
                              ambientMotion: value,
                            })
                          }
                        >
                          <Icon className="size-4" />
                          {label}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label>시작 화면</Label>
                <div
                  className="grid grid-cols-2 gap-2"
                  role="group"
                  aria-label="시작 화면"
                >
                  {(
                    [
                      { value: false, label: "창 모드", Icon: Monitor },
                      { value: true, label: "전체 화면", Icon: Maximize2 },
                    ] as const
                  ).map(({ value, label, Icon }) => {
                    const active = settings.startFullscreen === value;
                    return (
                      <Button
                        key={label}
                        type="button"
                        variant={active ? "default" : "outline"}
                        size="sm"
                        aria-pressed={active}
                        onClick={() =>
                          onSettingsChange({
                            ...settings,
                            startFullscreen: value,
                          })
                        }
                      >
                        <Icon className="size-4" />
                        {label}
                      </Button>
                    );
                  })}
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  추첨 화면에서는 영상 녹화에 거슬리지 않도록 설정 버튼이 숨겨져요.
                  스페이스바·엔터로 진행하고, Esc나 새로고침으로 설정 화면으로
                  돌아올 수 있어요.
                </p>
              </div>
            </div>

            <div className="mt-5 rounded-xl bg-secondary/70 p-4 text-sm">
              <p>
                참가자{" "}
                <strong className="text-base text-foreground">
                  {roster.participants.length}
                </strong>
                명 · 티켓{" "}
                <strong className="text-base text-foreground">
                  {roster.totalTickets}
                </strong>
                장
              </p>
              <p className="mt-1 text-muted-foreground">
                3등 {settings.counts[3]}명 → 2등 {settings.counts[2]}명 → 1등
                1명 순서로 한 명씩 뽑아요. 경품은 1인 1개라서 당첨된 사람의 남은
                티켓은 트리에서 내려와요.
              </p>
            </div>

            {setupProblems.length > 0 && hasRoster && (
              <ul
                role="alert"
                className="mt-3 space-y-1 text-sm font-semibold text-destructive"
              >
                {setupProblems.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            )}
            {problem && (
              <p
                role="alert"
                className="mt-3 text-sm font-semibold text-destructive"
              >
                {problem}
              </p>
            )}

            <Button
              type="button"
              size="lg"
              className="mt-5 w-full"
              disabled={!canStart}
              onClick={start}
            >
              <Play className="size-4" />
              트리에 걸고 추첨 시작
            </Button>
            <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
              <LockKeyhole className="mt-0.5 size-3.5 shrink-0" />
              명단과 당첨 기록은 서버로 보내지 않고 이 브라우저에만 저장해요.
              새로고침해도 이어서 할 수 있게 하려는 것이라, 여럿이 쓰는
              컴퓨터라면 끝난 뒤 기록을 지워 주세요.
            </p>
            {canClearSaved && savedWinners === 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="mt-1 -ml-2"
                onClick={onClearSaved}
              >
                <Trash2 className="size-3.5" />
                저장된 명단 지우기
              </Button>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
