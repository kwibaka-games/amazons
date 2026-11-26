import type { GameToPlatform, PlatformToGame, Seat } from '../../protocol/protocol.js';
import { AMAZONS_GAME } from './metadata.js';
import type {
  AmazonsAction,
  AmazonsCell,
  AmazonsColor,
  AmazonsPhase,
  AmazonsResult,
  AmazonsView,
} from './types.js';

const SIZE = 10;
const DIRECTIONS: readonly [number, number][] = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];

interface Match {
  id: string;
  seats: Seat[];
  board: AmazonsCell[];
  colors: Record<AmazonsColor, string>;
  turn: AmazonsColor;
  status: 'waiting' | 'playing' | 'finished';
  phase: AmazonsPhase;
  selected: number | null;
  movedFrom: number | null;
  lastMove: { from: number; to: number; arrow?: number } | null;
  seq: number;
  ready: Set<string>;
  result: AmazonsResult | null;
  started: boolean;
}

export function opposite(color: AmazonsColor): AmazonsColor {
  return color === 'black' ? 'white' : 'black';
}

export function initialBoard(): AmazonsCell[] {
  const board: AmazonsCell[] = Array<AmazonsCell>(SIZE * SIZE).fill(null);
  // Rows are 1..10 from top to bottom; columns A-K skip I.
  for (const index of [3 * SIZE + 0, 0 * SIZE + 3, 0 * SIZE + 6, 3 * SIZE + 9]) {
    board[index] = 'black'; // A4, D1, G1, K4
  }
  for (const index of [6 * SIZE + 0, 9 * SIZE + 3, 9 * SIZE + 6, 6 * SIZE + 9]) {
    board[index] = 'white'; // A7, D10, G10, K7
  }
  return board;
}

export function queenTargets(
  board: AmazonsCell[],
  from: number,
): number[] {
  const row = Math.floor(from / SIZE);
  const col = from % SIZE;
  const targets: number[] = [];
  for (const [dr, dc] of DIRECTIONS) {
    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r < SIZE && c >= 0 && c < SIZE) {
      const index = r * SIZE + c;
      if (board[index] !== null) break;
      targets.push(index);
      r += dr;
      c += dc;
    }
  }
  return targets;
}

export function hasAnyLegalTurn(board: AmazonsCell[], color: AmazonsColor): boolean {
  for (let from = 0; from < board.length; from += 1) {
    if (board[from] !== color) continue;
    const moves = queenTargets(board, from);
    for (const to of moves) {
      const afterMove = [...board];
      afterMove[from] = null;
      afterMove[to] = color;
      if (queenTargets(afterMove, to).length > 0) return true;
    }
  }
  return false;
}

export class AmazonsMatch {
  private readonly matches = new Map<string, Match>();

  constructor(private readonly send: (message: GameToPlatform) => void) {}

  getMetadata(): typeof AMAZONS_GAME {
    return AMAZONS_GAME;
  }

  handle(message: PlatformToGame): void {
    switch (message.t) {
      case 'match.create':
        this.create(message.matchId, message.seats);
        return;
      case 'player.ready':
        this.ready(message.matchId, message.playerId);
        return;
      case 'action':
        this.action(message.matchId, message.playerId, message.action);
        return;
      case 'player.connection':
        if (message.connected) this.sendViewToPlayer(message.matchId, message.playerId);
        return;
      case 'match.abort':
        this.matches.delete(message.matchId);
        return;
      default:
        return;
    }
  }

  private create(matchId: string, seats: Seat[]): void {
    if (seats.length !== 2) {
      this.send({
        v: 1,
        t: 'error',
        matchId,
        code: 'E_PLAYERS',
        message: '亚马逊棋需要正好 2 名玩家',
      });
      return;
    }
    const colors: Record<AmazonsColor, string> = {
      black: seats[0]!.userId,
      white: seats[1]!.userId,
    };
    const match: Match = {
      id: matchId,
      seats,
      board: initialBoard(),
      colors,
      turn: 'black',
      status: 'waiting',
      phase: 'waiting',
      selected: null,
      movedFrom: null,
      lastMove: null,
      seq: 1,
      ready: new Set(),
      result: null,
      started: false,
    };
    this.matches.set(matchId, match);
    this.sendViews(match);
  }

  private ready(matchId: string, playerId: string): void {
    const match = this.matches.get(matchId);
    if (!match || match.started) return;
    if (!match.seats.some((seat) => seat.userId === playerId)) return;
    match.ready.add(playerId);
    if (!match.seats.every((seat) => match.ready.has(seat.userId))) return;
    match.started = true;
    match.status = 'playing';
    match.phase = 'move';
    this.send({ v: 1, t: 'match.started', matchId });
    this.sendViews(match);
  }

  private action(matchId: string, playerId: string, action: unknown): void {
    const match = this.matches.get(matchId);
    if (!match || match.status !== 'playing' || !action || typeof action !== 'object') return;
    const color = this.colorOf(match, playerId);
    if (!color) return;
    const type = (action as { type?: unknown }).type;
    if (type === 'resign') {
      match.seq += 1;
      this.finish(match, {
        winners: [match.colors[opposite(color)]],
        reason: 'resign',
        board: [...match.board],
      });
      return;
    }
    if (match.turn !== color) {
      this.error(matchId, playerId, 'E_TURN', '还没轮到你');
      return;
    }
    if (type === 'select') this.select(match, playerId, color, action as { index?: unknown });
    else if (type === 'move') this.move(match, playerId, color, action as { to?: unknown });
    else if (type === 'shoot') this.shoot(match, playerId, color, action as { index?: unknown });
    else this.error(matchId, playerId, 'E_ILLEGAL', '未知动作');
  }

  private select(
    match: Match,
    playerId: string,
    color: AmazonsColor,
    action: { index?: unknown },
  ): void {
    if (match.phase !== 'move') {
      this.error(match.id, playerId, 'E_PHASE', '现在不能选择棋子');
      return;
    }
    const index = Number(action.index);
    if (!Number.isInteger(index) || match.board[index] !== color) {
      this.error(match.id, playerId, 'E_ILLEGAL', '只能选择自己的棋子');
      return;
    }
    match.selected = index;
    match.seq += 1;
    this.sendViews(match);
  }

  private move(
    match: Match,
    playerId: string,
    color: AmazonsColor,
    action: { to?: unknown },
  ): void {
    if (match.phase !== 'move' || match.selected === null) {
      this.error(match.id, playerId, 'E_PHASE', '请先选择棋子');
      return;
    }
    const from = match.selected;
    const to = Number(action.to);
    if (!queenTargets(match.board, from).includes(to)) {
      this.error(match.id, playerId, 'E_ILLEGAL', '这个位置无法到达');
      return;
    }
    const afterMove = [...match.board];
    afterMove[from] = null;
    afterMove[to] = color;
    if (queenTargets(afterMove, to).length === 0) {
      this.error(match.id, playerId, 'E_ILLEGAL', '移动后没有可以射箭的位置');
      return;
    }
    match.movedFrom = from;
    match.board = afterMove;
    match.selected = to;
    match.phase = 'arrow';
    match.seq += 1;
    this.sendViews(match);
  }

  private shoot(
    match: Match,
    playerId: string,
    color: AmazonsColor,
    action: { index?: unknown },
  ): void {
    if (match.phase !== 'arrow' || match.selected === null) {
      this.error(match.id, playerId, 'E_PHASE', '先移动棋子');
      return;
    }
    const arrow = Number(action.index);
    if (!queenTargets(match.board, match.selected).includes(arrow)) {
      this.error(match.id, playerId, 'E_ILLEGAL', '这个位置无法射箭');
      return;
    }
    const moved = match.selected;
    match.board[arrow] = 'arrow';
    match.lastMove = {
      from: match.movedFrom ?? moved,
      to: moved,
      arrow,
    };
    match.movedFrom = null;
    match.selected = null;
    match.phase = 'move';
    match.turn = opposite(color);
    match.seq += 1;
    if (!hasAnyLegalTurn(match.board, match.turn)) {
      this.finish(match, {
        winners: [match.colors[color]],
        reason: 'no_moves',
        board: [...match.board],
      });
      return;
    }
    this.sendViews(match);
  }

  private finish(match: Match, result: AmazonsResult): void {
    match.status = 'finished';
    match.phase = 'finished';
    match.selected = null;
    match.result = result;
    this.sendViews(match);
    this.send({ v: 1, t: 'result', matchId: match.id, result });
  }

  private colorOf(match: Match, userId: string): AmazonsColor | null {
    if (match.colors.black === userId) return 'black';
    if (match.colors.white === userId) return 'white';
    return null;
  }

  private viewFor(match: Match, userId: string | null): AmazonsView {
    const color = userId ? this.colorOf(match, userId) : null;
    const ownSelected = color && match.selected !== null && match.board[match.selected] === color;
    const moveTargets =
      ownSelected && match.phase === 'move' && match.selected !== null
        ? queenTargets(match.board, match.selected)
        : undefined;
    const shotTargets =
      ownSelected && match.phase === 'arrow' && match.selected !== null
        ? queenTargets(match.board, match.selected)
        : undefined;
    return {
      schema: 'amazons-v1',
      status: match.status,
      phase: match.phase,
      board: [...match.board],
      size: SIZE,
      players: match.seats.map((seat) => ({
        userId: seat.userId,
        name: seat.name,
        seat: seat.seat,
        color: this.colorOf(match, seat.userId)!,
      })),
      you: userId ? { userId, color: this.colorOf(match, userId)! } : null,
      turn: match.status === 'playing' ? match.turn : null,
      selected: ownSelected ? match.selected : null,
      ...(moveTargets ? { moveTargets } : {}),
      ...(shotTargets ? { shotTargets } : {}),
      ...(match.lastMove ? { lastMove: match.lastMove } : {}),
      ...(match.result ? { result: match.result } : {}),
    };
  }

  private sendViews(match: Match): void {
    for (const seat of match.seats) {
      this.send({
        v: 1,
        t: 'view',
        matchId: match.id,
        to: `player:${seat.userId}`,
        seq: match.seq,
        view: this.viewFor(match, seat.userId),
        actions: [],
      });
    }
    this.send({
      v: 1,
      t: 'view',
      matchId: match.id,
      to: 'spectator',
      seq: match.seq,
      view: this.viewFor(match, null),
      actions: [],
    });
  }

  private sendViewToPlayer(matchId: string, playerId: string): void {
    const match = this.matches.get(matchId);
    if (!match || !this.colorOf(match, playerId)) return;
    this.send({
      v: 1,
      t: 'view',
      matchId,
      to: `player:${playerId}`,
      seq: match.seq,
      view: this.viewFor(match, playerId),
      actions: [],
    });
  }

  private error(matchId: string, playerId: string, code: string, message: string): void {
    this.send({ v: 1, t: 'error', matchId, playerId, code, message });
  }
}
