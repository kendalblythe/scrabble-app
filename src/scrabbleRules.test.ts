import { describe, expect, it } from 'vitest';
import {
  assignBlankTile,
  createNewGame,
  type GameState,
  isGameState,
  placeTileOnBoard,
  type TileLetter,
} from './game';
import {
  evaluatePendingTurn,
  findBoardAndRackWords,
  findOpeningRackWords,
  findRackWords,
  submitTurn,
} from './scrabbleRules';

type FixedTile = {
  letter: Exclude<TileLetter, 'blank'>;
  row: number;
  column: number;
};

function gameWithTiles(rackLetters: TileLetter[], fixedTiles: FixedTile[] = []): GameState {
  const game = createNewGame(2);
  const availableTiles = [...game.players.flatMap(({ rack }) => rack), ...game.tileBag];
  const takeTile = (letter: TileLetter) => {
    const tileIndex = availableTiles.findIndex((tile) => tile.letter === letter);
    if (tileIndex < 0) {
      throw new Error(`No ${letter} tile is available for the test game.`);
    }

    return availableTiles.splice(tileIndex, 1)[0];
  };
  const rackTiles = rackLetters.map(takeTile);
  const placedTiles = fixedTiles.map(({ letter, row, column }) => ({
    row,
    column,
    tile: takeTile(letter),
  }));
  const currentRack = [...rackTiles, ...availableTiles.splice(0, 7 - rackTiles.length)];
  const nextRack = availableTiles.splice(0, 7);

  return {
    ...game,
    players: [
      { ...game.players[0], rack: currentRack },
      { ...game.players[1], rack: nextRack },
    ],
    tileBag: availableTiles,
    placedTiles,
    pendingTileIds: [],
  };
}

function placeLetters(
  game: GameState,
  letters: TileLetter[],
  row: number,
  startingColumn: number
): GameState {
  let nextGame = game;
  for (const [index, letter] of letters.entries()) {
    const tile = nextGame.players[nextGame.currentPlayerIndex].rack.find(
      (rackTile) => rackTile.letter === letter
    );
    if (!tile) {
      throw new Error(`The test rack does not contain a ${letter} tile.`);
    }

    const placedGame = placeTileOnBoard(nextGame, tile.id, row, startingColumn + index);
    if (!placedGame) {
      throw new Error(`Could not place the ${letter} test tile.`);
    }

    nextGame = placedGame;
  }

  return nextGame;
}

describe('evaluatePendingTurn', () => {
  it('requires a legal opening word through the center and scores the center double word', () => {
    const game = gameWithTiles(['C', 'A', 'T']);
    const validPlay = placeLetters(game, ['C', 'A', 'T'], 7, 6);
    const offCenterPlay = placeLetters(game, ['C', 'A', 'T'], 0, 0);

    expect(evaluatePendingTurn(validPlay)).toEqual({ words: ['cat'], score: 10 });
    expect(evaluatePendingTurn(offCenterPlay)).toBeNull();
    expect(
      evaluatePendingTurn(placeLetters(gameWithTiles(['Q', 'Z']), ['Q', 'Z'], 7, 7))
    ).toBeNull();
  });

  it('accepts words from word list that are absent from the previous general dictionary', () => {
    const game = gameWithTiles(['A', 'A']);
    const validPlay = placeLetters(game, ['A', 'A'], 7, 7);

    expect(evaluatePendingTurn(validPlay)).toEqual({ words: ['aa'], score: 4 });
  });

  it('rejects gaps and disconnected plays', () => {
    const game = gameWithTiles(['A', 'T']);
    const firstPlacement = placeTileOnBoard(game, game.players[0].rack[0].id, 7, 6);
    if (!firstPlacement) {
      throw new Error('Could not place the first gap-test tile.');
    }
    const gap = placeTileOnBoard(firstPlacement, game.players[0].rack[1].id, 7, 8);
    const disconnectedGame = gameWithTiles(['T'], [{ letter: 'A', row: 7, column: 7 }]);
    const disconnectedTile = disconnectedGame.players[0].rack.find(({ letter }) => letter === 'T');
    if (!disconnectedTile) {
      throw new Error('The disconnected test rack does not contain a T tile.');
    }
    const disconnected = placeTileOnBoard(disconnectedGame, disconnectedTile.id, 0, 0);

    if (!gap || !disconnected) {
      throw new Error('Could not construct the invalid test plays.');
    }

    expect(evaluatePendingTurn(gap)).toBeNull();
    expect(evaluatePendingTurn(disconnected)).toBeNull();
  });

  it('validates and scores every word formed by a cross play', () => {
    const game = gameWithTiles(
      ['T'],
      [
        { letter: 'A', row: 7, column: 2 },
        { letter: 'A', row: 6, column: 3 },
      ]
    );
    const tile = game.players[0].rack.find(({ letter }) => letter === 'T');
    if (!tile) {
      throw new Error('The test rack does not contain a T tile.');
    }
    const play = placeTileOnBoard(game, tile.id, 7, 3);

    if (!play) {
      throw new Error('Could not construct the cross play.');
    }

    expect(evaluatePendingTurn(play)).toEqual({ words: ['at', 'at'], score: 6 });
  });

  it('rejects a play when any cross word is absent from the dictionary', () => {
    const game = gameWithTiles(
      ['T'],
      [
        { letter: 'A', row: 7, column: 2 },
        { letter: 'Q', row: 6, column: 3 },
        { letter: 'Z', row: 8, column: 3 },
      ]
    );
    const tile = game.players[0].rack.find(({ letter }) => letter === 'T');
    if (!tile) {
      throw new Error('The test rack does not contain a T tile.');
    }
    const play = placeTileOnBoard(game, tile.id, 7, 3);

    if (!play) {
      throw new Error('Could not construct the invalid cross play.');
    }

    expect(evaluatePendingTurn(play)).toBeNull();
  });

  it('rejects abbreviation-only cross words', () => {
    const game = gameWithTiles(
      ['F'],
      [
        { letter: 'R', row: 7, column: 6 },
        { letter: 'A', row: 7, column: 7 },
        { letter: 'W', row: 7, column: 8 },
      ]
    );
    const tile = game.players[0].rack.find(({ letter }) => letter === 'F');
    if (!tile) {
      throw new Error('The test rack does not contain an F tile.');
    }
    const play = placeTileOnBoard(game, tile.id, 6, 6);

    if (!play) {
      throw new Error('Could not construct the FR cross word.');
    }

    expect(evaluatePendingTurn(play)).toBeNull();
  });

  it('applies a triple-word premium to the new word', () => {
    const game = gameWithTiles(
      ['S'],
      [
        { letter: 'A', row: 0, column: 1 },
        { letter: 'T', row: 0, column: 2 },
      ]
    );
    const tile = game.players[0].rack.find(({ letter }) => letter === 'S');
    if (!tile) {
      throw new Error('The test rack does not contain an S tile.');
    }
    const play = placeTileOnBoard(game, tile.id, 0, 0);

    if (!play) {
      throw new Error('Could not construct the triple-word play.');
    }

    expect(evaluatePendingTurn(play)).toEqual({ words: ['sat'], score: 9 });
  });

  it('scores a blank as zero and awards the seven-tile bonus', () => {
    const blankGame = placeLetters(gameWithTiles(['C', 'blank', 'T']), ['C', 'blank', 'T'], 7, 6);
    const blank = blankGame.placedTiles.find(({ tile }) => tile.letter === 'blank');
    if (!blank) {
      throw new Error('The test play does not contain a blank tile.');
    }
    const assignedBlank = assignBlankTile(blankGame, blank.tile.id, 'A');

    if (!assignedBlank) {
      throw new Error('Could not assign the blank test tile.');
    }

    expect(evaluatePendingTurn(assignedBlank)).toEqual({ words: ['cat'], score: 8 });

    const bingo = placeLetters(
      gameWithTiles(['J', 'U', 'M', 'P', 'I', 'N', 'G']),
      ['J', 'U', 'M', 'P', 'I', 'N', 'G'],
      7,
      4
    );
    expect(evaluatePendingTurn(bingo)).toEqual({ words: ['jumping'], score: 88 });
  });
});

describe('findRackWords', () => {
  it('includes the 50-point bingo bonus for seven-letter words', () => {
    const result = findRackWords([
      { id: 'J-0', letter: 'J', points: 8 },
      { id: 'U-0', letter: 'U', points: 1 },
      { id: 'M-0', letter: 'M', points: 3 },
      { id: 'P-0', letter: 'P', points: 3 },
      { id: 'I-0', letter: 'I', points: 1 },
      { id: 'N-0', letter: 'N', points: 1 },
      { id: 'G-0', letter: 'G', points: 2 },
    ]);

    expect(result.matches).toContainEqual({
      word: 'jumping',
      points: 69,
      blankLetterIndices: [],
    });
  });

  it('limits results to the top 20, ordered by length, points, and alphabetically', () => {
    const result = findRackWords([
      { id: 'A-0', letter: 'A', points: 1 },
      { id: 'E-0', letter: 'E', points: 1 },
      { id: 'R-0', letter: 'R', points: 1 },
      { id: 'S-0', letter: 'S', points: 1 },
      { id: 'T-0', letter: 'T', points: 1 },
      { id: 'L-0', letter: 'L', points: 1 },
      { id: 'N-0', letter: 'N', points: 1 },
    ]);

    expect(result.totalMatches).toBeGreaterThan(20);
    expect(result.matches).toHaveLength(20);
    for (let index = 1; index < result.matches.length; index += 1) {
      const previous = result.matches[index - 1];
      const current = result.matches[index];
      const isOrdered =
        previous.word.length > current.word.length ||
        (previous.word.length === current.word.length &&
          (previous.points > current.points ||
            (previous.points === current.points && previous.word <= current.word)));

      expect(isOrdered).toBe(true);
    }
  });

  it('uses blank tiles as wildcards and counts them as zero points', () => {
    const result = findRackWords([
      { id: 'C-0', letter: 'C', points: 3 },
      { id: 'A-0', letter: 'A', points: 1 },
      { id: 'T-0', letter: 'T', points: 1 },
      { id: 'blank-0', letter: 'blank', points: 0 },
    ]);

    expect(result.matches).toContainEqual({
      word: 'cats',
      points: 5,
      blankLetterIndices: [3],
    });
  });

  it('identifies an assigned blank as the letter it represents', () => {
    const result = findRackWords([
      { id: 'blank-0', letter: 'C', points: 0 },
      { id: 'A-0', letter: 'A', points: 1 },
      { id: 'T-0', letter: 'T', points: 1 },
    ]);

    expect(result.matches).toContainEqual({
      word: 'cat',
      points: 2,
      blankLetterIndices: [0],
    });
  });
});

describe('findOpeningRackWords', () => {
  it('doubles words on the center star without a double-letter bonus for shorter words', () => {
    const result = findOpeningRackWords([
      { id: 'C-0', letter: 'C', points: 3 },
      { id: 'A-0', letter: 'A', points: 1 },
      { id: 'T-0', letter: 'T', points: 1 },
      { id: 'S-0', letter: 'S', points: 1 },
    ]);

    expect(result.matches).toContainEqual(
      expect.objectContaining({
        word: 'cats',
        points: 12,
      })
    );
  });

  it('applies a reachable double-letter bonus to words of five or more letters', () => {
    const result = findOpeningRackWords([
      { id: 'Q-0', letter: 'Q', points: 10 },
      { id: 'U-0', letter: 'U', points: 1 },
      { id: 'I-0', letter: 'I', points: 1 },
      { id: 'T-0', letter: 'T', points: 1 },
      { id: 'S-0', letter: 'S', points: 1 },
    ]);

    expect(result.matches).toContainEqual(
      expect.objectContaining({
        word: 'quits',
        points: 48,
      })
    );
  });

  it('preserves the bingo bonus after applying opening premiums', () => {
    const result = findOpeningRackWords([
      { id: 'J-0', letter: 'J', points: 8 },
      { id: 'U-0', letter: 'U', points: 1 },
      { id: 'M-0', letter: 'M', points: 3 },
      { id: 'P-0', letter: 'P', points: 3 },
      { id: 'I-0', letter: 'I', points: 1 },
      { id: 'N-0', letter: 'N', points: 1 },
      { id: 'G-0', letter: 'G', points: 2 },
    ]);

    expect(result.matches).toContainEqual(
      expect.objectContaining({
        word: 'jumping',
        points: 104,
      })
    );
  });
});

describe('findBoardAndRackWords', () => {
  it('finds a rack word connected only by perpendicular board crossings', () => {
    const boardTiles = [
      { row: 7, column: 3, tile: { id: 'H-1', letter: 'H' as const, points: 4 } },
      { row: 7, column: 4, tile: { id: 'U-2', letter: 'U' as const, points: 1 } },
      { row: 7, column: 5, tile: { id: 'M-1', letter: 'M' as const, points: 3 } },
      { row: 7, column: 6, tile: { id: 'U-3', letter: 'U' as const, points: 1 } },
      { row: 7, column: 7, tile: { id: 'S-2', letter: 'S' as const, points: 1 } },
      { row: 2, column: 3, tile: { id: 'S-0', letter: 'S' as const, points: 1 } },
      { row: 3, column: 3, tile: { id: 'K-0', letter: 'K' as const, points: 5 } },
      { row: 4, column: 3, tile: { id: 'E-8', letter: 'E' as const, points: 1 } },
      { row: 5, column: 3, tile: { id: 'I-7', letter: 'I' as const, points: 1 } },
      { row: 6, column: 3, tile: { id: 'G-0', letter: 'G' as const, points: 2 } },
      { row: 0, column: 7, tile: { id: 'R-0', letter: 'R' as const, points: 1 } },
      { row: 1, column: 7, tile: { id: 'E-0', letter: 'E' as const, points: 1 } },
      { row: 3, column: 7, tile: { id: 'V-0', letter: 'V' as const, points: 4 } },
      { row: 4, column: 7, tile: { id: 'I-3', letter: 'I' as const, points: 1 } },
      { row: 5, column: 7, tile: { id: 'R-3', letter: 'R' as const, points: 1 } },
      { row: 2, column: 7, tile: { id: 'O-7', letter: 'O' as const, points: 1 } },
      {
        row: 6,
        column: 7,
        tile: { id: 'blank-1', letter: 'blank' as const, points: 0 },
        assignedLetter: 'U' as const,
      },
      { row: 0, column: 2, tile: { id: 'P-1', letter: 'P' as const, points: 3 } },
      { row: 0, column: 3, tile: { id: 'A-3', letter: 'A' as const, points: 1 } },
      { row: 0, column: 4, tile: { id: 'S-3', letter: 'S' as const, points: 1 } },
      { row: 0, column: 5, tile: { id: 'T-0', letter: 'T' as const, points: 1 } },
      { row: 0, column: 6, tile: { id: 'O-0', letter: 'O' as const, points: 1 } },
      { row: 0, column: 8, tile: { id: 'A-1', letter: 'A' as const, points: 1 } },
      { row: 0, column: 9, tile: { id: 'L-3', letter: 'L' as const, points: 1 } },
      {
        row: 1,
        column: 6,
        tile: { id: 'blank-0', letter: 'blank' as const, points: 0 },
        assignedLetter: 'F' as const,
      },
      { row: 1, column: 8, tile: { id: 'N-1', letter: 'N' as const, points: 1 } },
      { row: 1, column: 10, tile: { id: 'G-2', letter: 'G' as const, points: 2 } },
      { row: 1, column: 9, tile: { id: 'A-5', letter: 'A' as const, points: 1 } },
      { row: 1, column: 11, tile: { id: 'L-0', letter: 'L' as const, points: 1 } },
      { row: 1, column: 12, tile: { id: 'E-1', letter: 'E' as const, points: 1 } },
      { row: 1, column: 13, tile: { id: 'D-1', letter: 'D' as const, points: 2 } },
    ];
    const result = findBoardAndRackWords(boardTiles, [
      { id: 'U-1', letter: 'U' as const, points: 1 },
      { id: 'I-0', letter: 'I' as const, points: 1 },
      { id: 'O-5', letter: 'O' as const, points: 1 },
      { id: 'J-0', letter: 'J' as const, points: 8 },
      { id: 'H-0', letter: 'H' as const, points: 4 },
      { id: 'E-3', letter: 'E' as const, points: 1 },
      { id: 'X-0', letter: 'X' as const, points: 8 },
    ]);
    expect(result.matches).toContainEqual(
      expect.objectContaining({
        word: 'hex',
        points: 47,
      })
    );
  }, 15_000);
  it('includes letter premiums for newly placed rack tiles', () => {
    const result = findBoardAndRackWords(
      [
        { row: 7, column: 1, tile: { id: 'C-0', letter: 'C', points: 3 } },
        { row: 7, column: 2, tile: { id: 'A-0', letter: 'A', points: 1 } },
      ],
      [{ id: 'T-0', letter: 'T', points: 1 }]
    );

    expect(result.matches).toContainEqual(
      expect.objectContaining({
        word: 'cat',
        points: 6,
      })
    );
  });

  it('adds valid crossing-word scores to the main-word score', () => {
    const result = findBoardAndRackWords(
      [
        { row: 7, column: 6, tile: { id: 'C-0', letter: 'C', points: 3 } },
        { row: 7, column: 7, tile: { id: 'A-0', letter: 'A', points: 1 } },
        { row: 6, column: 8, tile: { id: 'A-1', letter: 'A', points: 1 } },
      ],
      [{ id: 'T-0', letter: 'T', points: 1 }]
    );

    expect(result.matches).toContainEqual(
      expect.objectContaining({
        word: 'cat',
        points: 7,
      })
    );
  });

  it('does not assemble a word across incompatible board coordinates', () => {
    const boardTiles = [
      { row: 5, column: 9, tile: { id: 'X-0', letter: 'X' as const, points: 8 } },
      { row: 7, column: 0, tile: { id: 'E-0', letter: 'E' as const, points: 1 } },
      { row: 7, column: 1, tile: { id: 'R-0', letter: 'R' as const, points: 1 } },
      { row: 7, column: 4, tile: { id: 'A-0', letter: 'A' as const, points: 1 } },
      { row: 7, column: 8, tile: { id: 'N-0', letter: 'N' as const, points: 1 } },
      { row: 7, column: 10, tile: { id: 'A-1', letter: 'A' as const, points: 1 } },
      { row: 7, column: 11, tile: { id: 'E-1', letter: 'E' as const, points: 1 } },
      { row: 5, column: 8, tile: { id: 'N-1', letter: 'N' as const, points: 1 } },
      { row: 5, column: 10, tile: { id: 'T-0', letter: 'T' as const, points: 1 } },
    ];
    const rack = [
      { id: 'I-0', letter: 'I' as const, points: 1 },
      { id: 'U-0', letter: 'U' as const, points: 1 },
      { id: 'F-0', letter: 'F' as const, points: 4 },
      { id: 'O-0', letter: 'O' as const, points: 1 },
      { id: 'N-0', letter: 'N' as const, points: 1 },
      { id: 'U-1', letter: 'U' as const, points: 1 },
      { id: 'D-0', letter: 'D' as const, points: 2 },
    ];

    const result = findBoardAndRackWords(boardTiles, rack);
    expect(result.matches.some(({ word }) => word === 'exemplification')).toBe(false);
  }, 15_000);

  it('finds dictionary words that combine existing board tiles with rack tiles', () => {
    const result = findBoardAndRackWords(
      [
        { row: 7, column: 6, tile: { id: 'C-0', letter: 'C', points: 3 } },
        { row: 7, column: 7, tile: { id: 'A-0', letter: 'A', points: 1 } },
        { row: 7, column: 8, tile: { id: 'T-0', letter: 'T', points: 1 } },
      ],
      [{ id: 'S-0', letter: 'S', points: 1 }]
    );

    expect(result.matches).toContainEqual(
      expect.objectContaining({
        word: 'cats',
        points: 6,
        blankLetterIndices: [],
        boardLetterIndices: [0, 1, 2],
      })
    );
  });
});

describe('submitTurn', () => {
  it('awards the word score, refills the rack, and advances to the next player', () => {
    const game = {
      ...placeLetters(gameWithTiles(['C', 'A', 'T']), ['C', 'A', 'T'], 7, 6),
      consecutiveScorelessTurns: 4,
    };
    const nextGame = submitTurn(game);

    expect(nextGame?.players[0].score).toBe(10);
    expect(nextGame?.players[0].rack).toHaveLength(7);
    expect(nextGame?.currentPlayerIndex).toBe(1);
    expect(nextGame?.pendingTileIds).toEqual([]);
    expect(nextGame?.consecutiveScorelessTurns).toBe(0);
    expect(submitTurn({ ...game, pendingTileIds: [] })).toBeNull();
  });

  it('counts a zero-point play as scoreless', () => {
    const game = gameWithTiles(['blank', 'blank']);
    const blanks = game.players[0].rack.filter(({ letter }) => letter === 'blank');
    if (blanks.length !== 2) {
      throw new Error('The test rack does not contain two blank tiles.');
    }

    const firstPlacement = placeTileOnBoard(game, blanks[0].id, 7, 7);
    if (!firstPlacement) {
      throw new Error('Could not place the first blank test tile.');
    }
    const secondPlacement = placeTileOnBoard(firstPlacement, blanks[1].id, 7, 8);
    if (!secondPlacement) {
      throw new Error('Could not place the second blank test tile.');
    }
    const firstAssignment = assignBlankTile(secondPlacement, blanks[0].id, 'A');
    if (!firstAssignment) {
      throw new Error('Could not assign the first blank test tile.');
    }
    const assignedGame = assignBlankTile(firstAssignment, blanks[1].id, 'T');
    if (!assignedGame) {
      throw new Error('Could not assign the second blank test tile.');
    }

    const nextGame = submitTurn(assignedGame);

    expect(nextGame?.players[0].score).toBe(0);
    expect(nextGame?.consecutiveScorelessTurns).toBe(1);
  });

  it('awards opponents remaining tile points to the player who goes out', () => {
    const game = createNewGame(2);
    const availableTiles = [...game.players.flatMap(({ rack }) => rack), ...game.tileBag];
    const takeTile = (letter: TileLetter) => {
      const tileIndex = availableTiles.findIndex((tile) => tile.letter === letter);
      if (tileIndex < 0) {
        throw new Error(`No ${letter} tile is available for the test game.`);
      }

      return availableTiles.splice(tileIndex, 1)[0];
    };
    const wordLetters: TileLetter[] = ['C', 'A', 'T'];
    const currentRack = wordLetters.map(takeTile);
    const nextRack = availableTiles.splice(0, 7);
    const connectingTileIndex = availableTiles.findIndex((tile) => tile.letter === 'S');
    if (connectingTileIndex < 0) {
      throw new Error('No S tile is available to connect the test play to the board.');
    }
    const connectingTile = availableTiles.splice(connectingTileIndex, 1)[0];
    const connectingSquare = { row: 7, column: 9 };
    const fixedSquares = [
      { row: 6, column: 9 },
      ...Array.from({ length: 6 }, (_, row) =>
        Array.from({ length: 15 }, (_, column) => ({ row, column }))
      )
        .flat()
        .filter(({ row, column }) => row > 0 || column >= 2),
    ];
    if (fixedSquares.length !== availableTiles.length) {
      throw new Error('Could not construct enough isolated board squares for the test game.');
    }

    const readyGame: GameState = {
      ...game,
      players: [
        { ...game.players[0], score: 12, rack: currentRack },
        { ...game.players[1], score: 5, rack: nextRack },
      ],
      placedTiles: [
        { ...connectingSquare, tile: connectingTile },
        ...availableTiles.map((tile, index) => ({
          ...fixedSquares[index],
          tile,
          ...(tile.letter === 'blank' ? { assignedLetter: 'A' as const } : {}),
        })),
      ],
      tileBag: [],
    };
    const opponentRackPoints = nextRack.reduce((total, tile) => total + tile.points, 0);

    expect(isGameState(readyGame)).toBe(true);
    const placedGame = placeLetters(readyGame, ['C', 'A', 'T'], 7, 6);
    expect(evaluatePendingTurn(placedGame)).toEqual({ words: ['cats'], score: 12 });
    const endedGame = submitTurn(placedGame);

    expect(endedGame?.gameOver).toEqual({ reason: 'went-out' });
    expect(endedGame?.players.map(({ score }) => score)).toEqual([
      24 + opponentRackPoints,
      5 - opponentRackPoints,
    ]);
    expect(endedGame?.players[0].rack).toEqual([]);
    expect(endedGame && isGameState(endedGame)).toBe(true);
  });
});
