"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { assertWinnersMatch, buildPlan, checkDrawSetup } from "../lib/draw";
import { parseRoster } from "../lib/roster";
import {
  clearSession,
  loadSession,
  saveSession,
  type SavedSession,
} from "../lib/storage";
import type {
  DrawSettings,
  Participant,
  StageOrientation,
  Winner,
} from "../types";
import { DrawStage } from "./draw-stage";
import { RosterSetup } from "./roster-setup";

const DEFAULT_SETTINGS: DrawSettings = {
  eventTitle: "미스터리 박스",
  brandLine: "LightLink · 온타임 · LFC",
  counts: { 1: 1, 2: 3, 3: 5 },
  maxTicketsPerPerson: 3,
  orientation: "landscape",
};

type ActiveSession = {
  /** 무대를 통째로 다시 만들 때 바꾸는 값 */
  runId: number;
  rosterText: string;
  settings: DrawSettings;
  participants: Participant[];
  winners: Winner[];
  revealed: number;
};

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export function LotDraw() {
  const [rosterText, setRosterText] = useState("");
  const [settings, setSettings] = useState<DrawSettings>(DEFAULT_SETTINGS);
  const [saved, setSaved] = useState<SavedSession | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [session, setSession] = useState<ActiveSession | null>(null);

  useEffect(() => {
    try {
      const loaded = loadSession(window.localStorage);
      if (!loaded) {
        if (window.matchMedia("(orientation: portrait)").matches) {
          setSettings((current) => ({ ...current, orientation: "portrait" }));
        }
        return;
      }
      setSaved(loaded);
      setRosterText(loaded.rosterText);
      setSettings(loaded.settings);
    } catch (error) {
      console.error(error);
      setLoadFailed(true);
      setProblem(
        `${errorText(error)} 아래 '저장된 명단 지우기'로 지우고 새로 시작할 수 있어요.`,
      );
    }
  }, []);

  /** @throws 브라우저가 저장을 막았을 때. 호출한 쪽이 사용자에게 알려야 한다. */
  const persist = (next: SavedSession) => {
    saveSession(window.localStorage, next);
    setSaved(next);
  };

  const start = (participants: Participant[]) => {
    try {
      persist({ rosterText, settings, winners: [], revealed: 0 });
      setProblem(null);
    } catch (error) {
      console.error(error);
      setProblem(
        `명단을 브라우저에 저장하지 못했어요. 추첨은 할 수 있지만 새로고침하면 결과가 사라져요. (${errorText(error)})`,
      );
    }
    setSession({
      runId: Date.now(),
      rosterText,
      settings,
      participants,
      winners: [],
      revealed: 0,
    });
  };

  const resume = () => {
    if (!saved) return;
    try {
      const roster = parseRoster(saved.rosterText, {
        maxTicketsPerPerson: saved.settings.maxTicketsPerPerson,
      });
      const blockers = [
        ...roster.issues.map((issue) => issue.message),
        ...checkDrawSetup(roster.participants, saved.settings.counts),
      ];
      if (blockers.length > 0)
        throw new Error(`저장된 명단을 그대로 쓸 수 없어요: ${blockers[0]}`);
      assertWinnersMatch(
        roster.participants,
        buildPlan(saved.settings.counts),
        saved.winners,
      );
      setProblem(null);
      setSession({
        runId: Date.now(),
        rosterText: saved.rosterText,
        settings: saved.settings,
        participants: roster.participants,
        winners: saved.winners,
        revealed: saved.revealed,
      });
    } catch (error) {
      console.error(error);
      setProblem(errorText(error));
    }
  };

  const clearSaved = () => {
    if (
      saved &&
      saved.winners.length > 0 &&
      !window.confirm(
        `당첨 기록 ${saved.winners.length}명을 지울까요? 되돌릴 수 없어요.`,
      )
    ) {
      return;
    }
    try {
      clearSession(window.localStorage);
      setSaved(null);
      setLoadFailed(false);
      setProblem(null);
    } catch (error) {
      console.error(error);
      setProblem(`저장된 기록을 지우지 못했어요. (${errorText(error)})`);
    }
  };

  const recordProgress = (winners: Winner[], revealed: number) => {
    if (!session) return;
    setSession((current) =>
      current ? { ...current, winners, revealed } : null,
    );
    persist({
      rosterText: session.rosterText,
      settings: session.settings,
      winners,
      revealed,
    });
  };

  const changeOrientation = (orientation: StageOrientation) => {
    setSettings((current) => ({ ...current, orientation }));
    if (!session) return;
    const nextSettings = { ...session.settings, orientation };
    setSession((current) =>
      current ? { ...current, settings: nextSettings } : null,
    );
    try {
      persist({
        rosterText: session.rosterText,
        settings: nextSettings,
        winners: session.winners,
        revealed: session.revealed,
      });
    } catch (error) {
      console.error(error);
    }
  };

  const restart = () => {
    if (!session) return;
    try {
      persist({
        rosterText: session.rosterText,
        settings: session.settings,
        winners: [],
        revealed: 0,
      });
    } catch (error) {
      console.error(error);
      setProblem(`기록을 지우지 못했어요. (${errorText(error)})`);
    }
    setSession({ ...session, runId: Date.now(), winners: [], revealed: 0 });
  };

  return (
    <main className="lot-draw-page min-h-screen">
      <div
        className={
          session
            ? "mx-auto w-full px-3 py-4 sm:px-5"
            : "mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12"
        }
      >
        <div className={session ? "mb-3 flex items-center gap-3" : "mb-8"}>
          <Button asChild variant="ghost" size="sm" className="-ml-3">
            <Link href="/">
              <ArrowLeft className="size-4" />
              도구 모음
            </Link>
          </Button>
          {session ? (
            <p className="text-sm font-semibold text-muted-foreground">
              제비뽑기 · {session.settings.eventTitle}
            </p>
          ) : (
            <div className="mt-7">
              <p className="mb-2 font-[family-name:var(--font-dm-sans)] text-xs font-bold tracking-[0.14em] text-primary">
                LIGHTLINK TOOLS
              </p>
              <h1 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">
                제비뽑기
              </h1>
              <p className="mt-3 text-sm text-muted-foreground sm:text-base">
                티켓을 오너먼트로 트리에 걸고, 선물 상자를 열어 당첨자를 한 명씩
                뽑아요. 티켓이 많을수록 뽑힐 확률이 높아요.
              </p>
            </div>
          )}
        </div>

        {session ? (
          <>
            <DrawStage
              key={session.runId}
              participants={session.participants}
              settings={session.settings}
              initialWinners={session.winners}
              initialRevealed={session.revealed}
              onProgress={recordProgress}
              onOrientationChange={changeOrientation}
              onRestart={restart}
              onEditRoster={() => setSession(null)}
            />
            {problem && (
              <p
                role="alert"
                className="mx-auto mt-3 max-w-3xl text-center text-sm font-semibold text-destructive"
              >
                {problem}
              </p>
            )}
            <p className="mx-auto mt-3 max-w-3xl text-center text-xs leading-relaxed text-muted-foreground">
              스페이스바나 엔터로도 진행할 수 있어요. 트리를 좌우로 끌면 돌려 볼
              수 있고, 오너먼트에 마우스를 올리면 누구 티켓인지 보여요.
            </p>
          </>
        ) : (
          <RosterSetup
            rosterText={rosterText}
            onRosterTextChange={setRosterText}
            settings={settings}
            onSettingsChange={setSettings}
            saved={saved}
            canClearSaved={saved !== null || loadFailed}
            problem={problem}
            onStart={start}
            onResume={resume}
            onClearSaved={clearSaved}
          />
        )}
      </div>
    </main>
  );
}
