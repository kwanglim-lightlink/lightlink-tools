"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
import type { DrawSettings, Participant, Winner } from "../types";
import { DrawStage } from "./draw-stage";
import { RosterSetup } from "./roster-setup";

const DEFAULT_SETTINGS: DrawSettings = {
  eventTitle: "미스터리 박스",
  brandLine: "LightLink · 온타임 · LFC",
  counts: { 1: 1, 2: 3, 3: 5 },
  maxTicketsPerPerson: 3,
  orientation: "landscape",
  soundEnabled: true,
  ambientMotion: true,
  startFullscreen: false,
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
  const mainRef = useRef<HTMLElement>(null);
  const [rosterText, setRosterText] = useState("");
  const [settings, setSettings] = useState<DrawSettings>(DEFAULT_SETTINGS);
  const [saved, setSaved] = useState<SavedSession | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    try {
      const loaded = loadSession(window.localStorage);
      if (!loaded) {
        const portrait = window.matchMedia("(orientation: portrait)").matches;
        const reduced = window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches;
        if (portrait || reduced) {
          setSettings((current) => ({
            ...current,
            orientation: portrait ? "portrait" : current.orientation,
            ambientMotion: reduced ? false : current.ambientMotion,
          }));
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

  useEffect(() => {
    const onFullscreen = () =>
      setFullscreen(document.fullscreenElement === mainRef.current);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => document.removeEventListener("fullscreenchange", onFullscreen);
  }, []);

  const enterFullscreen = useCallback(() => {
    const host = mainRef.current;
    if (!host || !host.requestFullscreen || document.fullscreenElement) return;
    host.requestFullscreen().catch((error: unknown) => {
      console.warn("전체 화면으로 전환하지 못해 창 모드로 시작해요.", error);
    });
  }, []);

  const exitFullscreen = useCallback(() => {
    if (!document.fullscreenElement) return;
    document.exitFullscreen().catch((error: unknown) => {
      console.warn("전체 화면을 종료하지 못했어요.", error);
    });
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      exitFullscreen();
    } else {
      enterFullscreen();
    }
  }, [enterFullscreen, exitFullscreen]);

  /** @throws 브라우저가 저장을 막았을 때. 호출한 쪽이 사용자에게 알려야 한다. */
  const persist = (next: SavedSession) => {
    saveSession(window.localStorage, next);
    setSaved(next);
  };

  const start = (participants: Participant[]) => {
    if (settings.startFullscreen) enterFullscreen();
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
      const resumedSettings: DrawSettings = {
        ...saved.settings,
        orientation: settings.orientation,
        soundEnabled: settings.soundEnabled,
        ambientMotion: settings.ambientMotion,
        startFullscreen: settings.startFullscreen,
      };
      if (resumedSettings.startFullscreen) enterFullscreen();
      try {
        persist({
          rosterText: saved.rosterText,
          settings: resumedSettings,
          winners: saved.winners,
          revealed: saved.revealed,
        });
      } catch (error) {
        console.error(error);
      }
      setProblem(null);
      setSession({
        runId: Date.now(),
        rosterText: saved.rosterText,
        settings: resumedSettings,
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

  const exitStage = useCallback(() => {
    exitFullscreen();
    setSession(null);
  }, [exitFullscreen]);

  return (
    <main
      ref={mainRef}
      className={
        session
          ? fullscreen
            ? "flex min-h-dvh w-full flex-col items-center justify-center bg-[#03120c] p-0"
            : "flex min-h-dvh w-full flex-col items-center justify-center bg-[#03120c] px-3 py-3 sm:px-5 sm:py-4"
          : "lot-draw-page min-h-screen"
      }
    >
      {session ? (
        <div className="w-full">
          <DrawStage
            key={session.runId}
            participants={session.participants}
            settings={session.settings}
            initialWinners={session.winners}
            initialRevealed={session.revealed}
            fullscreen={fullscreen}
            onToggleFullscreen={toggleFullscreen}
            onProgress={recordProgress}
            onRestart={restart}
            onEditRoster={exitStage}
          />
          {problem && (
            <p
              role="alert"
              className="mx-auto mt-3 max-w-3xl text-center text-sm font-semibold text-[#ffb4a8]"
            >
              {problem}
            </p>
          )}
        </div>
      ) : (
        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
          <div className="mb-8">
            <Button asChild variant="ghost" size="sm" className="-ml-3">
              <Link href="/">
                <ArrowLeft className="size-4" />
                도구 모음
              </Link>
            </Button>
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
          </div>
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
        </div>
      )}
    </main>
  );
}
