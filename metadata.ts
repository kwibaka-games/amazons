import type { GameMetadata } from '../../protocol/protocol.js';

export const AMAZONS_GAME: GameMetadata = {
  id: 'amazons',
  name: '亚马逊棋',
  version: '0.1.0',
  protocol: 1,
  minPlayers: 2,
  maxPlayers: 2,
  description: '10×10 亚马逊棋：移动后射箭，棋子与障碍物占据格子。',
  author: 'kwibaka',
  spectatorChat: true,
};
