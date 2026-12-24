export const pageSizes = [10, 25, 50, 100] as const;
export type Directory = "adventures" | "campaigns";
export type Paging = {
  view: Directory;
  page: number;
  size: number;
  total: number;
};
export type AdventureRow = {
  id: string;
  title: string;
  creator: string;
  created_at: string | null;
  updated: string;
  scenes: number;
  revision: number;
  archived: boolean;
};
export type CampaignRow = {
  roomId: string;
  observedSeq: string;
  epoch: string;
  title: string;
  version: string;
  phase: "active" | "paused" | "lobby";
  players: number;
  created_at: string;
  last_action: string | null;
};
