"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Minus,
  Plus,
  Sparkles,
  Trash2,
  UsersRound,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useWeightedNameEngine } from "../engine/use-weighted-name-engine";
import {
  adjustParticipantWeight,
  formatProbabilityPercent,
  formatWeightedDrawResults,
  parseWeightedEntries,
  type WeightedExclusionPolicy,
} from "../engine/weighted-pool";
import { SpotlightEnvelopeGame } from "../game/spotlight-envelope-game";
import type { DramaSpeed } from "../game/types";

const DEFAULT_WEIGHTED_SAMPLE = `김민수
김민수
김민수
이서연
이서연
박지훈
박지훈
최하은
정도윤
강수빈`;

const POLICY_OPTIONS: {
  id: WeightedExclusionPolicy;
  label: string;
  description: string;
}[] = [
  {
    id: "remove-person",
    label: "당첨자 중복 제외",
    description: "뽑힌 사람의 나머지 응모권도 함께 제외",
  },
  {
    id: "remove-ticket",
    label: "뽑힌 1장만 제외",
    description: "남은 응모권이 있으면 재당첨 가능",
  },
  {
    id: "keep-all",
    label: "제외 없이 계속",
    description: "매번 원래 확률 그대로 추첨",
  },
];

export function WeightedNameDrawPanel({
  soundEnabled,
  dramaSpeed,
  onDramaSpeedChange,
  presentationMode,
}: {
  soundEnabled: boolean;
  dramaSpeed: DramaSpeed;
  onDramaSpeedChange: (speed: DramaSpeed) => void;
  presentationMode: boolean;
}) {
  const [rawInput, setRawInput] = useState(DEFAULT_WEIGHTED_SAMPLE);
  const [policy, setPolicy] =
    useState<WeightedExclusionPolicy>("remove-person");
  const [showProbabilities, setShowProbabilities] = useState(true);
  const [showProbabilityOnReveal, setShowProbabilityOnReveal] = useState(true);
  const [copied, setCopied] = useState(false);

  const parsedTickets = useMemo(
    () => parseWeightedEntries(rawInput),
    [rawInput],
  );

  const {
    controller,
    initialSummary,
    remainingSummary,
    remainingTickets,
    records,
  } = useWeightedNameEngine({
    initialTickets: parsedTickets,
    policy,
    showProbabilityOnReveal,
  });

  const handleAdjustWeight = (targetKey: string, delta: number) => {
    const nextTickets = adjustParticipantWeight(parsedTickets, targetKey, delta);
    setRawInput(nextTickets.join("\n"));
  };

  const copyResults = async () => {
    const chronological = [...records].reverse();
    const text = formatWeightedDrawResults(
      chronological,
      showProbabilityOnReveal,
    );
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures on restricted contexts
    }
  };

  const activeSummary =
    records.length > 0 ? remainingSummary : initialSummary;

  return (
    <div className="space-y-6">
      {!presentationMode && (
        <div className="lot-draw-panel p-5 sm:p-6">
          <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label
                  htmlFor="weighted-names-input"
                  className="text-sm font-bold text-foreground"
                >
                  참가자 명단 (중복 입력 = 확률 반영)
                </Label>
                <div className="flex items-center gap-1.5">
                  <Badge variant="secondary" className="rounded-full">
                    {initialSummary.length}명 · 총 {parsedTickets.length}장
                  </Badge>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2.5 text-xs text-primary"
                    onClick={() => setRawInput(DEFAULT_WEIGHTED_SAMPLE)}
                  >
                    예시 명단
                  </Button>
                  {rawInput.length > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs text-muted-foreground"
                      onClick={() => setRawInput("")}
                    >
                      <Trash2 className="size-3.5" />
                      비우기
                    </Button>
                  )}
                </div>
              </div>

              <textarea
                id="weighted-names-input"
                rows={7}
                value={rawInput}
                onChange={(event) => setRawInput(event.target.value)}
                placeholder={
                  "이름을 한 줄에 하나씩 또는 쉼표로 입력해 주세요.\n같은 이름이 여러 번 들어가거나 '김민수 x3'처럼 쓰면 응모권이 늘어나 확률이 높아집니다."
                }
                className="w-full resize-y rounded-xl border border-input bg-white px-3.5 py-2.5 text-sm leading-relaxed shadow-xs outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
              />
              <p className="text-xs text-muted-foreground">
                같은 이름을 여러 줄 붙여넣거나{" "}
                <code className="rounded bg-[#f1efe9] px-1.5 py-0.5 text-[11px] font-semibold text-foreground">
                  홍길동 x3
                </code>{" "}
                형식으로 응모권 수를 바로 지정할 수 있어요.
              </p>
            </div>

            <div className="flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <span className="block text-sm font-bold text-foreground">
                  중복 이름 추첨 규칙
                </span>
                <div className="grid gap-2">
                  {POLICY_OPTIONS.map((option) => {
                    const active = policy === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setPolicy(option.id)}
                        className={cn(
                          "flex flex-col rounded-xl border px-3.5 py-2.5 text-left transition-all",
                          active
                            ? "border-primary/45 bg-[#eef5ff] shadow-2xs"
                            : "border-[#e8e5dc] bg-white/80 hover:border-primary/25 hover:bg-white",
                        )}
                      >
                        <span
                          className={cn(
                            "text-xs font-bold",
                            active ? "text-[#1d5ec4]" : "text-foreground",
                          )}
                        >
                          {option.label}
                        </span>
                        <span className="mt-0.5 text-[11px] text-muted-foreground">
                          {option.description}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#ece9e2] bg-[#faf9f5] px-3.5 py-2.5 text-xs font-semibold text-foreground">
                <Checkbox
                  checked={showProbabilityOnReveal}
                  onCheckedChange={(checked) =>
                    setShowProbabilityOnReveal(checked === true)
                  }
                />
                <span>공개 카드에 당첨 당시 응모 수·확률 함께 표시</span>
              </label>
            </div>
          </div>

          {initialSummary.length > 0 && (
            <div className="mt-5 border-t border-[#ece9e2] pt-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-foreground">
                    {records.length > 0
                      ? "남은 참가자별 현재 확률"
                      : "참가자별 응모권 및 확률"}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    ({activeSummary.length}명 · {remainingTickets.length}장)
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2.5 text-xs text-muted-foreground"
                  onClick={() => setShowProbabilities((prev) => !prev)}
                >
                  {showProbabilities ? (
                    <>
                      <EyeOff className="size-3.5" />
                      확률 숨기기
                    </>
                  ) : (
                    <>
                      <Eye className="size-3.5" />
                      확률 보기
                    </>
                  )}
                </Button>
              </div>

              {activeSummary.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  모든 참가자가 추첨되었습니다. 아래에서 &ldquo;다시 섞기&rdquo;를
                  누르면 처음 명단으로 다시 시작해요.
                </p>
              ) : (
                <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto pr-1">
                  {activeSummary.map((participant) => (
                    <div
                      key={participant.key}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#e5e2d9] bg-white px-2.5 py-1 text-xs shadow-2xs"
                    >
                      <span className="font-bold text-foreground">
                        {participant.name}
                      </span>
                      <span className="rounded-full bg-[#f4f2ed] px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                        {participant.count}장
                      </span>
                      {showProbabilities && (
                        <span className="font-[family-name:var(--font-dm-sans)] text-[11px] font-bold text-[#2468cf]">
                          {formatProbabilityPercent(participant.probability)}
                        </span>
                      )}
                      {records.length === 0 && (
                        <span className="ml-0.5 inline-flex items-center gap-0.5 border-l border-[#ece9e2] pl-1">
                          <button
                            type="button"
                            onClick={() =>
                              handleAdjustWeight(participant.key, -1)
                            }
                            aria-label={`${participant.name} 응모권 1장 줄이기`}
                            className="grid size-4 place-items-center rounded-full text-muted-foreground hover:bg-[#f0eee8] hover:text-foreground"
                          >
                            <Minus className="size-2.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleAdjustWeight(participant.key, 1)
                            }
                            aria-label={`${participant.name} 응모권 1장 늘리기`}
                            className="grid size-4 place-items-center rounded-full text-muted-foreground hover:bg-[#f0eee8] hover:text-foreground"
                          >
                            <Plus className="size-2.5" />
                          </button>
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <SpotlightEnvelopeGame
        controller={controller}
        soundEnabled={soundEnabled}
        dramaSpeed={dramaSpeed}
        onDramaSpeedChange={onDramaSpeedChange}
        presentationMode={presentationMode}
        emptyTitle="추첨할 명단을 입력해 주세요"
        emptyDescription="위 명단 입력란에 이름을 붙여넣으면 제비 봉투가 준비됩니다."
        extraBadges={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eef5ff] px-3 py-1 text-xs font-semibold text-[#2468cf]">
            <UsersRound className="size-3.5" />
            남은 응모권 {remainingTickets.length}장
          </span>
        }
        extraActions={
          records.length > 0 ? (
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
          ) : undefined
        }
      />

      {records.length > 0 && (
        <div className="lot-draw-panel p-5 sm:p-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
              <Sparkles className="size-3.5 text-[#a66f15]" />
              당첨 기록 ({records.length}회)
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {records.map((record) => (
              <span
                key={`${record.round}-${record.name}-${record.slotNumber}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#e6b95c]/60 bg-[#fff7df] px-3.5 py-1.5 text-xs font-bold text-[#7c4d06]"
              >
                <span className="rounded-full bg-[#d99116] px-1.5 py-0.5 text-[10px] text-white">
                  {record.round}회차
                </span>
                <span>{record.name}</span>
                {showProbabilityOnReveal && (
                  <span className="font-medium text-[#9c6d1b]">
                    ({formatProbabilityPercent(record.probabilityAtDraw)})
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
