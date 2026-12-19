// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameState, Tile } from '../game';
import type { RackWordSearchResult } from '../scrabbleRules';
import { getHelpSignature, getHelpTiles, getRackSignature, useHelpWords } from './useHelpWords';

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

const emptyResult: RackWordSearchResult = {
  matches: [],
  totalMatches: 0,
  bingoCount: 0,
};

class MockWorker {
  static instances: MockWorker[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  postMessage = vi.fn();
  terminate = vi.fn();

  constructor() {
    MockWorker.instances.push(this);
  }
}

beforeEach(() => {
  MockWorker.instances = [];
  vi.stubGlobal('Worker', MockWorker);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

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

  it('ignores pending blank assignments in rack and help signatures', () => {
    const pendingBlank = tile('blank-pending', 'blank', 0);
    const unassigned = {
      ...gameWithPendingAt(7, 8),
      players: [
        { id: 1, score: 0, rack: [] },
        { id: 2, score: 0, rack: [] },
      ],
      placedTiles: [
        { row: 7, column: 7, tile: tile('A-0', 'A', 1) },
        { row: 6, column: 6, tile: pendingBlank },
      ],
      pendingTileIds: [pendingBlank.id],
    };
    const assigned = {
      ...unassigned,
      placedTiles: [
        unassigned.placedTiles[0],
        { row: 6, column: 6, tile: pendingBlank, assignedLetter: 'Z' as const },
      ],
    };

    expect(getRackSignature(unassigned)).toBe(getRackSignature(assigned));
    expect(getHelpSignature(unassigned)).toBe(getHelpSignature(assigned));
  });

  it('uses assigned letters for pending blank search tiles', () => {
    const pendingBlank = tile('blank-pending', 'blank', 0);
    const game = {
      ...gameWithPendingAt(7, 8),
      players: [
        { id: 1, score: 0, rack: [] },
        { id: 2, score: 0, rack: [] },
      ],
      placedTiles: [
        { row: 7, column: 7, tile: tile('A-0', 'A', 1) },
        { row: 6, column: 6, tile: pendingBlank, assignedLetter: 'Z' as const },
      ],
      pendingTileIds: [pendingBlank.id],
    };

    expect(getHelpTiles(game).rackTiles).toContainEqual({
      id: 'blank-pending',
      letter: 'Z',
      points: 0,
    });
  });
});

describe('useHelpWords', () => {
  it('returns rack words and caches rack-only results', () => {
    const game = gameWithPendingAt(7, 8);
    const { result } = renderHook(() => useHelpWords(game));

    act(() => result.current.openRackOnly());

    expect(result.current.results).not.toBeNull();
    expect(result.current.includeBoardTiles).toBe(false);
  });

  it('calculates board words in a worker and caches the result', () => {
    const game = gameWithPendingAt(7, 8);
    const { result } = renderHook(() => useHelpWords(game));

    act(() => result.current.includeBoard());

    expect(result.current.isLoading).toBe(true);
    const worker = MockWorker.instances[0];
    act(() =>
      worker.onmessage?.({
        data: { requestId: 1, rack: emptyResult, board: emptyResult },
      } as MessageEvent)
    );

    expect(result.current.isLoading).toBe(false);
    expect(result.current.includeBoardTiles).toBe(true);

    act(() => result.current.includeBoard());
    expect(MockWorker.instances).toHaveLength(1);
  });

  it('reuses board results after pending-turn edits', () => {
    const initialGame = gameWithPendingAt(7, 8);
    const movedGame = {
      ...initialGame,
      placedTiles: initialGame.placedTiles.map((placement) =>
        placement.tile.id === 'C-0' ? { ...placement, row: 8, column: 8 } : placement
      ),
    };
    const { result, rerender } = renderHook(({ game }: { game: GameState }) => useHelpWords(game), {
      initialProps: { game: initialGame },
    });

    act(() => result.current.includeBoard());
    act(() =>
      MockWorker.instances[0].onmessage?.({
        data: { requestId: 1, rack: emptyResult, board: emptyResult },
      } as MessageEvent)
    );

    rerender({ game: movedGame });
    act(() => result.current.includeBoard());

    expect(MockWorker.instances).toHaveLength(1);
  });

  it('recalculates board words after genuine rack or fixed-board changes', () => {
    const initialGame = gameWithPendingAt(7, 8);
    const changedRack = {
      ...initialGame,
      players: [{ id: 1, score: 0, rack: [tile('D-0', 'D', 2)] }, initialGame.players[1]],
    };
    const { result, rerender } = renderHook(({ game }: { game: GameState }) => useHelpWords(game), {
      initialProps: { game: initialGame },
    });

    act(() => result.current.includeBoard());
    act(() =>
      MockWorker.instances[0].onmessage?.({
        data: { requestId: 1, rack: emptyResult, board: emptyResult },
      } as MessageEvent)
    );

    rerender({ game: changedRack });
    act(() => result.current.includeBoard());

    expect(MockWorker.instances).toHaveLength(1);
    expect(MockWorker.instances[0].postMessage).toHaveBeenCalledTimes(2);
  });

  it('uses rack results when no fixed board tiles remain', () => {
    const game = {
      ...gameWithPendingAt(1, 1),
      placedTiles: [],
      pendingTileIds: [],
    };
    const { result } = renderHook(() => useHelpWords(game));

    act(() => result.current.includeBoard());

    expect(result.current.includeBoardTiles).toBe(true);
    expect(result.current.results).not.toBeNull();
    expect(MockWorker.instances).toHaveLength(0);
  });

  it('handles worker message failures', () => {
    const game = gameWithPendingAt(7, 8);
    const { result } = renderHook(() => useHelpWords(game));

    act(() => result.current.includeBoard());
    const worker = MockWorker.instances[0];
    act(() => worker.onmessageerror?.());

    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBe('Board word search could not finish. Please try again.');
  });

  it('handles worker errors', () => {
    const game = gameWithPendingAt(7, 8);
    const { result } = renderHook(() => useHelpWords(game));

    act(() => result.current.includeBoard());
    const worker = MockWorker.instances[0];
    act(() => worker.onerror?.(new ErrorEvent('error')));

    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBe('Board word search could not finish. Please try again.');
  });

  it('ignores stale worker messages', () => {
    const game = gameWithPendingAt(7, 8);
    const { result } = renderHook(() => useHelpWords(game));

    act(() => result.current.includeBoard());
    const worker = MockWorker.instances[0];
    act(() =>
      worker.onmessage?.({
        data: { requestId: 999, rack: emptyResult, board: emptyResult },
      } as MessageEvent)
    );

    expect(result.current.isLoading).toBe(true);
  });

  it('handles worker postMessage failures', () => {
    const game = gameWithPendingAt(7, 8);
    const { result } = renderHook(() => useHelpWords(game));

    act(() => result.current.includeBoard());
    const worker = MockWorker.instances[0];
    worker.postMessage.mockImplementation(() => {
      throw new Error('post failed');
    });
    act(() => result.current.includeBoard());

    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBe('Board word search could not finish. Please try again.');
  });

  it('closes and clears active help state', () => {
    const game = gameWithPendingAt(7, 8);
    const { result } = renderHook(() => useHelpWords(game));

    act(() => result.current.openRackOnly());
    act(() => result.current.close());

    expect(result.current.results).toBeNull();
    expect(result.current.includeBoardTiles).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('does nothing for null games', () => {
    const { result } = renderHook(() => useHelpWords(null));

    act(() => {
      result.current.openRackOnly();
      result.current.includeBoard();
    });

    expect(result.current.results).toBeNull();
  });
});
