"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  Dices,
  Eye,
  Minus,
  Plus,
  RotateCcw,
  Shuffle,
  Sparkles,
  Ticket,
  TriangleAlert,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  createCustomTickets,
  createPresetTickets,
  formatTicketResults,
  parseEntries,
  secureRandomInt,
} from "../lib/random";
import { playFlipSound, playShuffleSound, playWinSound } from "../lib/sound";
import type { LotTicket, TicketSourceMode } from "../types";

const QUICK_PRESETS = [
  { label: "4명 중 1명", total: 4, winners: 1 },
  { label: "6명 중 1명", total: 6, winners: 1 },
  { label: "8명 중 2명", total: 8, winners: 2 },
  { label: "10명 중 3명", total: 10, winners: 3 },
];

const CUSTOM_SAMPLE = `대표기도
찬양 인도
간식 준비
레크리에이션 진행
사진 촬영
마무리 정리`;

function createPlaceholderTickets(count: number): LotTicket[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `init-${index + 1}`,
    number: index + 1,
    label: "",
    isWinner: false,
    revealed: false,
    revealedOrder: null,
  }));
}

export function TicketDrawPanel({ soundEnabled }: { soundEnabled: boolean }) {
  const [sourceMode, setSourceMode] = useState<TicketSourceMode>("preset");
  const [totalCount, setTotalCount] = useState(6);
  const [winnerCount, setWinnerCount] = useState(1);
  const [winnerLabel, setWinnerLabel] = useState("당첨");
  const [loserLabel, setLoserLabel] = useState("꽝");
  const [customInput, setCustomInput] = useState("");
  const [activeIsCustom, setActiveIsCustom] = useState(false);

  const [tickets, setTickets] = useState<LotTicket[]>(() =>
    createPlaceholderTickets(6),
  );
  const [isReady, setIsReady] = useState(false);
  const [isShuffling, setIsShuffling] = useState(false);
  const [lastRevealedId, setLastRevealedId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const deckCounterRef = useRef(0);
  const shuffleTimerRef = useRef<number | null>(null);

  const customItems = useMemo(() => parseEntries(customInput), [customInput]);

  useEffect(() => {
    deckCounterRef.current += 1;
    setTickets(
      createPresetTickets(
        6,
        1,
        "당첨",
        "꽝",
        `deck-${deckCounterRef.current}`,
      ),
    );
    setIsReady(true);

    return () => {
      if (shuffleTimerRef.current !== null) {
        window.clearTimeout(shuffleTimerRef.current);
      }
    };
  }, []);

  const triggerShuffleAnimation = () => {
    setIsShuffling(true);
    if (shuffleTimerRef.current !== null) {
      window.clearTimeout(shuffleTimerRef.current);
    }
    shuffleTimerRef.current = window.setTimeout(() => {
      setIsShuffling(false);
    }, 260);
  };

  const buildDeck = (overrides?: {
    mode?: TicketSourceMode;
    total?: number;
    winners?: number;
    winLabel?: string;
    loseLabel?: string;
    customRaw?: string;
    playSound?: boolean;
  }) => {
    const mode = overrides?.mode ?? sourceMode;
    const nextTotal = overrides?.total ?? totalCount;
    const nextWinners = overrides?.winners ?? winnerCount;
    const nextWinLabel = overrides?.winLabel ?? winnerLabel;
    const nextLoseLabel = overrides?.loseLabel ?? loserLabel;
    const nextCustomItems =
      overrides?.customRaw !== undefined
        ? parseEntries(overrides.customRaw)
        : customItems;

    setError(null);
    setCopied(false);
    setLastRevealedId(null);

    if (mode === "custom") {
      if (nextCustomItems.length < 2) {
        setError("직접 입력 제비는 최소 2개 이상 입력해 주세요.");
        return;
      }
      if (nextCustomItems.length > 50) {
        setError("제비는 최대 50개까지 만들 수 있습니다.");
        return;
      }
      deckCounterRef.current += 1;
      setTickets(
        createCustomTickets(nextCustomItems, `deck-${deckCounterRef.current}`),
      );
      setActiveIsCustom(true);
    } else {
      const clampedTotal = Math.max(2, Math.min(50, nextTotal));
      const clampedWinners = Math.max(1, Math.min(clampedTotal, nextWinners));
      setTotalCount(clampedTotal);
      setWinnerCount(clampedWinners);
      deckCounterRef.current += 1;
      setTickets(
        createPresetTickets(
          clampedTotal,
          clampedWinners,
          nextWinLabel,
          nextLoseLabel,
          `deck-${deckCounterRef.current}`,
        ),
      );
      setActiveIsCustom(false);
    }

    setIsReady(true);
    triggerShuffleAnimation();
    if (soundEnabled && overrides?.playSound !== false) {
      playShuffleSound();
    }
  };

  const revealedTickets = useMemo(
    () =>
      tickets
        .filter((ticket) => ticket.revealed)
        .sort((a, b) => (a.revealedOrder ?? 0) - (b.revealedOrder ?? 0)),
    [tickets],
  );

  const unrevealedTickets = useMemo(
    () => tickets.filter((ticket) => !ticket.revealed),
    [tickets],
  );

  const totalWinners = useMemo(
    () => tickets.filter((ticket) => ticket.isWinner).length,
    [tickets],
  );

  const revealedWinners = useMemo(
    () =>
      tickets.filter((ticket) => ticket.revealed && ticket.isWinner).length,
    [tickets],
  );

  const revealTicket = (ticketId: string) => {
    if (!isReady) return;
    const target = tickets.find((ticket) => ticket.id === ticketId);
    if (!target || target.revealed) return;

    const nextOrder = revealedTickets.length + 1;
    setTickets((prev) =>
      prev.map((ticket) =>
        ticket.id === ticketId
          ? { ...ticket, revealed: true, revealedOrder: nextOrder }
          : ticket,
      ),
    );
    setLastRevealedId(ticketId);
    setCopied(false);

    if (soundEnabled) {
      if (target.isWinner) {
        playWinSound();
      } else {
        playFlipSound();
      }
    }
  };

  const revealRandomOne = () => {
    if (!isReady || unrevealedTickets.length === 0) return;
    const chosen = unrevealedTickets[secureRandomInt(unrevealedTickets.length)];
    revealTicket(chosen.id);
  };

  const revealAll = () => {
    if (!isReady || unrevealedTickets.length === 0) return;
    let order = revealedTickets.length;
    setTickets((prev) =>
      prev.map((ticket) => {
        if (ticket.revealed) return ticket;
        order += 1;
        return { ...ticket, revealed: true, revealedOrder: order };
      }),
    );
    setLastRevealedId(null);
    setCopied(false);
    if (soundEnabled) {
      playWinSound();
    }
  };

  const copyResults = async () => {
    const text = formatTicketResults(tickets, activeIsCustom);
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("클립보드 복사에 실패했습니다.");
    }
  };

  const adjustTotal = (delta: number) => {
    const nextTotal = Math.max(2, Math.min(50, totalCount + delta));
    const nextWinners = Math.min(winnerCount, nextTotal);
    setTotalCount(nextTotal);
    setWinnerCount(nextWinners);
  };

  const adjustWinners = (delta: number) => {
    const nextWinners = Math.max(1, Math.min(totalCount, winnerCount + delta));
    setWinnerCount(nextWinners);
  };

  const gridClassName = useMemo(() => {
    if (tickets.length <= 4) return "grid-cols-2 sm:grid-cols-4";
    if (tickets.length <= 6) return "grid-cols-2 sm:grid-cols-3";
    if (tickets.length <= 12) return "grid-cols-2 sm:grid-cols-3 md:grid-cols-4";
    return "grid-cols-2 sm:grid-cols-4 md:grid-cols-5";
  }, [tickets.length]);

  return (
    <div className="space-y-6">
      <div className="lot-draw-panel p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-[#f3f1eb] p-1">
            <button
              type="button"
              onClick={() => {
                setSourceMode("preset");
                setError(null);
              }}
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all",
                sourceMode === "preset"
                  ? "bg-white text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              당첨 · 꽝 설정
            </button>
            <button
              type="button"
              onClick={() => {
                setSourceMode("custom");
                setError(null);
              }}
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all",
                sourceMode === "custom"
                  ? "bg-white text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              항목 직접 입력
            </button>
          </div>

          {sourceMode === "preset" && (
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PRESETS.map((preset) => {
                const isSelected =
                  totalCount === preset.total && winnerCount === preset.winners;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setTotalCount(preset.total);
                      setWinnerCount(preset.winners);
                      buildDeck({
                        mode: "preset",
                        total: preset.total,
                        winners: preset.winners,
                      });
                    }}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                      isSelected
                        ? "border-primary/40 bg-[#eaf2ff] text-[#2468cf]"
                        : "border-[#e5e2d9] bg-white/80 text-muted-foreground hover:border-primary/30 hover:text-foreground",
                    )}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {sourceMode === "preset" ? (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2">
              <Label htmlFor="lot-total-count" className="text-xs font-semibold text-muted-foreground">
                전체 제비 수 (2~50)
              </Label>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-9 shrink-0 rounded-lg bg-white"
                  onClick={() => adjustTotal(-1)}
                  disabled={totalCount <= 2}
                  aria-label="전체 제비 수 줄이기"
                >
                  <Minus className="size-4" />
                </Button>
                <Input
                  id="lot-total-count"
                  type="number"
                  min={2}
                  max={50}
                  value={totalCount}
                  onChange={(event) => {
                    const parsed = Number.parseInt(event.target.value, 10);
                    if (Number.isNaN(parsed)) return;
                    const clamped = Math.max(2, Math.min(50, parsed));
                    setTotalCount(clamped);
                    if (winnerCount > clamped) {
                      setWinnerCount(clamped);
                    }
                  }}
                  className="bg-white text-center font-semibold"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-9 shrink-0 rounded-lg bg-white"
                  onClick={() => adjustTotal(1)}
                  disabled={totalCount >= 50}
                  aria-label="전체 제비 수 늘리기"
                >
                  <Plus className="size-4" />
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="lot-winner-count" className="text-xs font-semibold text-muted-foreground">
                당첨 개수 (1~{totalCount})
              </Label>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-9 shrink-0 rounded-lg bg-white"
                  onClick={() => adjustWinners(-1)}
                  disabled={winnerCount <= 1}
                  aria-label="당첨 개수 줄이기"
                >
                  <Minus className="size-4" />
                </Button>
                <Input
                  id="lot-winner-count"
                  type="number"
                  min={1}
                  max={totalCount}
                  value={winnerCount}
                  onChange={(event) => {
                    const parsed = Number.parseInt(event.target.value, 10);
                    if (Number.isNaN(parsed)) return;
                    setWinnerCount(Math.max(1, Math.min(totalCount, parsed)));
                  }}
                  className="bg-white text-center font-semibold"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-9 shrink-0 rounded-lg bg-white"
                  onClick={() => adjustWinners(1)}
                  disabled={winnerCount >= totalCount}
                  aria-label="당첨 개수 늘리기"
                >
                  <Plus className="size-4" />
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="lot-winner-label" className="text-xs font-semibold text-muted-foreground">
                당첨 문구
              </Label>
              <Input
                id="lot-winner-label"
                type="text"
                maxLength={24}
                value={winnerLabel}
                onChange={(event) => setWinnerLabel(event.target.value)}
                placeholder="당첨"
                className="bg-white"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="lot-loser-label" className="text-xs font-semibold text-muted-foreground">
                나머지 문구
              </Label>
              <Input
                id="lot-loser-label"
                type="text"
                maxLength={24}
                value={loserLabel}
                onChange={(event) => setLoserLabel(event.target.value)}
                placeholder="꽝"
                className="bg-white"
              />
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="lot-custom-items" className="text-xs font-semibold text-muted-foreground">
                제비에 넣을 항목 (줄바꿈 또는 쉼표로 구분)
              </Label>
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="rounded-full">
                  {customItems.length}개 입력됨
                </Badge>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2.5 text-xs text-primary"
                  onClick={() => {
                    setCustomInput(CUSTOM_SAMPLE);
                    setError(null);
                  }}
                >
                  예시 채우기
                </Button>
              </div>
            </div>
            <textarea
              id="lot-custom-items"
              rows={4}
              value={customInput}
              onChange={(event) => {
                setCustomInput(event.target.value);
                if (error) setError(null);
              }}
              placeholder={"대표기도\n찬양 인도\n간식 준비\n사진 촬영"}
              className="w-full resize-y rounded-xl border border-input bg-white px-3.5 py-2.5 text-sm leading-relaxed shadow-xs outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
            />
          </div>
        )}

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50/80 px-3.5 py-2.5 text-xs font-medium text-red-700">
            <TriangleAlert className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#ece9e2] pt-4">
          <p className="text-xs text-muted-foreground">
            설정을 바꾼 뒤 버튼을 누르면 새 제비로 공정하게 다시 섞어요.
          </p>
          <Button
            type="button"
            onClick={() => buildDeck()}
            className="rounded-xl px-5"
          >
            <Shuffle className="size-4" />
            제비 새로 섞기
          </Button>
        </div>
      </div>

      <div className="lot-draw-panel p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f4f2ed] px-3 py-1 text-xs font-semibold text-foreground">
              <Ticket className="size-3.5 text-[#a66f15]" />
              남은 제비{" "}
              <strong className="text-primary">{unrevealedTickets.length}</strong> /{" "}
              {tickets.length}
            </span>
            {!activeIsCustom && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fff5db] px-3 py-1 text-xs font-semibold text-[#996512]">
                <Sparkles className="size-3.5" />
                당첨 공개 {revealedWinners} / {totalWinners}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-lg bg-white"
              onClick={revealRandomOne}
              disabled={!isReady || unrevealedTickets.length === 0}
            >
              <Dices className="size-3.5" />
              랜덤 1개 뽑기
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-lg bg-white"
              onClick={revealAll}
              disabled={!isReady || unrevealedTickets.length === 0}
            >
              <Eye className="size-3.5" />
              모두 공개
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-lg bg-white"
              onClick={() =>
                buildDeck({
                  mode: activeIsCustom ? "custom" : "preset",
                })
              }
            >
              <RotateCcw className="size-3.5" />
              다시 섞기
            </Button>
            {revealedTickets.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-lg bg-white"
                onClick={copyResults}
              >
                {copied ? (
                  <>
                    <Check className="size-3.5 text-emerald-600" />
                    복사됨
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" />
                    결과 복사
                  </>
                )}
              </Button>
            )}
          </div>
        </div>

        <div
          className={cn(
            "mt-5 grid gap-3 transition-opacity duration-200",
            gridClassName,
            isShuffling && "opacity-60",
          )}
        >
          {tickets.map((ticket) => {
            const isRecent = lastRevealedId === ticket.id;
            const isWinnerCard = ticket.revealed && ticket.isWinner;
            const isLoserCard = ticket.revealed && !ticket.isWinner;

            return (
              <button
                key={ticket.id}
                type="button"
                disabled={ticket.revealed || !isReady}
                onClick={() => revealTicket(ticket.id)}
                aria-label={
                  ticket.revealed
                    ? `제비 ${ticket.number} 공개 결과: ${ticket.label}`
                    : `제비 ${ticket.number} 뽑기`
                }
                className={cn(
                  "lot-ticket group relative flex min-h-[124px] flex-col items-center justify-between rounded-2xl border p-4 text-center transition-all duration-200",
                  !ticket.revealed &&
                    "cursor-pointer border-[#e5dfd0] bg-gradient-to-b from-[#fffdf8] to-[#f8f4e8] hover:-translate-y-1 hover:border-[#347ff0]/50 hover:shadow-[0_14px_30px_rgba(52,127,240,0.12)] active:translate-y-0",
                  isWinnerCard &&
                    (activeIsCustom
                      ? "border-[#347ff0]/35 bg-gradient-to-b from-[#f3f8ff] to-[#e7f1ff] shadow-[0_12px_28px_rgba(52,127,240,0.12)]"
                      : "border-[#e6b95c] bg-gradient-to-b from-[#fffaf0] to-[#ffefc7] shadow-[0_12px_28px_rgba(181,122,20,0.14)]"),
                  isLoserCard &&
                    "border-[#e8e5dc] bg-[#f5f4f0] text-muted-foreground",
                  isRecent && "lot-ticket--pop ring-2 ring-primary/35",
                  isShuffling && "scale-[0.97]",
                )}
              >
                <div className="flex w-full items-center justify-between text-[11px] font-semibold">
                  <span
                    className={cn(
                      "font-[family-name:var(--font-dm-sans)] tracking-[0.06em]",
                      !ticket.revealed
                        ? "text-[#9c8c6c]"
                        : isWinnerCard
                          ? activeIsCustom
                            ? "text-[#2468cf]"
                            : "text-[#a66f15]"
                          : "text-[#9c99a3]",
                    )}
                  >
                    NO.{String(ticket.number).padStart(2, "0")}
                  </span>
                  {ticket.revealed && ticket.revealedOrder !== null ? (
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-bold",
                        isWinnerCard
                          ? activeIsCustom
                            ? "bg-[#347ff0] text-white"
                            : "bg-[#d99116] text-white"
                          : "bg-[#e7e4dc] text-[#7a7882]",
                      )}
                    >
                      #{ticket.revealedOrder}
                    </span>
                  ) : (
                    <span className="size-2 rounded-full bg-[#e6dcc6] transition-colors group-hover:bg-primary/60" />
                  )}
                </div>

                {!ticket.revealed ? (
                  <div className="my-2 flex flex-col items-center gap-1.5">
                    <span className="grid size-10 place-items-center rounded-xl bg-white/90 text-[#a66f15] shadow-xs transition-transform group-hover:scale-105 group-hover:text-primary">
                      <Ticket className="size-5" />
                    </span>
                    <span className="text-sm font-bold tracking-[-0.02em] text-foreground">
                      제비 {ticket.number}
                    </span>
                  </div>
                ) : (
                  <div className="my-2 flex flex-col items-center gap-1">
                    <span
                      className={cn(
                        "break-keep text-lg font-extrabold tracking-[-0.03em] sm:text-xl",
                        isWinnerCard
                          ? activeIsCustom
                            ? "text-[#1b4fa3]"
                            : "text-[#7a4b06]"
                          : "text-[#8e8b95]",
                      )}
                    >
                      {ticket.label}
                    </span>
                  </div>
                )}

                <div className="w-full border-t border-dashed border-black/10 pt-2 text-[11px] font-medium">
                  {!ticket.revealed ? (
                    <span className="text-[#8b8372] transition-colors group-hover:text-primary">
                      눌러서 펼치기
                    </span>
                  ) : isWinnerCard ? (
                    <span
                      className={cn(
                        "font-semibold",
                        activeIsCustom ? "text-[#2468cf]" : "text-[#a66f15]",
                      )}
                    >
                      {activeIsCustom ? "공개 완료" : "축하합니다!"}
                    </span>
                  ) : (
                    <span className="text-[#9c99a3]">다음 기회에</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {revealedTickets.length > 0 && (
          <div className="mt-6 rounded-2xl border border-[#ece9e2] bg-[#faf9f5] p-4">
            <p className="mb-2.5 text-xs font-bold text-muted-foreground">
              공개 기록
            </p>
            <div className="flex flex-wrap gap-2">
              {revealedTickets.map((ticket) => (
                <span
                  key={ticket.id}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold",
                    ticket.isWinner
                      ? activeIsCustom
                        ? "border-[#347ff0]/25 bg-[#eaf2ff] text-[#2468cf]"
                        : "border-[#e6b95c]/60 bg-[#fff5db] text-[#8c5809]"
                      : "border-[#e5e2d9] bg-white text-muted-foreground",
                  )}
                >
                  <span className="opacity-65">#{ticket.revealedOrder}</span>
                  <span>제비 {ticket.number}</span>
                  <span className="opacity-40">·</span>
                  <span>{ticket.label}</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
