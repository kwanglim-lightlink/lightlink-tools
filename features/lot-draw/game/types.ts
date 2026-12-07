export type RevealTone = "winner" | "neutral" | "miss";

export type DramaSpeed = "fast" | "normal" | "dramatic";

/**
 * Pure presentation payload returned by any business draw engine.
 * The reveal game never inspects weights, duplicates, or business rules;
 * it only stages and animates whatever RevealOutcome the engine hands it.
 */
export type RevealOutcome = {
  id: string;
  slotId: string;
  slotNumber: number;
  title: string;
  subtitle?: string;
  badge?: string;
  footer?: string;
  tone: RevealTone;
};

/**
 * A single envelope/lot slot displayed on the game table.
 */
export type GameSlot = {
  id: string;
  number: number;
  sealedLabel: string;
  outcome: RevealOutcome | null;
  revealedOrder: number | null;
};

/**
 * Domain-agnostic contract between any draw engine (weighted raffle,
 * classic 당첨/꽝 deck, custom items, etc.) and the Spotlight 3D Reveal Game.
 */
export type DrawGameController = {
  slots: readonly GameSlot[];
  /** Number of remaining draws possible in the underlying pool. */
  remainingCount: number;
  /** Total capacity/size of the current draw pool. */
  totalPoolCount: number;
  /** True when at least one more draw can be performed. */
  canDraw: boolean;
  /** True while the initial client-side shuffle/state is ready. */
  isReady: boolean;
  /** Optional unit label for remaining pool indicator (e.g. "남은 응모권", "남은 제비"). */
  poolUnitLabel?: string;
  /** Label for the primary random draw button. */
  primaryActionLabel?: string;
  /**
   * Resolves the next outcome for the chosen sealed slot (or a random sealed
   * slot when slotId is omitted) WITHOUT publishing it to the visible board
   * yet, so the spotlight 3D flip stays spoiler-free.
   */
  prepareDraw: (slotId?: string) => RevealOutcome | null;
  /**
   * Commits a previously prepared outcome at the exact moment the 3D envelope
   * reveals its face, updating board state, history, and remaining pool.
   */
  commitDraw: (outcome: RevealOutcome) => void;
  /** Optional hook if the player cancels a spotlight before reveal completes. */
  cancelDraw?: (outcome: RevealOutcome) => void;
  /** Optional batch reveal for engines that support revealing all slots at once. */
  revealAll?: () => void;
  /** Resets/reshuffles the current draw session. */
  reset: () => void;
};
