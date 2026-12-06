"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CopyCheck,
  ListOrdered,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
  Ticket,
  UsersRound,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { DrawMode } from "../types";
import { NameDrawPanel } from "./name-draw-panel";
import { OrderDrawPanel } from "./order-draw-panel";
import { TicketDrawPanel } from "./ticket-draw-panel";

const MODES: {
  id: DrawMode;
  label: string;
  description: string;
  icon: typeof Ticket;
}[] = [
  {
    id: "tickets",
    label: "제비뽑기",
    description: "당첨 · 꽝 종이 제비",
    icon: Ticket,
  },
  {
    id: "names",
    label: "이름 추첨",
    description: "명단에서 N명 뽑기",
    icon: UsersRound,
  },
  {
    id: "order",
    label: "순서 정하기",
    description: "발표 · 조 순서 배정",
    icon: ListOrdered,
  },
];

export function LotDraw() {
  const [mode, setMode] = useState<DrawMode>("tickets");
  const [soundEnabled, setSoundEnabled] = useState(false);

  return (
    <main className="lot-draw-page min-h-screen">
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-8">
          <div className="mb-7 flex items-center justify-between gap-3">
            <Button asChild variant="ghost" size="sm" className="-ml-3">
              <Link href="/">
                <ArrowLeft className="size-4" />
                도구 모음
              </Link>
            </Button>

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

          <p className="mb-2 font-[family-name:var(--font-dm-sans)] text-xs font-bold tracking-[0.14em] text-primary">
            LIGHTLINK TOOLS
          </p>
          <h1 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">
            제비뽑기
          </h1>
          <p className="mt-3 text-sm text-muted-foreground sm:text-base">
            당첨·꽝 뽑기부터 이름 추첨, 순서 정하기까지 공정하게 제비를 뽑아
            보세요.
          </p>
          <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#e9f2ff] px-3 py-1.5 text-xs text-[#286bc9]">
            <LockKeyhole className="size-3.5 shrink-0" />
            <span>
              브라우저 암호화 난수로 공정하게 섞이며 입력 내용은 서버에 저장되지
              않습니다
            </span>
          </div>
        </div>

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
                onClick={() => setMode(item.id)}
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

        <section aria-live="polite">
          {mode === "tickets" && (
            <TicketDrawPanel soundEnabled={soundEnabled} />
          )}
          {mode === "names" && <NameDrawPanel soundEnabled={soundEnabled} />}
          {mode === "order" && <OrderDrawPanel soundEnabled={soundEnabled} />}
        </section>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="file-transfer-note">
            <ShieldCheck className="size-4 text-primary" />
            <span>암호화 난수(CSPRNG) 추첨</span>
          </div>
          <div className="file-transfer-note">
            <Sparkles className="size-4 text-primary" />
            <span>입력 명단 서버 전송 없음</span>
          </div>
          <div className="file-transfer-note">
            <CopyCheck className="size-4 text-primary" />
            <span>한 번에 결과 텍스트 복사</span>
          </div>
        </div>
      </div>
    </main>
  );
}
