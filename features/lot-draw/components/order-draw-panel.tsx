"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Eye,
  ListOrdered,
  Shuffle,
  Sparkles,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  createOrderEntries,
  formatOrderResults,
  parseEntries,
} from "../lib/random";
import { playFlipSound, playShuffleSound, playWinSound } from "../lib/sound";
import type { OrderEntry } from "../types";

const SAMPLE_TEAMS = `1조
2조
3조
4조
5조
6조`;

export function OrderDrawPanel({ soundEnabled }: { soundEnabled: boolean }) {
  const [rawItems, setRawItems] = useState("");
  const [stepByStep, setStepByStep] = useState(false);
  const [entries, setEntries] = useState<OrderEntry[]>([]);
  const [seedCounter, setSeedCounter] = useState(0);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedItems = useMemo(() => parseEntries(rawItems), [rawItems]);

  const unrevealedCount = useMemo(
    () => entries.filter((entry) => !entry.revealed).length,
    [entries],
  );

  const revealedCount = entries.length - unrevealedCount;

  const generateOrder = () => {
    setError(null);
    setCopied(false);

    if (parsedItems.length < 2) {
      setError("순서를 정할 항목을 최소 2개 이상 입력해 주세요.");
      return;
    }

    const nextSeed = seedCounter + 1;
    setSeedCounter(nextSeed);
    setEntries(createOrderEntries(parsedItems, !stepByStep, `order-${nextSeed}`));

    if (soundEnabled) {
      playShuffleSound();
    }
  };

  const revealEntry = (id: string) => {
    setEntries((prev) =>
      prev.map((entry) =>
        entry.id === id ? { ...entry, revealed: true } : entry,
      ),
    );
    setCopied(false);
    if (soundEnabled) {
      playFlipSound();
    }
  };

  const revealNext = () => {
    const nextHidden = entries.find((entry) => !entry.revealed);
    if (!nextHidden) return;
    revealEntry(nextHidden.id);
  };

  const revealAll = () => {
    if (unrevealedCount === 0) return;
    setEntries((prev) => prev.map((entry) => ({ ...entry, revealed: true })));
    setCopied(false);
    if (soundEnabled) {
      playWinSound();
    }
  };

  const copyResults = async () => {
    const text = formatOrderResults(entries);
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("클립보드 복사에 실패했습니다.");
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
      <div className="lot-draw-panel p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor="order-draw-input" className="text-sm font-bold text-foreground">
            순서를 정할 대상
          </Label>
          <div className="flex items-center gap-1.5">
            <Badge variant="secondary" className="rounded-full">
              {parsedItems.length}개
            </Badge>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2.5 text-xs text-primary"
              onClick={() => {
                setRawItems(SAMPLE_TEAMS);
                setError(null);
              }}
            >
              예시 채우기
            </Button>
            {rawItems.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-muted-foreground"
                onClick={() => {
                  setRawItems("");
                  setEntries([]);
                  setError(null);
                }}
              >
                <Trash2 className="size-3.5" />
                비우기
              </Button>
            )}
          </div>
        </div>

        <textarea
          id="order-draw-input"
          rows={8}
          value={rawItems}
          onChange={(event) => {
            setRawItems(event.target.value);
            if (error) setError(null);
          }}
          placeholder={"발표 순서나 게임 순서를 정할 이름·조를 입력해 주세요.\n(줄바꿈 또는 쉼표로 구분)"}
          className="mt-3 w-full resize-y rounded-xl border border-input bg-white px-3.5 py-3 text-sm leading-relaxed shadow-xs outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
        />

        <div className="mt-4 border-t border-[#ece9e2] pt-4">
          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground">
            <Checkbox
              checked={stepByStep}
              onCheckedChange={(checked) => setStepByStep(checked === true)}
            />
            <span>1번부터 하나씩 가려서 공개하기</span>
          </label>
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50/80 px-3.5 py-2.5 text-xs font-medium text-red-700">
            <TriangleAlert className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <Button
          type="button"
          size="lg"
          onClick={generateOrder}
          className="mt-5 w-full rounded-xl"
        >
          <Shuffle className="size-4" />
          순서 공정하게 섞기
        </Button>
      </div>

      <div className="lot-draw-panel p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f4f2ed] px-3 py-1 text-xs font-semibold text-foreground">
            <ListOrdered className="size-3.5 text-primary" />
            순서 결과 {entries.length > 0 ? `${revealedCount} / ${entries.length}` : ""}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {unrevealedCount > 0 && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-lg bg-white"
                  onClick={revealNext}
                >
                  <Sparkles className="size-3.5" />
                  다음 순서 공개
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-lg bg-white"
                  onClick={revealAll}
                >
                  <Eye className="size-3.5" />
                  모두 공개
                </Button>
              </>
            )}
            {revealedCount > 0 && (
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

        {entries.length === 0 ? (
          <div className="mt-5 flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#dfdace] bg-[#faf9f5] p-6 text-center">
            <p className="text-base font-bold tracking-[-0.02em] text-foreground">
              아직 정해진 순서가 없어요
            </p>
            <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-muted-foreground">
              왼쪽에 이름이나 조를 입력하고 순서 섞기 버튼을 누르면 1번부터
              공정하게 배정돼요.
            </p>
          </div>
        ) : (
          <ol className="mt-5 space-y-2.5">
            {entries.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  disabled={entry.revealed}
                  onClick={() => revealEntry(entry.id)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-all",
                    entry.revealed
                      ? "lot-ticket--pop border-[#e8e5dc] bg-white"
                      : "cursor-pointer border-dashed border-[#dcd5c3] bg-[#fdfbf6] hover:border-primary/45 hover:bg-white",
                  )}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        "grid size-8 shrink-0 place-items-center rounded-lg font-[family-name:var(--font-dm-sans)] text-xs font-bold",
                        entry.rank === 1 && entry.revealed
                          ? "bg-[#fff1cc] text-[#9a630d]"
                          : entry.revealed
                            ? "bg-[#eaf2ff] text-[#2468cf]"
                            : "bg-[#f1ede3] text-[#8d8470]",
                      )}
                    >
                      {entry.rank}
                    </span>
                    <span
                      className={cn(
                        "text-sm font-bold tracking-[-0.02em]",
                        entry.revealed ? "text-foreground" : "text-muted-foreground",
                      )}
                    >
                      {entry.revealed ? entry.name : `${entry.rank}번 순서 확인하기`}
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-muted-foreground">
                    {entry.revealed ? `${entry.rank}번` : "클릭해서 공개"}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
