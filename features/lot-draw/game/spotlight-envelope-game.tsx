"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  Dices,
  Eye,
  Mail,
  RotateCcw,
  Sparkles,
  Ticket,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  playDrumrollSound,
  playFanfareSound,
  playMissSound,
  playNeutralRevealSound,
  playShuffleSound,
  playWinSound,
} from "../lib/sound";
import { ConfettiCanvas } from "./confetti-canvas";
import type {
  DramaSpeed,
  DrawGameController,
  RevealOutcome,
} from "./types";

const SUSPENSE_DURATION_MS: Record<DramaSpeed, number> = {
  fast: 340,
  normal: 1100,
  dramatic: 1950,
};

const SPEED_OPTIONS: { id: DramaSpeed; label: string }[] = [
  { id: "fast", label: "빠르게" },
  { id: "normal", label: "두근두근" },
  { id: "dramatic", label: "극적하게" },
];

type SpotlightState = {
  outcome: RevealOutcome;
  phase: "suspense" | "revealed";
};

/**
 * Pure dramatic Spotlight 3D Envelope Reveal Game.
 *
 * Architectural invariant: This component has ZERO knowledge of participant
 * names, duplicate entries, weights, probabilities, or exclusion policies.
 * It delegates every outcome decision to the injected `controller`.
 */
export function SpotlightEnvelopeGame({
  controller,
  soundEnabled,
  dramaSpeed,
  onDramaSpeedChange,
  emptyTitle = "준비된 제비가 없어요",
  emptyDescription = "먼저 위에서 항목이나 명단을 입력해 주세요.",
  extraBadges,
  extraActions,
  presentationMode = false,
}: {
  controller: DrawGameController;
  soundEnabled: boolean;
  dramaSpeed: DramaSpeed;
  onDramaSpeedChange: (speed: DramaSpeed) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  extraBadges?: ReactNode;
  extraActions?: ReactNode;
  presentationMode?: boolean;
}) {
  const [spotlight, setSpotlight] = useState<SpotlightState | null>(null);
  const [confettiKey, setConfettiKey] = useState<string | null>(null);
  const [confettiIntensity, setConfettiIntensity] = useState<"high" | "light">(
    "high",
  );
  const [isShuffling, setIsShuffling] = useState(false);
  const [lastRevealedSlotId, setLastRevealedSlotId] = useState<string | null>(
    null,
  );

  const controllerRef = useRef(controller);
  controllerRef.current = controller;

  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const spotlightTimerRef = useRef<number | null>(null);
  const shuffleTimerRef = useRef<number | null>(null);
  const stopDrumrollRef = useRef<(() => void) | null>(null);

  const stopSuspenseTimers = useCallback(() => {
    if (spotlightTimerRef.current !== null) {
      window.clearTimeout(spotlightTimerRef.current);
      spotlightTimerRef.current = null;
    }
    if (stopDrumrollRef.current) {
      stopDrumrollRef.current();
      stopDrumrollRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopSuspenseTimers();
      if (shuffleTimerRef.current !== null) {
        window.clearTimeout(shuffleTimerRef.current);
      }
    };
  }, [stopSuspenseTimers]);

  const finishReveal = useCallback(
    (outcome: RevealOutcome) => {
      stopSuspenseTimers();
      controllerRef.current.commitDraw(outcome);
      setLastRevealedSlotId(outcome.slotId);
      setSpotlight({ outcome, phase: "revealed" });

      if (outcome.tone === "winner") {
        setConfettiIntensity("high");
        setConfettiKey(outcome.id);
        if (soundEnabledRef.current) {
          playFanfareSound();
        }
      } else if (outcome.tone === "neutral") {
        setConfettiIntensity("light");
        setConfettiKey(outcome.id);
        if (soundEnabledRef.current) {
          playNeutralRevealSound();
        }
      } else if (soundEnabledRef.current) {
        playMissSound();
      }
    },
    [stopSuspenseTimers],
  );

  const startDraw = useCallback(
    (slotId?: string) => {
      const outcome = controllerRef.current.prepareDraw(slotId);
      if (!outcome) return;

      stopSuspenseTimers();
      setConfettiKey(null);

      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      const delayMs = prefersReducedMotion ? 0 : SUSPENSE_DURATION_MS[dramaSpeed];

      if (delayMs === 0) {
        finishReveal(outcome);
        return;
      }

      setSpotlight({ outcome, phase: "suspense" });

      if (soundEnabledRef.current) {
        stopDrumrollRef.current = playDrumrollSound(delayMs);
      }

      spotlightTimerRef.current = window.setTimeout(() => {
        finishReveal(outcome);
      }, delayMs);
    },
    [dramaSpeed, finishReveal, stopSuspenseTimers],
  );

  const closeSpotlight = useCallback(() => {
    stopSuspenseTimers();
    setSpotlight((prev) => {
      if (prev && prev.phase === "suspense") {
        controllerRef.current.cancelDraw?.(prev.outcome);
      }
      return null;
    });
  }, [stopSuspenseTimers]);

  const handleReset = useCallback(() => {
    stopSuspenseTimers();
    setSpotlight(null);
    setConfettiKey(null);
    setLastRevealedSlotId(null);
    controllerRef.current.reset();

    setIsShuffling(true);
    if (shuffleTimerRef.current !== null) {
      window.clearTimeout(shuffleTimerRef.current);
    }
    shuffleTimerRef.current = window.setTimeout(() => {
      setIsShuffling(false);
    }, 280);

    if (soundEnabledRef.current) {
      playShuffleSound();
    }
  }, [stopSuspenseTimers]);

  const handleRevealAll = useCallback(() => {
    if (!controllerRef.current.revealAll) return;
    stopSuspenseTimers();
    setSpotlight(null);
    controllerRef.current.revealAll();
    if (soundEnabledRef.current) {
      playWinSound();
    }
  }, [stopSuspenseTimers]);

  useEffect(() => {
    if (!spotlight) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeSpotlight();
      } else if (
        (event.key === " " || event.key === "Enter") &&
        spotlight.phase === "suspense"
      ) {
        event.preventDefault();
        finishReveal(spotlight.outcome);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeSpotlight, finishReveal, spotlight]);

  const gridClassName = useMemo(() => {
    const count = controller.slots.length;
    if (presentationMode) {
      if (count <= 4) return "grid-cols-2 sm:grid-cols-4";
      if (count <= 6) return "grid-cols-2 sm:grid-cols-3";
      if (count <= 12) return "grid-cols-2 sm:grid-cols-3 md:grid-cols-4";
      return "grid-cols-3 sm:grid-cols-4 md:grid-cols-5";
    }
    if (count <= 4) return "grid-cols-2 sm:grid-cols-4";
    if (count <= 6) return "grid-cols-2 sm:grid-cols-3";
    if (count <= 12) return "grid-cols-2 sm:grid-cols-3 md:grid-cols-4";
    return "grid-cols-2 sm:grid-cols-4 md:grid-cols-5";
  }, [controller.slots.length, presentationMode]);

  const isSpotlightRevealed = spotlight?.phase === "revealed";

  return (
    <>
      <ConfettiCanvas burstKey={confettiKey} intensity={confettiIntensity} />

      <div
        className={cn(
          "lot-draw-panel p-5 sm:p-6",
          presentationMode && "p-6 sm:p-8",
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f4f2ed] px-3 py-1 text-xs font-semibold text-foreground">
              <Ticket className="size-3.5 text-[#a66f15]" />
              {controller.poolUnitLabel ?? "남은 제비"}{" "}
              <strong className="text-primary">
                {controller.remainingCount}
              </strong>
              {controller.totalPoolCount > 0 && (
                <span> / {controller.totalPoolCount}</span>
              )}
            </span>
            {extraBadges}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="연출 속도"
              className="inline-flex rounded-lg bg-[#f3f1eb] p-0.5"
            >
              {SPEED_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onDramaSpeedChange(option.id)}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all",
                    dramaSpeed === option.id
                      ? "bg-white text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {extraActions}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size={presentationMode ? "lg" : "default"}
            className="rounded-xl px-5"
            onClick={() => startDraw()}
            disabled={!controller.canDraw || spotlight !== null}
          >
            <Dices className="size-4" />
            {controller.primaryActionLabel ?? "랜덤 제비 뽑기"}
          </Button>

          {controller.revealAll && (
            <Button
              type="button"
              variant="outline"
              size={presentationMode ? "lg" : "default"}
              className="rounded-xl bg-white"
              onClick={handleRevealAll}
              disabled={!controller.canDraw || spotlight !== null}
            >
              <Eye className="size-4" />
              모두 공개
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size={presentationMode ? "lg" : "default"}
            className="rounded-xl bg-white"
            onClick={handleReset}
            disabled={controller.totalPoolCount === 0}
          >
            <RotateCcw className="size-4" />
            다시 섞기
          </Button>
        </div>

        {controller.slots.length === 0 ? (
          <div className="mt-5 flex min-h-[220px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#dfdace] bg-[#faf9f5] p-6 text-center">
            <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-[#fff4d4] text-[#a66f15]">
              <Mail className="size-6" />
            </span>
            <p className="text-base font-bold tracking-[-0.02em] text-foreground">
              {emptyTitle}
            </p>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-muted-foreground">
              {emptyDescription}
            </p>
          </div>
        ) : (
          <div
            className={cn(
              "mt-5 grid gap-3 transition-opacity duration-200",
              gridClassName,
              isShuffling && "opacity-60",
            )}
          >
            {controller.slots.map((slot) => {
              const outcome = slot.outcome;
              const isRevealed = outcome !== null;
              const isRecent = lastRevealedSlotId === slot.id;
              const isWinner = outcome?.tone === "winner";
              const isNeutral = outcome?.tone === "neutral";
              const isMiss = outcome?.tone === "miss";

              return (
                <button
                  key={slot.id}
                  type="button"
                  disabled={
                    isRevealed ||
                    !controller.isReady ||
                    !controller.canDraw ||
                    spotlight !== null
                  }
                  onClick={() => startDraw(slot.id)}
                  aria-label={
                    isRevealed
                      ? `${slot.sealedLabel} 공개 결과: ${outcome.title}`
                      : `${slot.sealedLabel} 열기`
                  }
                  className={cn(
                    "lot-envelope group relative flex min-h-[136px] flex-col items-center justify-between overflow-hidden rounded-2xl border p-4 text-center transition-all duration-200",
                    presentationMode && "min-h-[156px] p-5",
                    !isRevealed &&
                      "cursor-pointer border-[#e5dfd0] bg-gradient-to-b from-[#fffdf8] to-[#f8f3e4] hover:-translate-y-1.5 hover:border-[#d99b26]/65 hover:shadow-[0_16px_34px_rgba(176,120,24,0.16)] active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:translate-y-0",
                    isWinner &&
                      "border-[#e6b95c] bg-gradient-to-b from-[#fffaf0] to-[#ffefc7] shadow-[0_12px_28px_rgba(181,122,20,0.14)]",
                    isNeutral &&
                      "border-[#347ff0]/35 bg-gradient-to-b from-[#f3f8ff] to-[#e7f1ff] shadow-[0_12px_28px_rgba(52,127,240,0.12)]",
                    isMiss &&
                      "border-[#e8e5dc] bg-[#f5f4f0] text-muted-foreground",
                    isRecent && "lot-ticket--pop ring-2 ring-primary/35",
                    isShuffling && "scale-[0.97]",
                  )}
                >
                  {!isRevealed && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-11 bg-[linear-gradient(155deg,rgba(232,217,183,0.34)_48%,transparent_50%),linear-gradient(205deg,rgba(232,217,183,0.34)_48%,transparent_50%)] opacity-85"
                    />
                  )}

                  <div className="relative z-10 flex w-full items-center justify-between text-[11px] font-semibold">
                    <span
                      className={cn(
                        "font-[family-name:var(--font-dm-sans)] tracking-[0.06em]",
                        !isRevealed
                          ? "text-[#9c8c6c]"
                          : isWinner
                            ? "text-[#a66f15]"
                            : isNeutral
                              ? "text-[#2468cf]"
                              : "text-[#9c99a3]",
                      )}
                    >
                      NO.{String(slot.number).padStart(2, "0")}
                    </span>
                    {isRevealed && slot.revealedOrder !== null ? (
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-bold",
                          isWinner
                            ? "bg-[#d99116] text-white"
                            : isNeutral
                              ? "bg-[#347ff0] text-white"
                              : "bg-[#e7e4dc] text-[#7a7882]",
                        )}
                      >
                        #{slot.revealedOrder}
                      </span>
                    ) : (
                      <span className="size-2.5 rounded-full bg-[#e3c685] shadow-2xs transition-transform group-hover:scale-125 group-hover:bg-[#d99116]" />
                    )}
                  </div>

                  {!isRevealed ? (
                    <div className="relative z-10 my-2 flex flex-col items-center gap-1.5">
                      <span className="grid size-11 place-items-center rounded-full border border-[#edd9a9] bg-white/95 text-[#b57914] shadow-xs transition-all group-hover:scale-110 group-hover:border-[#d99116] group-hover:bg-[#fff7df]">
                        <Mail className="size-5" />
                      </span>
                      <span className="text-sm font-bold tracking-[-0.02em] text-foreground">
                        {slot.sealedLabel}
                      </span>
                    </div>
                  ) : (
                    <div className="relative z-10 my-2 flex flex-col items-center gap-1">
                      <span
                        className={cn(
                          "break-keep text-lg font-extrabold tracking-[-0.03em] sm:text-xl",
                          presentationMode && "text-xl sm:text-2xl",
                          isWinner
                            ? "text-[#7a4b06]"
                            : isNeutral
                              ? "text-[#1b4fa3]"
                              : "text-[#8e8b95]",
                        )}
                      >
                        {outcome.title}
                      </span>
                      {outcome.subtitle && (
                        <span className="text-[11px] font-semibold text-[#9a6a18]">
                          {outcome.subtitle}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="relative z-10 w-full border-t border-dashed border-black/10 pt-2 text-[11px] font-medium">
                    {!isRevealed ? (
                      <span className="text-[#8b8372] transition-colors group-hover:text-[#a66f15]">
                        눌러서 봉투 열기
                      </span>
                    ) : (
                      <span
                        className={cn(
                          "font-semibold",
                          isWinner
                            ? "text-[#a66f15]"
                            : isNeutral
                              ? "text-[#2468cf]"
                              : "text-[#9c99a3]",
                        )}
                      >
                        {outcome.footer ?? "공개 완료"}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {spotlight && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="제비뽑기 공개 무대"
          className="lot-spotlight-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
          onClick={(event) => {
            if (event.target === event.currentTarget && isSpotlightRevealed) {
              closeSpotlight();
            }
          }}
        >
          <div className="relative flex w-full max-w-md flex-col items-center">
            <button
              type="button"
              onClick={closeSpotlight}
              aria-label="닫기"
              className="absolute -top-12 right-0 grid size-9 place-items-center rounded-full bg-white/15 text-white/85 backdrop-blur-xs transition-colors hover:bg-white/25 hover:text-white"
            >
              <X className="size-5" />
            </button>

            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute -inset-12 rounded-full blur-3xl transition-all duration-500",
                spotlight.phase === "suspense"
                  ? "lot-spotlight-aura bg-amber-300/35"
                  : spotlight.outcome.tone === "winner"
                    ? "bg-amber-300/45 scale-110"
                    : spotlight.outcome.tone === "neutral"
                      ? "bg-blue-400/35 scale-105"
                      : "bg-slate-400/20 scale-95",
              )}
            />

            <div
              key={spotlight.outcome.id}
              className={cn(
                "lot-stage-scene lot-stage-enter relative w-full max-w-[360px]",
                spotlight.phase === "suspense" && "cursor-pointer",
              )}
              onClick={() => {
                if (spotlight.phase === "suspense") {
                  finishReveal(spotlight.outcome);
                }
              }}
            >
              <div
                className={cn(
                  "lot-stage-card relative h-[300px] w-full sm:h-[330px]",
                  spotlight.phase === "suspense" && "lot-stage-card--suspense",
                  isSpotlightRevealed && "lot-stage-card--flipped",
                )}
              >
                {/* Sealed Back Face */}
                <div className="lot-stage-face lot-stage-face--sealed flex flex-col items-center justify-between overflow-hidden rounded-[28px] border-2 border-[#ebd093] bg-gradient-to-b from-[#fffdf6] via-[#fbf4e1] to-[#f4e6c3] p-7 text-center shadow-[0_30px_90px_rgba(0,0,0,0.45)]">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-[linear-gradient(156deg,rgba(217,171,79,0.22)_49%,transparent_50%),linear-gradient(204deg,rgba(217,171,79,0.22)_49%,transparent_50%)]"
                  />

                  <span className="relative z-10 rounded-full bg-white/85 px-3.5 py-1 font-[family-name:var(--font-dm-sans)] text-xs font-bold tracking-[0.12em] text-[#9b6a14] shadow-2xs">
                    NO.{String(spotlight.outcome.slotNumber).padStart(2, "0")}
                  </span>

                  <div className="relative z-10 flex flex-col items-center gap-3">
                    <div className="grid size-20 place-items-center rounded-full border-2 border-[#e5b855] bg-gradient-to-b from-[#fff7dc] to-[#ffe6a3] text-[#a6670b] shadow-md">
                      <Sparkles className="size-9" />
                    </div>
                    <p className="text-xl font-extrabold tracking-[-0.03em] text-[#3a2a0b]">
                      두구두구…
                    </p>
                  </div>

                  <p className="relative z-10 text-xs font-semibold text-[#8a6d3b]">
                    봉투를 여는 중입니다 (눌러서 바로 보기)
                  </p>
                </div>

                {/* Revealed Front Face */}
                <div
                  className={cn(
                    "lot-stage-face lot-stage-face--revealed relative flex flex-col items-center justify-between overflow-hidden rounded-[28px] border-2 p-7 text-center shadow-[0_32px_95px_rgba(0,0,0,0.5)]",
                    spotlight.outcome.tone === "winner" &&
                      "border-[#f0c059] bg-gradient-to-b from-[#fffdf7] via-[#fff5d8] to-[#ffe8a8]",
                    spotlight.outcome.tone === "neutral" &&
                      "border-[#6ca4ff] bg-gradient-to-b from-[#ffffff] via-[#f2f7ff] to-[#dfecff]",
                    spotlight.outcome.tone === "miss" &&
                      "border-[#d9d6cd] bg-gradient-to-b from-[#ffffff] to-[#efede7]",
                  )}
                >
                  {spotlight.outcome.tone === "winner" && (
                    <span
                      aria-hidden="true"
                      className="lot-card-shimmer pointer-events-none absolute inset-0"
                    />
                  )}

                  <div className="relative z-10 flex w-full items-center justify-between">
                    <span
                      className={cn(
                        "font-[family-name:var(--font-dm-sans)] text-xs font-bold tracking-[0.1em]",
                        spotlight.outcome.tone === "winner"
                          ? "text-[#9c670d]"
                          : spotlight.outcome.tone === "neutral"
                            ? "text-[#2468cf]"
                            : "text-[#8a8790]",
                      )}
                    >
                      NO.{String(spotlight.outcome.slotNumber).padStart(2, "0")}
                    </span>

                    {spotlight.outcome.badge && (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold",
                          spotlight.outcome.tone === "winner"
                            ? "bg-[#d99116] text-white"
                            : spotlight.outcome.tone === "neutral"
                              ? "bg-[#347ff0] text-white"
                              : "bg-[#dedbd2] text-[#6d6b74]",
                        )}
                      >
                        {spotlight.outcome.tone === "winner" && (
                          <Sparkles className="size-3" />
                        )}
                        {spotlight.outcome.badge}
                      </span>
                    )}
                  </div>

                  <div className="relative z-10 my-3 flex flex-col items-center gap-2">
                    <h2
                      className={cn(
                        "break-keep text-4xl font-extrabold tracking-[-0.04em] sm:text-5xl",
                        spotlight.outcome.tone === "winner"
                          ? "text-[#633b03]"
                          : spotlight.outcome.tone === "neutral"
                            ? "text-[#164596]"
                            : "text-[#6e6c75]",
                      )}
                    >
                      {isSpotlightRevealed ? spotlight.outcome.title : ""}
                    </h2>
                    {isSpotlightRevealed && spotlight.outcome.subtitle && (
                      <p className="rounded-full bg-white/75 px-3 py-1 text-xs font-semibold text-[#8c5a0d]">
                        {spotlight.outcome.subtitle}
                      </p>
                    )}
                  </div>

                  <p
                    className={cn(
                      "relative z-10 w-full border-t border-dashed border-black/10 pt-3 text-xs font-semibold",
                      spotlight.outcome.tone === "winner"
                        ? "text-[#9c670d]"
                        : spotlight.outcome.tone === "neutral"
                          ? "text-[#2468cf]"
                          : "text-[#8e8b95]",
                    )}
                  >
                    {spotlight.outcome.footer ?? "공개 완료"}
                  </p>
                </div>
              </div>
            </div>

            {isSpotlightRevealed && (
              <div className="lot-ticket--pop relative z-10 mt-6 flex flex-wrap items-center justify-center gap-2.5">
                {controller.canDraw && (
                  <Button
                    type="button"
                    size="lg"
                    onClick={() => startDraw()}
                    className="rounded-xl bg-[#f4b942] px-6 text-[#352102] shadow-lg hover:bg-[#e5aa31]"
                  >
                    <Dices className="size-4" />
                    다음 제비 바로 뽑기
                  </Button>
                )}
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  onClick={closeSpotlight}
                  className="rounded-xl border-white/25 bg-white/12 px-6 text-white backdrop-blur-xs hover:bg-white/22 hover:text-white"
                >
                  확인
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
