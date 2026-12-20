export type PrizeTier = 1 | 2 | 3;

export type PrizeCounts = Record<PrizeTier, number>;

export type Participant = {
  id: string;
  name: string;
  /** 동명이인을 구분하려고 명단에 적은 값. 없으면 빈 문자열. */
  note: string;
  tickets: number;
};

export type Ticket = {
  id: string;
  participantId: string;
};

export type Winner = {
  participantId: string;
  tier: PrizeTier;
};

export type DrawPhase = "idle" | "busy" | "revealed" | "finale" | "error";

export type StageOrientation = "landscape" | "portrait";

export type DrawSettings = {
  eventTitle: string;
  brandLine: string;
  counts: PrizeCounts;
  maxTicketsPerPerson: number;
  orientation: StageOrientation;
  soundEnabled: boolean;
  ambientMotion: boolean;
  startFullscreen: boolean;
};
