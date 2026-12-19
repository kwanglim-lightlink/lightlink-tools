import type { Metadata } from "next";
import { LotDraw } from "@/features/lot-draw/components/lot-draw";

export const metadata: Metadata = {
  title: "제비뽑기 | Lightlink Tools",
  description:
    "티켓을 오너먼트로 트리에 걸고 선물 상자를 열어 당첨자를 뽑는 3D 추첨 도구입니다.",
};

export default function LotDrawPage() {
  return <LotDraw />;
}
