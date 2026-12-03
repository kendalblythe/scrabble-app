import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  assignBlankTile,
  createNewGame,
  exchangeRackTiles,
  isGameState,
  movePendingTileOnBoard,
  normalizeGameState,
  passTurn,
  placeTileOnBoard,
  reorderRackTile,
  returnAllPendingTilesToRack,
  returnPendingTileToRack,
  shuffleCurrentRack,
  TILE_DISTRIBUTION,
} from './game';

afterEach(() => vi.restoreAllMocks());

describe('createNewGame', () => {
  it.each([
    { playerCount: 2 as const, expectedBagSize: 86 },
    { playerCount: 3 as const, expectedBagSize: 79 },
    { playerCount: 4 as const, expectedBagSize: 72 },
  ])('deals seven tiles to each of $playerCount players', ({ playerCount, expectedBagSize }) => {
    const game = createNewGame(playerCount);

    expect(game.players).toHaveLength(playerCount);
    expect(game.players.map(({ rack }) => rack)).toHaveLength(playerCount);
    expect(game.players.every(({ rack }) => rack.length === 7)).toBe(true);
    expect(game.tileBag).toHaveLength(expectedBagSize);
    expect(game.currentPlayerIndex).toBe(0);
    expect(game.players.every(({ score }) => score === 0)).toBe(true);
  });

  it('shuffles the tile bag before dealing', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.5);

    createNewGame(2);

    expect(random).toHaveBeenCalled();
    expect(random).toHaveBeenCalledTimes(
      TILE_DISTRIBUTION.reduce((total, tile) => total + tile.count, 0) - 1
    );
  });
});

describe('placeTileOnBoard', () => {
  it('moves a tile from the current rack into an empty board square', () => {
    const game = createNewGame(2);
    const tile = game.players[game.currentPlayerIndex].rack[0];
    const nextGame = placeTileOnBoard(game, tile.id, 7, 7);

    expect(nextGame?.players[game.currentPlayerIndex].rack).not.toContainEqual(tile);
    expect(nextGame?.placedTiles).toContainEqual({ row: 7, column: 7, tile });
    expect(nextGame?.pendingTileIds).toContain(tile.id);
    expect(game.players[game.currentPlayerIndex].rack).toContainEqual(tile);
  });

  it('does not place a tile in an occupied or out-of-range square', () => {
    const game = createNewGame(2);
    const firstTile = game.players[game.currentPlayerIndex].rack[0];
    const secondTile = game.players[game.currentPlayerIndex].rack[1];
    const gameWithPlacement = placeTileOnBoard(game, firstTile.id, 7, 7);

    expect(gameWithPlacement).not.toBeNull();
    if (!gameWithPlacement) {
      throw new Error('Expected the tile to be placed.');
    }

    expect(placeTileOnBoard(gameWithPlacement, secondTile.id, 7, 7)).toBeNull();
    expect(placeTileOnBoard(game, firstTile.id, 15, 7)).toBeNull();
  });
});

describe('assignBlankTile', () => {
  it('allows changing a pending blank while keeping its zero-point tile identity', () => {
    const game = createNewGame(2);
    const blank = { id: 'blank-0', letter: 'blank' as const, points: 0 };
    const replacement = game.players[0].rack[0];
    if (!replacement) {
      throw new Error('The test rack is empty.');
    }
    const swapTile = (tile: (typeof game.players)[number]['rack'][number]) =>
      tile.id === blank.id ? replacement : tile.id === replacement.id ? blank : tile;
    const gameWithBlank = {
      ...game,
      players: game.players.map((player) => ({ ...player, rack: player.rack.map(swapTile) })),
      tileBag: game.tileBag.map(swapTile),
    };

    const placedGame = placeTileOnBoard(gameWithBlank, blank.id, 7, 7);
    if (!placedGame) {
      throw new Error('Could not place the blank test tile.');
    }
    const assignedGame = assignBlankTile(placedGame, blank.id, 'A');
    if (!assignedGame) {
      throw new Error('Could not assign the blank test tile.');
    }

    expect(assignedGame.placedTiles[0]).toMatchObject({
      tile: { id: blank.id, letter: 'blank', points: 0 },
      assignedLetter: 'A',
    });
    const reassignedGame = assignBlankTile(assignedGame, blank.id, 'B');

    expect(reassignedGame?.placedTiles[0]).toMatchObject({
      tile: { id: blank.id, letter: 'blank', points: 0 },
      assignedLetter: 'B',
    });
    expect(assignBlankTile({ ...assignedGame, pendingTileIds: [] }, blank.id, 'B')).toBeNull();
  });
});

describe('movePendingTileOnBoard', () => {
  it('moves a pending tile to an empty square and rejects locked or occupied tiles', () => {
    const game = createNewGame(2);
    const [movableTile, rackTile] = game.players[game.currentPlayerIndex].rack;
    const withPendingTile = placeTileOnBoard(game, movableTile.id, 7, 7);
    if (!withPendingTile) {
      throw new Error('Expected the tile to be placed.');
    }

    const withFixedTile = {
      ...withPendingTile,
      placedTiles: [
        ...withPendingTile.placedTiles,
        { row: 7, column: 8, tile: withPendingTile.tileBag[0] },
      ],
      tileBag: withPendingTile.tileBag.slice(1),
      pendingTileIds: [movableTile.id],
    };

    const movedGame = movePendingTileOnBoard(withFixedTile, movableTile.id, 6, 7);

    expect(movedGame?.placedTiles).toContainEqual({
      row: 6,
      column: 7,
      tile: movableTile,
    });
    expect(movePendingTileOnBoard(withFixedTile, movableTile.id, 7, 8)).toBeNull();
    expect(movePendingTileOnBoard(withFixedTile, rackTile.id, 5, 5)).toBeNull();
    expect(movePendingTileOnBoard(withFixedTile, movableTile.id, 7, 7)).toBeNull();
  });
});

describe('returnPendingTileToRack', () => {
  it('returns a pending tile at the requested rack position and unlocks it', () => {
    const game = createNewGame(2);
    const [tile, targetTile] = game.players[game.currentPlayerIndex].rack;
    const withPendingTile = placeTileOnBoard(game, tile.id, 7, 7);
    if (!withPendingTile) {
      throw new Error('Expected the tile to be placed.');
    }

    const returnedGame = returnPendingTileToRack(withPendingTile, tile.id, targetTile.id, true);

    expect(returnedGame?.players[game.currentPlayerIndex].rack.slice(0, 2)).toEqual([
      targetTile,
      tile,
    ]);
    expect(returnedGame?.placedTiles).toEqual([]);
    expect(returnedGame?.pendingTileIds).toEqual([]);
    expect(returnPendingTileToRack(withPendingTile, 'missing-tile', null, false)).toBeNull();
  });
});

describe('returnAllPendingTilesToRack', () => {
  it('returns all current-turn tiles while leaving previous turns on the board', () => {
    const game = createNewGame(2);
    const [firstPendingTile, secondPendingTile, ...remainingRack] = game.players[0].rack;
    const fixedTile = game.tileBag[0];
    const gameWithFixedTile = {
      ...game,
      tileBag: game.tileBag.slice(1),
      placedTiles: [{ row: 6, column: 6, tile: fixedTile }],
    };
    const firstPlacement = placeTileOnBoard(gameWithFixedTile, firstPendingTile.id, 7, 7);
    if (!firstPlacement) {
      throw new Error('Could not place the first pending test tile.');
    }
    const secondPlacement = placeTileOnBoard(firstPlacement, secondPendingTile.id, 7, 8);
    if (!secondPlacement) {
      throw new Error('Could not place the second pending test tile.');
    }

    const returnedGame = returnAllPendingTilesToRack(secondPlacement);

    expect(returnedGame?.players[0].rack).toEqual([
      ...remainingRack,
      firstPendingTile,
      secondPendingTile,
    ]);
    expect(returnedGame?.placedTiles).toEqual([{ row: 6, column: 6, tile: fixedTile }]);
    expect(returnedGame?.pendingTileIds).toEqual([]);
    expect(returnAllPendingTilesToRack(game)).toBeNull();
  });
});

describe('normalizeGameState', () => {
  it('marks tiles from an older saved game as pending', () => {
    const game = createNewGame(2);
    const tile = game.players[0].rack[0];
    const placedGame = placeTileOnBoard(game, tile.id, 7, 7);
    if (!placedGame) {
      throw new Error('Expected the tile to be placed.');
    }

    const { pendingTileIds: _pendingTileIds, ...legacyGame } = placedGame;

    expect(normalizeGameState(legacyGame)?.pendingTileIds).toEqual([tile.id]);
  });

  it('defaults endgame fields when restoring an older saved game', () => {
    const {
      consecutiveScorelessTurns: _scorelessTurns,
      gameOver: _gameOver,
      ...legacyGame
    } = createNewGame(2);

    expect(normalizeGameState(legacyGame)).toMatchObject({
      consecutiveScorelessTurns: 0,
      gameOver: null,
    });
  });
});

describe('isGameState', () => {
  it('rejects negative scores until the game has ended', () => {
    const game = createNewGame(2);
    const gameWithNegativeScore = {
      ...game,
      players: game.players.map((player, index) =>
        index === 0 ? { ...player, score: -1 } : player
      ),
    };

    expect(isGameState(gameWithNegativeScore)).toBe(false);
  });

  it('rejects duplicate tile ids across the game', () => {
    const game = createNewGame(2);
    const firstRackTile = game.players[0].rack[0];
    const gameWithDuplicateId = {
      ...game,
      tileBag: [...game.tileBag.slice(1), firstRackTile],
    };

    expect(isGameState(gameWithDuplicateId)).toBe(false);
  });
});

describe('reorderRackTile', () => {
  it('moves a tile after the target tile without mutating the original rack', () => {
    const game = createNewGame(2);
    const originalRack = game.players[game.currentPlayerIndex].rack;
    const tileIds = originalRack.map(({ id }) => id);
    const updatedGame = reorderRackTile(game, tileIds[0], tileIds[2], true);

    expect(updatedGame?.players[game.currentPlayerIndex].rack.map(({ id }) => id)).toEqual([
      tileIds[1],
      tileIds[2],
      tileIds[0],
      ...tileIds.slice(3),
    ]);
    expect(game.players[game.currentPlayerIndex].rack).toBe(originalRack);
  });

  it('appends a tile when no target is provided and ignores invalid or unchanged moves', () => {
    const game = createNewGame(2);
    const tileIds = game.players[game.currentPlayerIndex].rack.map(({ id }) => id);
    const updatedGame = reorderRackTile(game, tileIds[0], null, false);

    expect(updatedGame?.players[game.currentPlayerIndex].rack.map(({ id }) => id)).toEqual([
      ...tileIds.slice(1),
      tileIds[0],
    ]);
    expect(reorderRackTile(game, tileIds[0], tileIds[1], false)).toBeNull();
    expect(reorderRackTile(game, 'missing-tile', null, false)).toBeNull();
  });
});

describe('shuffleCurrentRack', () => {
  it('shuffles only the current player rack without changing tile identity', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const game = createNewGame(2);
    const currentRack = game.players[game.currentPlayerIndex].rack;
    const shuffledGame = shuffleCurrentRack(game);

    expect(shuffledGame).not.toBeNull();
    if (!shuffledGame) {
      throw new Error('Expected the current rack to be shuffled.');
    }

    const shuffledRack = shuffledGame.players[game.currentPlayerIndex].rack;
    expect(shuffledRack.map(({ id }) => id)).not.toEqual(currentRack.map(({ id }) => id));
    expect(shuffledRack).toHaveLength(currentRack.length);
    expect(shuffledRack.map(({ id }) => id).sort()).toEqual(currentRack.map(({ id }) => id).sort());
    expect(shuffledGame.players[1]).toEqual(game.players[1]);
    expect(shuffledGame.currentPlayerIndex).toBe(game.currentPlayerIndex);
    expect(game.players[game.currentPlayerIndex].rack).toBe(currentRack);
    expect(isGameState(shuffledGame)).toBe(true);
  });

  it('changes the order when a random shuffle leaves a two-tile rack unchanged', () => {
    const game = createNewGame(2);
    const currentRack = game.players[0].rack.slice(0, 2);
    const gameWithTwoTiles = {
      ...game,
      players: game.players.map((player, index) =>
        index === 0 ? { ...player, rack: currentRack } : player
      ),
      tileBag: [...game.tileBag, ...game.players[0].rack.slice(2)],
    };
    vi.spyOn(Math, 'random').mockReturnValue(0.5);

    const shuffledGame = shuffleCurrentRack(gameWithTwoTiles);

    expect(shuffledGame?.players[0].rack.map(({ id }) => id)).toEqual([
      currentRack[1].id,
      currentRack[0].id,
    ]);
    expect(isGameState(gameWithTwoTiles)).toBe(true);
    expect(isGameState(shuffledGame)).toBe(true);
  });

  it('does not shuffle a one-tile rack or an ended game', () => {
    const game = createNewGame(2);
    const gameWithOneTile = {
      ...game,
      players: game.players.map((player, index) =>
        index === 0 ? { ...player, rack: player.rack.slice(0, 1) } : player
      ),
      tileBag: [...game.tileBag, ...game.players[0].rack.slice(1)],
    };

    expect(isGameState(gameWithOneTile)).toBe(true);
    expect(shuffleCurrentRack(gameWithOneTile)).toBeNull();
    expect(shuffleCurrentRack({ ...game, gameOver: { reason: 'scoreless-turns' } })).toBeNull();
  });
});

describe('exchangeRackTiles', () => {
  it('draws replacements before returning selected tiles and advances the turn', () => {
    const game = createNewGame(2);
    const currentPlayer = game.players[game.currentPlayerIndex];
    const selectedTiles = currentPlayer.rack.slice(0, 2);
    const remainingRack = currentPlayer.rack.slice(2);
    const drawnTiles = game.tileBag.slice(0, selectedTiles.length);
    const exchangeResult = exchangeRackTiles(
      game,
      selectedTiles.map(({ id }) => id)
    );

    expect(exchangeResult).not.toBeNull();
    if (!exchangeResult) {
      throw new Error('Expected the rack exchange to succeed.');
    }

    expect(exchangeResult.players[0].rack).toEqual([...remainingRack, ...drawnTiles]);
    expect(exchangeResult.tileBag).toHaveLength(game.tileBag.length);
    expect(exchangeResult.tileBag.map(({ id }) => id)).toEqual(
      expect.arrayContaining(selectedTiles.map(({ id }) => id))
    );
    expect(exchangeResult.currentPlayerIndex).toBe(1);
    expect(exchangeResult.consecutiveScorelessTurns).toBe(1);
    expect(game.players[0].rack).toEqual(currentPlayer.rack);
    expect(game.currentPlayerIndex).toBe(0);
    expect(isGameState(exchangeResult)).toBe(true);
  });

  it('rejects empty, duplicate, unavailable, pending, or underfilled exchanges', () => {
    const game = createNewGame(2);
    const selectedTileId = game.players[0].rack[0].id;

    expect(exchangeRackTiles(game, [])).toBeNull();
    expect(exchangeRackTiles(game, [selectedTileId, selectedTileId])).toBeNull();
    expect(exchangeRackTiles(game, ['missing-tile'])).toBeNull();
    expect(
      exchangeRackTiles({ ...game, tileBag: game.tileBag.slice(0, 6) }, [selectedTileId])
    ).toBeNull();
    expect(
      exchangeRackTiles({ ...game, pendingTileIds: [selectedTileId] }, [selectedTileId])
    ).toBeNull();
  });

  it('ends after six consecutive scoreless turns and deducts remaining rack points', () => {
    const game = createNewGame(2);
    const rackPoints = game.players.map((player) =>
      player.rack.reduce((total, tile) => total + tile.points, 0)
    );
    const nextGame = {
      ...game,
      players: game.players.map((player, index) => ({
        ...player,
        score: index === 0 ? 100 : 0,
      })),
      consecutiveScorelessTurns: 5,
    };

    const endedGame = passTurn(nextGame);
    if (!endedGame) {
      throw new Error('Expected the final pass to end the game.');
    }

    expect(endedGame.gameOver).toEqual({ reason: 'scoreless-turns' });
    expect(endedGame.players.map(({ score }) => score)).toEqual([
      100 - rackPoints[0],
      -rackPoints[1],
    ]);
    expect(endedGame.currentPlayerIndex).toBe(1);
    expect(isGameState(endedGame)).toBe(true);
    expect(passTurn(endedGame)).toBeNull();
  });

  it('rejects passing with pending tiles', () => {
    const game = createNewGame(2);
    const nextGame = passTurn({
      ...game,
      pendingTileIds: [game.players[0].rack[0].id],
    });

    expect(nextGame).toBeNull();
  });

  it('prevents further turn actions after the game ends', () => {
    const game = createNewGame(2);
    const endedGame = passTurn({ ...game, consecutiveScorelessTurns: 5 });
    if (!endedGame) {
      throw new Error('Expected the final pass to end the game.');
    }

    expect(endedGame.gameOver).toEqual({ reason: 'scoreless-turns' });
    expect(placeTileOnBoard(endedGame, endedGame.players[0].rack[0].id, 7, 7)).toBeNull();
    expect(exchangeRackTiles(endedGame, [endedGame.players[0].rack[0].id])).toBeNull();
  });
});
