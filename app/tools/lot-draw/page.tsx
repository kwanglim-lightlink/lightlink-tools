import type { Metadata } from "next";
import { LotDraw } from "@/features/lot-draw/components/lot-draw";

export const metadata: Metadata = {
  title: "제비뽑기 | Lightlink Tools",
  description:
    "당첨·꽝 뽑기부터 이름 추첨, 순서 정하기까지 브라우저에서 공정하게 진행하는 제비뽑기 도구입니다.",
};

export default function LotDrawPage() {
  return <LotDraw />;
}
