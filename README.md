# amazons

亚马逊棋 / Amazon chess for
[kwibaka-boardgame-platform](https://github.com/kwibaka-games/boardgame-platform).

- 10×10 board; rows 1–10 from top to bottom, columns A–K with I skipped.
- Pieces and arrows occupy cells.
- Black starts at A4, D1, G1, K4; white at A7, D10, G10, K7.
- A turn is a queen-like move followed by a queen-like arrow shot from the new
  square. A move with no possible arrow is illegal.
- The current player always sees legal move/arrow points; no hint toggle.
- A player with no legal turn loses.

See the host [game interface](https://github.com/kwibaka-games/boardgame-platform/blob/main/docs/en/interfaces.md).

## Layout

```text
types.ts / game.ts / metadata.ts / worker.ts
web/amazons.js
```

## License

AGPL-3.0-only. See `LICENSE`.
