export type DrawMode = "tickets" | "names" | "order";

export type TicketSourceMode = "preset" | "custom";

export type LotTicket = {
  id: string;
  number: number;
  label: string;
  isWinner: boolean;
  revealed: boolean;
  revealedOrder: number | null;
};

export type NameDrawRecord = {
  round: number;
  winners: string[];
};

export type OrderEntry = {
  id: string;
  rank: number;
  name: string;
  revealed: boolean;
};
