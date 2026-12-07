"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DrawGameController, GameSlot, RevealOutcome } from "../game/types";
import {
  createCustomTickets,
  createPresetTickets,
  secureRandomInt,
} from "../lib/random";
import type { LotTicket } from "../types";

function createPlaceholderTickets(count: number): LotTicket[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `deck-init-${index + 1}`,
    number: index + 1,
    label: "",
    isWinner: false,
    revealed: false,
    revealedOrder: null,
  }));
}

function ticketToOutcome(
  ticket: LotTicket,
  isCustomMode: boolean,
  order: number,
): RevealOutcome {
  return {
    id: `${ticket.id}-reveal-${order}`,
    slotId: ticket.id,
    slotNumber: ticket.number,
    title: ticket.label,
    badge: isCustomMode
      ? `#${order} 공개`
      : ticket.isWinner
        ? "당첨!"
        : "다음 기회에",
    footer: isCustomMode
      ? "공개 완료"
      : ticket.isWinner
        ? "축하합니다!"
        : "다음 기회에",
    tone: isCustomMode ? "neutral" : ticket.isWinner ? "winner" : "miss",
  };
}

export function useTicketDeckEngine() {
  const [tickets, setTickets] = useState<LotTicket[]>(() =>
    createPlaceholderTickets(6),
  );
  const [activeIsCustom, setActiveIsCustom] = useState(false);
  const [isReady, setIsReady] = useState(false);

  const deckCounterRef = useRef(0);
  const ticketsRef = useRef<LotTicket[]>(tickets);
  const activeIsCustomRef = useRef<boolean>(activeIsCustom);
  const lastConfigRef = useRef<
    | { mode: "preset"; total: number; winners: number; winLabel: string; loseLabel: string }
    | { mode: "custom"; items: string[] }
  >({
    mode: "preset",
    total: 6,
    winners: 1,
    winLabel: "당첨",
    loseLabel: "꽝",
  });

  ticketsRef.current = tickets;
  activeIsCustomRef.current = activeIsCustom;

  const dealPreset = useCallback(
    (total: number, winners: number, winLabel: string, loseLabel: string) => {
      deckCounterRef.current += 1;
      const next = createPresetTickets(
        total,
        winners,
        winLabel,
        loseLabel,
        `deck-${deckCounterRef.current}`,
      );
      lastConfigRef.current = {
        mode: "preset",
        total,
        winners,
        winLabel,
        loseLabel,
      };
      ticketsRef.current = next;
      activeIsCustomRef.current = false;
      setTickets(next);
      setActiveIsCustom(false);
      setIsReady(true);
    },
    [],
  );

  const dealCustom = useCallback((items: string[]) => {
    deckCounterRef.current += 1;
    const next = createCustomTickets(items, `deck-${deckCounterRef.current}`);
    lastConfigRef.current = { mode: "custom", items: [...items] };
    ticketsRef.current = next;
    activeIsCustomRef.current = true;
    setTickets(next);
    setActiveIsCustom(true);
    setIsReady(true);
  }, []);

  const reset = useCallback(() => {
    const cfg = lastConfigRef.current;
    if (cfg.mode === "custom") {
      dealCustom(cfg.items);
    } else {
      dealPreset(cfg.total, cfg.winners, cfg.winLabel, cfg.loseLabel);
    }
  }, [dealCustom, dealPreset]);

  useEffect(() => {
    dealPreset(6, 1, "당첨", "꽝");
  }, [dealPreset]);

  const prepareDraw = useCallback(
    (requestedSlotId?: string): RevealOutcome | null => {
      if (!isReady) return null;
      const current = ticketsRef.current;
      const unrevealed = current.filter((ticket) => !ticket.revealed);
      if (unrevealed.length === 0) return null;

      const target = requestedSlotId
        ? unrevealed.find((ticket) => ticket.id === requestedSlotId) ?? null
        : unrevealed[secureRandomInt(unrevealed.length)];

      if (!target) return null;

      const nextOrder = current.length - unrevealed.length + 1;
      return ticketToOutcome(target, activeIsCustomRef.current, nextOrder);
    },
    [isReady],
  );

  const commitDraw = useCallback((outcome: RevealOutcome) => {
    const current = ticketsRef.current;
    const target = current.find((ticket) => ticket.id === outcome.slotId);
    if (!target || target.revealed) return;

    const revealedCount = current.filter((ticket) => ticket.revealed).length;
    const nextOrder = revealedCount + 1;
    const updated = current.map((ticket) =>
      ticket.id === outcome.slotId
        ? { ...ticket, revealed: true, revealedOrder: nextOrder }
        : ticket,
    );
    ticketsRef.current = updated;
    setTickets(updated);
  }, []);

  const revealAll = useCallback(() => {
    if (!isReady) return;
    const current = ticketsRef.current;
    let order = current.filter((ticket) => ticket.revealed).length;
    const updated = current.map((ticket) => {
      if (ticket.revealed) return ticket;
      order += 1;
      return { ...ticket, revealed: true, revealedOrder: order };
    });
    ticketsRef.current = updated;
    setTickets(updated);
  }, [isReady]);

  const slots: GameSlot[] = useMemo(
    () =>
      tickets.map((ticket) => ({
        id: ticket.id,
        number: ticket.number,
        sealedLabel: `제비 ${ticket.number}`,
        outcome: ticket.revealed
          ? ticketToOutcome(ticket, activeIsCustom, ticket.revealedOrder ?? 1)
          : null,
        revealedOrder: ticket.revealedOrder,
      })),
    [activeIsCustom, tickets],
  );

  const remainingCount = useMemo(
    () => tickets.filter((ticket) => !ticket.revealed).length,
    [tickets],
  );

  const controller: DrawGameController = useMemo(
    () => ({
      slots,
      remainingCount,
      totalPoolCount: tickets.length,
      canDraw: isReady && remainingCount > 0,
      isReady,
      poolUnitLabel: "남은 제비",
      primaryActionLabel: "랜덤 1개 뽑기",
      prepareDraw,
      commitDraw,
      revealAll,
      reset,
    }),
    [
      commitDraw,
      isReady,
      prepareDraw,
      remainingCount,
      reset,
      revealAll,
      slots,
      tickets.length,
    ],
  );

  return {
    controller,
    tickets,
    activeIsCustom,
    dealPreset,
    dealCustom,
  };
}
