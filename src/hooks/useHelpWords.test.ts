import { describe, expect, it } from 'vitest';
import type { GameState, Tile } from '../game';
import { getHelpSignature } from './useHelpWords';

const tile = (id: string, letter: Tile['letter'], points: number): Tile => ({ id, letter, points });

function gameWithPendingAt(row: number, column: number): GameState {
  const pending = tile('C-0', 'C', 3);
  const rack = row === 1 ? [tile('C-0', 'C', 3)] : [];
  return {
    players: [
      { id: 1, score: 0, rack },
      { id: 2, score: 0, rack: [tile('D-0', 'D', 2)] },
    ],
    currentPlayerIndex: 0,
    tileBag: [],
    placedTiles:
      row === 1
        ? [{ row: 7, column: 7, tile: tile('A-0', 'A', 1) }]
        : [
            { row: 7, column: 7, tile: tile('A-0', 'A', 1) },
            { row, column, tile: pending },
          ],
    pendingTileIds: row === 1 ? [] : [pending.id],
    consecutiveScorelessTurns: 0,
    gameOver: null,
  };
}

describe('getHelpSignature', () => {
  it('does not change rack-only inputs when a rack tile is placed as pending', () => {
    expect(getHelpSignature(gameWithPendingAt(1, 1))).toBe(
      getHelpSignature(gameWithPendingAt(2, 2))
    );
  });

  it('changes when fixed board tiles change', () => {
    const game = gameWithPendingAt(2, 2);
    const changed = {
      ...game,
      placedTiles: [...game.placedTiles, { row: 8, column: 8, tile: tile('E-0', 'E', 1) }],
    };

    expect(getHelpSignature(game)).not.toBe(getHelpSignature(changed));
  });
});
