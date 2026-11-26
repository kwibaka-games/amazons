export type AmazonsColor = 'black' | 'white';
export type AmazonsCell = AmazonsColor | 'arrow' | null;
export type AmazonsPhase = 'waiting' | 'move' | 'arrow' | 'finished';

export interface AmazonsPlayerView {
  userId: string;
  name: string;
  seat: number;
  color: AmazonsColor;
}

export interface AmazonsResult {
  winners: string[];
  reason: 'no_moves' | 'resign';
  board: AmazonsCell[];
}

export interface AmazonsView {
  schema: 'amazons-v1';
  status: 'waiting' | 'playing' | 'finished';
  phase: AmazonsPhase;
  board: AmazonsCell[];
  size: number;
  players: AmazonsPlayerView[];
  you: { userId: string; color: AmazonsColor } | null;
  turn: AmazonsColor | null;
  selected: number | null;
  moveTargets?: number[];
  shotTargets?: number[];
  lastMove?: { from: number; to: number; arrow?: number };
  result?: AmazonsResult;
}

export type AmazonsAction =
  | { type: 'select'; index: number }
  | { type: 'move'; to: number }
  | { type: 'shoot'; index: number }
  | { type: 'resign' };
