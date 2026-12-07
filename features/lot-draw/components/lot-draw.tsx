"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CopyCheck,
  ListOrdered,
  LockKeyhole,
  Maximize2,
  Minimize2,
  ShieldCheck,
  Sparkles,
  Ticket,
  UsersRound,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { DramaSpeed } from "../game/types";
import type { DrawMode } from "../types";
import { OrderDrawPanel } from "./order-draw-panel";
import { TicketDrawPanel } from "./ticket-draw-panel";
import { WeightedNameDrawPanel } from "./weighted-name-draw-panel";

const MODES: {
  id: DrawMode;
  label: string;
  description: string;
  icon: typeof Ticket;
}[] = [
  {
    id: "weighted-names",
    label: "이름 제비뽑기",
    description: "중복 명단 · 가중치 추첨",
    icon: UsersRound,
  },
  {
    id: "tickets",
    label: "당첨 · 꽝 제비",
    description: "당첨·꽝 · 항목 직접 입력",
    icon: Ticket,
  },
  {
    id: "order",
    label: "순서 정하기",
    description: "발표 · 조 순서 배정",
    icon: ListOrdered,
  },
];

export function LotDraw() {
  const [mode, setMode] = useState<DrawMode>("weighted-names");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [dramaSpeed, setDramaSpeed] = useState<DramaSpeed>("normal");
  const [presentationMode, setPresentationMode] = useState(false);

  const supportsPresentation = mode !== "order";

  return (
    <main className="lot-draw-page min-h-screen">
      <div
        className={cn(
          "mx-auto w-full px-4 py-8 sm:px-6 sm:py-12",
          presentationMode ? "max-w-6xl" : "max-w-5xl",
        )}
      >
        <div className={cn("mb-8", presentationMode && "mb-6")}>
          <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
            <Button asChild variant="ghost" size="sm" className="-ml-3">
              <Link href="/">
                <ArrowLeft className="size-4" />
                도구 모음
              </Link>
            </Button>

            <div className="flex flex-wrap items-center gap-2">
              {supportsPresentation && (
                <Button
                  type="button"
                  variant={presentationMode ? "default" : "outline"}
                  size="sm"
                  onClick={() => setPresentationMode((prev) => !prev)}
                  className={cn(
                    "rounded-full px-3.5 text-xs",
                    !presentationMode && "bg-white/85",
                  )}
                  aria-pressed={presentationMode}
                >
                  {presentationMode ? (
                    <>
                      <Minimize2 className="size-3.5" />
                      설정 다시 보기
                    </>
                  ) : (
                    <>
                      <Maximize2 className="size-3.5" />
                      발표 모드
                    </>
                  )}
                </Button>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSoundEnabled((prev) => !prev)}
                className="rounded-full bg-white/85 px-3.5 text-xs"
                aria-pressed={soundEnabled}
              >
                {soundEnabled ? (
                  <>
                    <Volume2 className="size-3.5 text-primary" />
                    효과음 켜짐
                  </>
                ) : (
                  <>
                    <VolumeX className="size-3.5 text-muted-foreground" />
                    효과음 꺼짐
                  </>
                )}
              </Button>
            </div>
          </div>

          {!presentationMode && (
            <>
              <p className="mb-2 font-[family-name:var(--font-dm-sans)] text-xs font-bold tracking-[0.14em] text-primary">
                LIGHTLINK TOOLS
              </p>
              <h1 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">
                제비뽑기
              </h1>
              <p className="mt-3 text-sm text-muted-foreground sm:text-base">
                중복 응모권이 섞인 이름 추첨부터 당첨·꽝 뽑기, 순서 정하기까지
                스포트라이트 연출로 공정하게 뽑아 보세요.
              </p>
              <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#e9f2ff] px-3 py-1.5 text-xs text-[#286bc9]">
                <LockKeyhole className="size-3.5 shrink-0" />
                <span>
                  브라우저 암호화 난수로 공정하게 섞이며 입력 내용은 서버에
                  저장되지 않습니다
                </span>
              </div>
            </>
          )}
        </div>

        {!presentationMode && (
          <div
            role="tablist"
            aria-label="제비뽑기 모드 선택"
            className="mb-6 grid grid-cols-3 gap-2 rounded-2xl border border-black/[0.06] bg-white/75 p-1.5 shadow-xs backdrop-blur-sm"
          >
            {MODES.map((item) => {
              const Icon = item.icon;
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => {
                    setMode(item.id);
                    if (item.id === "order") {
                      setPresentationMode(false);
                    }
                  }}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1 rounded-xl px-3 py-2.5 text-center transition-all sm:flex-row sm:gap-2.5 sm:py-3",
                    active
                      ? "bg-[#20202a] text-white shadow-sm"
                      : "text-muted-foreground hover:bg-[#f4f2ed] hover:text-foreground",
                  )}
                >
                  <Icon className="size-4 shrink-0" />
                  <div className="sm:text-left">
                    <span className="block text-xs font-bold sm:text-sm">
                      {item.label}
                    </span>
                    <span
                      className={cn(
                        "hidden text-[11px] sm:block",
                        active ? "text-white/75" : "text-muted-foreground",
                      )}
                    >
                      {item.description}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <section aria-live="polite">
          {mode === "weighted-names" && (
            <WeightedNameDrawPanel
              soundEnabled={soundEnabled}
              dramaSpeed={dramaSpeed}
              onDramaSpeedChange={setDramaSpeed}
              presentationMode={presentationMode}
            />
          )}
          {mode === "tickets" && (
            <TicketDrawPanel
              soundEnabled={soundEnabled}
              dramaSpeed={dramaSpeed}
              onDramaSpeedChange={setDramaSpeed}
              presentationMode={presentationMode}
            />
          )}
          {mode === "order" && <OrderDrawPanel soundEnabled={soundEnabled} />}
        </section>

        {!presentationMode && (
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="file-transfer-note">
              <ShieldCheck className="size-4 text-primary" />
              <span>암호화 난수(CSPRNG) 가중 추첨</span>
            </div>
            <div className="file-transfer-note">
              <Sparkles className="size-4 text-primary" />
              <span>스포트라이트 3D 공개 연출</span>
            </div>
            <div className="file-transfer-note">
              <CopyCheck className="size-4 text-primary" />
              <span>한 번에 결과 텍스트 복사</span>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
