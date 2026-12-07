"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DrawGameController, GameSlot, RevealOutcome } from "../game/types";
import { secureRandomInt } from "../lib/random";
import {
  applyExclusionPolicy,
  formatProbabilityPercent,
  sampleWeightedTicket,
  summarizeParticipants,
  type WeightedDrawRecord,
  type WeightedExclusionPolicy,
  type WeightedSample,
} from "./weighted-pool";

const MAX_BOARD_SLOTS = 20;
const DECK_TABLE_SLOTS = 12;

type PendingWeightedDraw = {
  outcome: RevealOutcome;
  sample: WeightedSample;
  round: number;
};

function createSealedSlots(count: number, sessionPrefix: string): GameSlot[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `${sessionPrefix}-slot-${index + 1}`,
    number: index + 1,
    sealedLabel: `제비 ${index + 1}`,
    outcome: null,
    revealedOrder: null,
  }));
}

export function useWeightedNameEngine(options: {
  initialTickets: readonly string[];
  policy: WeightedExclusionPolicy;
  showProbabilityOnReveal: boolean;
}) {
  const { initialTickets, policy, showProbabilityOnReveal } = options;

  const initialSummary = useMemo(
    () => summarizeParticipants(initialTickets),
    [initialTickets],
  );

  const isFixedBoard = useMemo(() => {
    if (policy === "keep-all") return false;
    const capacity =
      policy === "remove-person" ? initialSummary.length : initialTickets.length;
    return capacity > 0 && capacity <= MAX_BOARD_SLOTS;
  }, [initialSummary.length, initialTickets.length, policy]);

  const targetSlotCount = useMemo(() => {
    if (initialTickets.length === 0) return 0;
    if (isFixedBoard) {
      return policy === "remove-person"
        ? initialSummary.length
        : initialTickets.length;
    }
    return Math.min(DECK_TABLE_SLOTS, Math.max(6, initialSummary.length));
  }, [initialSummary.length, initialTickets.length, isFixedBoard, policy]);

  const sessionCounterRef = useRef(0);
  const drawCounterRef = useRef(0);
  const pendingMapRef = useRef<Map<string, PendingWeightedDraw>>(new Map());

  const [remainingTickets, setRemainingTickets] = useState<string[]>(() => [
    ...initialTickets,
  ]);
  const [slots, setSlots] = useState<GameSlot[]>(() =>
    createSealedSlots(targetSlotCount, "weighted-init"),
  );
  const [records, setRecords] = useState<WeightedDrawRecord[]>([]);

  // Live refs keep prepareDraw/commitDraw atomic even for back-to-back draws
  // triggered inside the spotlight modal before a React re-render settles.
  const remainingTicketsRef = useRef<string[]>(remainingTickets);
  const slotsRef = useRef<GameSlot[]>(slots);
  const recordsCountRef = useRef<number>(records.length);

  remainingTicketsRef.current = remainingTickets;
  slotsRef.current = slots;
  recordsCountRef.current = records.length;

  const ticketSignature = useMemo(
    () => `${policy}::${initialTickets.length}::${initialTickets.join("\u001f")}`,
    [initialTickets, policy],
  );

  const resetSession = useCallback(() => {
    sessionCounterRef.current += 1;
    pendingMapRef.current.clear();
    const freshTickets = [...initialTickets];
    const freshSlots = createSealedSlots(
      targetSlotCount,
      `weighted-${sessionCounterRef.current}`,
    );
    remainingTicketsRef.current = freshTickets;
    slotsRef.current = freshSlots;
    recordsCountRef.current = 0;
    setRemainingTickets(freshTickets);
    setRecords([]);
    setSlots(freshSlots);
  }, [initialTickets, targetSlotCount]);

  useEffect(() => {
    resetSession();
  }, [ticketSignature, resetSession]);

  const remainingSummary = useMemo(
    () => summarizeParticipants(remainingTickets),
    [remainingTickets],
  );

  const remainingDrawCount = useMemo(() => {
    if (remainingTickets.length === 0) return 0;
    if (policy === "remove-person") return remainingSummary.length;
    return remainingTickets.length;
  }, [policy, remainingSummary.length, remainingTickets.length]);

  const prepareDraw = useCallback(
    (requestedSlotId?: string): RevealOutcome | null => {
      const currentTickets = remainingTicketsRef.current;
      const currentSlots = slotsRef.current;
      if (currentTickets.length === 0 || currentSlots.length === 0) {
        return null;
      }

      const sealedSlots = currentSlots.filter((slot) => slot.outcome === null);
      const chosenSlot = requestedSlotId
        ? sealedSlots.find((slot) => slot.id === requestedSlotId) ?? null
        : sealedSlots.length > 0
          ? sealedSlots[secureRandomInt(sealedSlots.length)]
          : currentSlots[secureRandomInt(currentSlots.length)];

      if (!chosenSlot) return null;

      const sample = sampleWeightedTicket(currentTickets);
      if (!sample) return null;

      drawCounterRef.current += 1;
      const round = recordsCountRef.current + 1;
      const outcomeId = `weighted-draw-${drawCounterRef.current}`;

      const outcome: RevealOutcome = {
        id: outcomeId,
        slotId: chosenSlot.id,
        slotNumber: chosenSlot.number,
        title: sample.name,
        badge: `${round}회차 당첨`,
        subtitle: showProbabilityOnReveal
          ? `응모 ${sample.count}장 · 확률 ${formatProbabilityPercent(sample.probability)}`
          : undefined,
        footer: "축하합니다!",
        tone: "winner",
      };

      pendingMapRef.current.set(outcomeId, {
        outcome,
        sample,
        round,
      });

      return outcome;
    },
    [showProbabilityOnReveal],
  );

  const commitDraw = useCallback(
    (outcome: RevealOutcome) => {
      const pending = pendingMapRef.current.get(outcome.id);
      if (!pending) return;
      pendingMapRef.current.delete(outcome.id);

      const { sample, round } = pending;
      const nextRemaining = applyExclusionPolicy(
        remainingTicketsRef.current,
        sample.index,
        sample.name,
        policy,
      );
      remainingTicketsRef.current = nextRemaining;
      recordsCountRef.current = round;

      setRemainingTickets(nextRemaining);
      setRecords((prev) => [
        {
          round,
          name: sample.name,
          slotNumber: outcome.slotNumber,
          ticketCountAtDraw: sample.count,
          totalTicketsAtDraw: sample.totalTickets,
          probabilityAtDraw: sample.probability,
        },
        ...prev,
      ]);

      const updatedSlots = slotsRef.current.map((slot) =>
        slot.id === outcome.slotId
          ? { ...slot, outcome, revealedOrder: round }
          : slot,
      );

      if (isFixedBoard) {
        slotsRef.current = updatedSlots;
        setSlots(updatedSlots);
        return;
      }

      const anySealedLeft = updatedSlots.some((slot) => slot.outcome === null);
      if (!anySealedLeft && nextRemaining.length > 0) {
        sessionCounterRef.current += 1;
        const dealtSlots = createSealedSlots(
          targetSlotCount,
          `weighted-${sessionCounterRef.current}`,
        );
        slotsRef.current = dealtSlots;
        setSlots(dealtSlots);
      } else {
        slotsRef.current = updatedSlots;
        setSlots(updatedSlots);
      }
    },
    [isFixedBoard, policy, targetSlotCount],
  );

  const cancelDraw = useCallback((outcome: RevealOutcome) => {
    pendingMapRef.current.delete(outcome.id);
  }, []);

  const controller: DrawGameController = useMemo(
    () => ({
      slots,
      remainingCount: remainingDrawCount,
      totalPoolCount:
        policy === "remove-person"
          ? initialSummary.length
          : initialTickets.length,
      canDraw: remainingTickets.length > 0 && slots.length > 0,
      isReady: true,
      poolUnitLabel:
        policy === "remove-person"
          ? "남은 후보"
          : policy === "remove-ticket"
            ? "남은 응모권"
            : "전체 응모권",
      primaryActionLabel: "랜덤 제비 뽑기",
      prepareDraw,
      commitDraw,
      cancelDraw,
      reset: resetSession,
    }),
    [
      cancelDraw,
      commitDraw,
      initialSummary.length,
      initialTickets.length,
      policy,
      prepareDraw,
      remainingDrawCount,
      remainingTickets.length,
      resetSession,
      slots,
    ],
  );

  return {
    controller,
    initialSummary,
    remainingSummary,
    remainingTickets,
    records,
    resetSession,
  };
}
