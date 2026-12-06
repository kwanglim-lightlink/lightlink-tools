"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  TriangleAlert,
  UsersRound,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  formatNameDrawResults,
  parseEntries,
  secureRandomInt,
  shuffleArray,
} from "../lib/random";
import { playFlipSound, playWinSound } from "../lib/sound";
import type { NameDrawRecord } from "../types";

const SAMPLE_NAMES = `김민수
이서연
박지훈
최하은
정도윤
강수빈
윤예준
임지우`;

export function NameDrawPanel({ soundEnabled }: { soundEnabled: boolean }) {
  const [rawNames, setRawNames] = useState("");
  const [pickCount, setPickCount] = useState(1);
  const [excludePicked, setExcludePicked] = useState(true);
  const [records, setRecords] = useState<NameDrawRecord[]>([]);
  const [excludedNames, setExcludedNames] = useState<string[]>([]);
  const [isRolling, setIsRolling] = useState(false);
  const [rollingPreview, setRollingPreview] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rollIntervalRef = useRef<number | null>(null);
  const rollTimeoutRef = useRef<number | null>(null);

  const allEntries = useMemo(() => parseEntries(rawNames), [rawNames]);

  const availableEntries = useMemo(() => {
    if (!excludePicked || excludedNames.length === 0) {
      return allEntries;
    }
    const counts = new Map<string, number>();
    for (const name of excludedNames) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    const remaining: string[] = [];
    for (const name of allEntries) {
      const removed = counts.get(name) ?? 0;
      if (removed > 0) {
        counts.set(name, removed - 1);
      } else {
        remaining.push(name);
      }
    }
    return remaining;
  }, [allEntries, excludePicked, excludedNames]);

  useEffect(() => {
    return () => {
      if (rollIntervalRef.current !== null) {
        window.clearInterval(rollIntervalRef.current);
      }
      if (rollTimeoutRef.current !== null) {
        window.clearTimeout(rollTimeoutRef.current);
      }
    };
  }, []);

  const clearTimers = () => {
    if (rollIntervalRef.current !== null) {
      window.clearInterval(rollIntervalRef.current);
      rollIntervalRef.current = null;
    }
    if (rollTimeoutRef.current !== null) {
      window.clearTimeout(rollTimeoutRef.current);
      rollTimeoutRef.current = null;
    }
  };

  const drawWinners = () => {
    setError(null);
    setCopied(false);

    if (allEntries.length < 2) {
      setError("추첨할 이름을 최소 2명 이상 입력해 주세요.");
      return;
    }

    if (availableEntries.length === 0) {
      setError("남은 후보가 없습니다. 제외 목록을 초기화하고 다시 추첨해 주세요.");
      return;
    }

    const safePickCount = Math.max(
      1,
      Math.min(availableEntries.length, Math.floor(pickCount)),
    );
    if (safePickCount !== pickCount) {
      setPickCount(safePickCount);
    }

    const winners = shuffleArray(availableEntries).slice(0, safePickCount);
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const finalize = () => {
      clearTimers();
      setIsRolling(false);
      setRollingPreview([]);
      setRecords((prev) => [{ round: prev.length + 1, winners }, ...prev]);
      if (excludePicked) {
        setExcludedNames((prev) => [...prev, ...winners]);
      }
      if (soundEnabled) {
        playWinSound();
      }
    };

    if (prefersReducedMotion) {
      finalize();
      return;
    }

    clearTimers();
    setIsRolling(true);

    const makePreview = () =>
      Array.from(
        { length: safePickCount },
        () => availableEntries[secureRandomInt(availableEntries.length)],
      );

    setRollingPreview(makePreview());
    if (soundEnabled) {
      playFlipSound();
    }

    rollIntervalRef.current = window.setInterval(() => {
      setRollingPreview(makePreview());
    }, 75);

    rollTimeoutRef.current = window.setTimeout(finalize, 720);
  };

  const resetHistory = () => {
    clearTimers();
    setIsRolling(false);
    setRollingPreview([]);
    setRecords([]);
    setExcludedNames([]);
    setCopied(false);
    setError(null);
  };

  const copyResults = async () => {
    const chronological = [...records].reverse();
    const text = formatNameDrawResults(chronological);
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("클립보드 복사에 실패했습니다.");
    }
  };

  const latestRecord = records[0] ?? null;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
      <div className="lot-draw-panel p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor="name-draw-input" className="text-sm font-bold text-foreground">
            참가자 명단
          </Label>
          <div className="flex items-center gap-1.5">
            <Badge variant="secondary" className="rounded-full">
              전체 {allEntries.length}명
            </Badge>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2.5 text-xs text-primary"
              onClick={() => {
                setRawNames(SAMPLE_NAMES);
                resetHistory();
              }}
            >
              예시 명단
            </Button>
            {rawNames.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-muted-foreground"
                onClick={() => {
                  setRawNames("");
                  resetHistory();
                }}
              >
                <Trash2 className="size-3.5" />
                비우기
              </Button>
            )}
          </div>
        </div>

        <textarea
          id="name-draw-input"
          rows={8}
          value={rawNames}
          onChange={(event) => {
            setRawNames(event.target.value);
            if (error) setError(null);
          }}
          placeholder={"한 줄에 한 명씩 입력하거나 쉼표로 구분해 붙여넣어 주세요.\n예) 김민수, 이서연, 박지훈"}
          className="mt-3 w-full resize-y rounded-xl border border-input bg-white px-3.5 py-3 text-sm leading-relaxed shadow-xs outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
        />

        <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-t border-[#ece9e2] pt-4">
          <div className="space-y-2">
            <Label htmlFor="name-pick-count" className="text-xs font-semibold text-muted-foreground">
              한 번에 뽑을 인원
            </Label>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-9 rounded-lg bg-white"
                onClick={() => setPickCount((prev) => Math.max(1, prev - 1))}
                disabled={pickCount <= 1}
                aria-label="추첨 인원 줄이기"
              >
                <Minus className="size-4" />
              </Button>
              <Input
                id="name-pick-count"
                type="number"
                min={1}
                max={Math.max(1, availableEntries.length)}
                value={pickCount}
                onChange={(event) => {
                  const parsed = Number.parseInt(event.target.value, 10);
                  if (Number.isNaN(parsed)) return;
                  setPickCount(Math.max(1, parsed));
                }}
                className="w-20 bg-white text-center font-semibold"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-9 rounded-lg bg-white"
                onClick={() =>
                  setPickCount((prev) =>
                    Math.min(Math.max(1, availableEntries.length), prev + 1),
                  )
                }
                disabled={
                  availableEntries.length > 0 &&
                  pickCount >= availableEntries.length
                }
                aria-label="추첨 인원 늘리기"
              >
                <Plus className="size-4" />
              </Button>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 pb-1.5 text-sm font-medium text-foreground">
            <Checkbox
              checked={excludePicked}
              onCheckedChange={(checked) => {
                const next = checked === true;
                setExcludePicked(next);
                if (!next) {
                  setExcludedNames([]);
                }
              }}
            />
            <span>뽑힌 사람 다음 추첨에서 제외</span>
          </label>
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50/80 px-3.5 py-2.5 text-xs font-medium text-red-700">
            <TriangleAlert className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="lg"
            onClick={drawWinners}
            disabled={isRolling}
            className="flex-1 rounded-xl"
          >
            <Sparkles className="size-4" />
            {isRolling ? "추첨하는 중..." : `${pickCount}명 추첨하기`}
          </Button>
          {records.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={resetHistory}
              className="rounded-xl bg-white"
            >
              <RotateCcw className="size-4" />
              기록 초기화
            </Button>
          )}
        </div>
      </div>

      <div className="lot-draw-panel flex flex-col justify-between p-5 sm:p-6">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f4f2ed] px-3 py-1 text-xs font-semibold text-foreground">
              <UsersRound className="size-3.5 text-primary" />
              남은 후보{" "}
              <strong className="text-primary">{availableEntries.length}</strong>명
            </span>
            {records.length > 0 && (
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

          <div className="mt-5 flex min-h-[210px] flex-col items-center justify-center rounded-2xl border border-[#ece7da] bg-gradient-to-b from-[#fffdf9] to-[#f8f5ec] p-6 text-center">
            {isRolling ? (
              <>
                <p className="text-xs font-bold tracking-[0.12em] text-primary">
                  DRAWING...
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                  {rollingPreview.map((name, index) => (
                    <span
                      key={`${name}-${index}`}
                      className="rounded-2xl border border-primary/20 bg-white px-5 py-2.5 text-xl font-extrabold tracking-[-0.03em] text-foreground shadow-xs"
                    >
                      {name}
                    </span>
                  ))}
                </div>
              </>
            ) : latestRecord ? (
              <>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#fff1cc] px-3 py-1 text-xs font-bold text-[#9a630d]">
                  <Sparkles className="size-3.5" />
                  {latestRecord.round}회차 당첨
                </span>
                <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                  {latestRecord.winners.map((winner, index) => (
                    <span
                      key={`${latestRecord.round}-${winner}-${index}`}
                      className="lot-ticket--pop rounded-2xl border border-[#e6b95c] bg-gradient-to-b from-[#fffaf0] to-[#ffefc7] px-5 py-2.5 text-2xl font-extrabold tracking-[-0.03em] text-[#7a4b06] shadow-xs"
                    >
                      {winner}
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <div className="max-w-xs space-y-1.5">
                <p className="text-base font-bold tracking-[-0.02em] text-foreground">
                  명단을 넣고 추첨해 보세요
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  상품 추첨, 담당자 선정, 발표자 뽑기까지 공정한 암호화 난수로
                  바로 뽑아드려요.
                </p>
              </div>
            )}
          </div>
        </div>

        {records.length > 0 && (
          <div className="mt-5 rounded-2xl border border-[#ece9e2] bg-[#faf9f5] p-4">
            <p className="mb-2.5 text-xs font-bold text-muted-foreground">
              회차별 추첨 기록
            </p>
            <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
              {records.map((record) => (
                <div
                  key={record.round}
                  className="flex items-start justify-between gap-3 rounded-xl bg-white px-3.5 py-2 text-xs shadow-2xs"
                >
                  <span className="shrink-0 font-bold text-primary">
                    {record.round}회차
                  </span>
                  <span className="text-right font-semibold text-foreground">
                    {record.winners.join(", ")}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
