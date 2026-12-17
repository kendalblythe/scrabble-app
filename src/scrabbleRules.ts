import { BOARD_SQUARES } from './components/Board/board';
import wordList from './dictionary/word-list.txt?raw';
import {
  type BoardLetter,
  endGame,
  type GameState,
  type PlacedTile,
  RACK_SIZE,
  SCORELESS_TURN_LIMIT,
  type Tile,
} from './game';

type Direction = 'horizontal' | 'vertical';

type WordRun = {
  direction: Direction;
  placements: PlacedTile[];
};

export type TurnResult = {
  words: string[];
  score: number;
};

export type RackWordMatch = {
  word: string;
  points: number;
  blankLetterIndices: number[];
  boardLetterIndices?: number[];
  boardBlankLetterIndices?: number[];
};

export type RackWordSearchResult = {
  matches: RackWordMatch[];
  totalMatches: number;
  bingoCount: number;
};

const dictionary = new Set(wordList.trim().split(/\s+/));
const MAX_RACK_WORD_RESULTS = 20;
const BINGO_BONUS = 50;
const premiumSquares = new Map(
  BOARD_SQUARES.filter(({ bonus }) => bonus !== undefined).map(({ row, column, bonus }) => [
    `${row}-${column}`,
    bonus,
  ])
);

export function findRackWords(rack: Tile[]): RackWordSearchResult {
  const rackLetterCounts = new Uint8Array(26);
  const rackLetterPoints = new Uint8Array(26);
  const assignedBlankCounts = new Uint8Array(26);
  let blankCount = 0;
  for (const tile of rack) {
    if (tile.letter === 'blank') {
      blankCount += 1;
      continue;
    }

    const letterIndex = tile.letter.charCodeAt(0) - 65;
    if (tile.points === 0) {
      assignedBlankCounts[letterIndex] += 1;
    } else {
      rackLetterCounts[letterIndex] += 1;
      rackLetterPoints[letterIndex] = tile.points;
    }
  }

  const matches: RackWordMatch[] = [];
  let bingoCount = 0;
  for (const word of dictionary) {
    if (word.length > rack.length) {
      continue;
    }

    const usedLetterCounts = new Uint8Array(26);
    const usedAssignedBlankCounts = new Uint8Array(26);
    const blankLetterIndices: number[] = [];
    let blanksNeeded = 0;
    let points = 0;
    let matchesRack = true;
    for (const [letterIndexInWord, letter] of [...word].entries()) {
      const letterIndex = letter.charCodeAt(0) - 97;
      if (letterIndex < 0 || letterIndex >= 26) {
        matchesRack = false;
        break;
      }

      if (usedLetterCounts[letterIndex] < rackLetterCounts[letterIndex]) {
        usedLetterCounts[letterIndex] += 1;
        points += rackLetterPoints[letterIndex];
      } else if (usedAssignedBlankCounts[letterIndex] < assignedBlankCounts[letterIndex]) {
        usedAssignedBlankCounts[letterIndex] += 1;
        blankLetterIndices.push(letterIndexInWord);
      } else {
        blanksNeeded += 1;
        if (blanksNeeded > blankCount) {
          matchesRack = false;
          break;
        }
        blankLetterIndices.push(letterIndexInWord);
      }
    }

    if (matchesRack) {
      if (rack.length === RACK_SIZE && word.length === RACK_SIZE) {
        bingoCount += 1;
      }
      matches.push({
        word,
        points:
          points +
          (rack.length === RACK_SIZE && word.length === RACK_SIZE ? BINGO_BONUS : 0),
        blankLetterIndices,
      });
    }
  }

  matches.sort(
    (first, second) =>
      second.points - first.points ||
      second.word.length - first.word.length ||
      (first.word < second.word ? -1 : first.word > second.word ? 1 : 0)
  );

  return {
    matches: matches.slice(0, MAX_RACK_WORD_RESULTS),
    totalMatches: matches.length,
    bingoCount,
  };
}

export function findBoardAndRackWords(boardTiles: PlacedTile[], rack: Tile[]): RackWordSearchResult {
  const boardBySquare = new Map<string, PlacedTile>();
  for (const placedTile of boardTiles) {
    const letter = getLetter(placedTile);
    if (letter) boardBySquare.set(squareKey(placedTile.row, placedTile.column), placedTile);
  }

  const matchesByWord = new Map<string, RackWordMatch>();
  let bingoCount = 0;
  for (const word of dictionary) {
    if (word.length > boardTiles.length + rack.length) {
      continue;
    }

    for (const placedTile of boardTiles) {
      const boardLetter = getLetter(placedTile);
      if (!boardLetter) continue;
      for (let wordIndex = 0; wordIndex < word.length; wordIndex += 1) {
        if (word[wordIndex] !== boardLetter.toLowerCase()) continue;
        for (const direction of ['horizontal', 'vertical'] as const) {
          const startRow =
            direction === 'horizontal' ? placedTile.row : placedTile.row - wordIndex;
          const startColumn =
            direction === 'horizontal' ? placedTile.column - wordIndex : placedTile.column;

          if (startRow < 0 || startColumn < 0) continue;
          const endRow = startRow + (direction === 'vertical' ? word.length - 1 : 0);
          const endColumn = startColumn + (direction === 'horizontal' ? word.length - 1 : 0);
          if (endRow >= 15 || endColumn >= 15) continue;

          const rackRemaining = [...rack];
          const blankLetterIndices: number[] = [];
          const boardLetterIndices: number[] = [];
          const boardBlankLetterIndices: number[] = [];
          let rackTileCount = 0;
          let boardTileCount = 0;
          let mainLetterPoints = 0;
          let mainWordMultiplier = 1;
          let crossingWordPoints = 0;
          let valid = true;

          for (let index = 0; index < word.length; index += 1) {
            const row = startRow + (direction === 'vertical' ? index : 0);
            const column = startColumn + (direction === 'horizontal' ? index : 0);
            const boardTile = boardBySquare.get(squareKey(row, column));
            const expectedLetter = word[index].toUpperCase();

            if (boardTile) {
              if (getLetter(boardTile) !== expectedLetter) {
                valid = false;
                break;
              }
              boardTileCount += 1;
              mainLetterPoints += boardTile.tile.points;
              if (boardTile.tile.letter === 'blank') boardBlankLetterIndices.push(index);
              else boardLetterIndices.push(index);
            } else {
              const normalIndex = rackRemaining.findIndex(
                (tile) => tile.letter !== 'blank' && tile.points > 0 && tile.letter === expectedLetter
              );
              const assignedBlankIndex = rackRemaining.findIndex(
                (tile) => tile.letter !== 'blank' && tile.points === 0 && tile.letter === expectedLetter
              );
              const wildcardIndex = rackRemaining.findIndex((tile) => tile.letter === 'blank');
              const rackIndex =
                normalIndex >= 0 ? normalIndex : assignedBlankIndex >= 0 ? assignedBlankIndex : wildcardIndex;
              if (rackIndex < 0) {
                valid = false;
                break;
              }
              const [rackTile] = rackRemaining.splice(rackIndex, 1);
              rackTileCount += 1;
              const premium = premiumSquares.get(squareKey(row, column));
              let rackLetterPoints = rackTile.points;
              let rackWordMultiplier = 1;
              if (premium === 'double-letter') rackLetterPoints *= 2;
              if (premium === 'triple-letter') rackLetterPoints *= 3;
              if (premium === 'double-word' || premium === 'center') rackWordMultiplier *= 2;
              if (premium === 'triple-word') rackWordMultiplier *= 3;
              mainLetterPoints += rackLetterPoints;
              mainWordMultiplier *= rackWordMultiplier;
              if (rackTile.letter === 'blank' || rackTile.points === 0) blankLetterIndices.push(index);

              const crossRowStep = direction === 'horizontal' ? 1 : 0;
              const crossColumnStep = direction === 'horizontal' ? 0 : 1;
              let crossRow = row - crossRowStep;
              let crossColumn = column - crossColumnStep;
              const before: string[] = [];
              const beforePlacements: PlacedTile[] = [];
              while (boardBySquare.has(squareKey(crossRow, crossColumn))) {
                const boardTile = boardBySquare.get(squareKey(crossRow, crossColumn))!;
                before.unshift(getLetter(boardTile)!.toLowerCase());
                beforePlacements.unshift(boardTile);
                crossRow -= crossRowStep;
                crossColumn -= crossColumnStep;
              }
              crossRow = row + crossRowStep;
              crossColumn = column + crossColumnStep;
              const after: string[] = [];
              const afterPlacements: PlacedTile[] = [];
              while (boardBySquare.has(squareKey(crossRow, crossColumn))) {
                const boardTile = boardBySquare.get(squareKey(crossRow, crossColumn))!;
                after.push(getLetter(boardTile)!.toLowerCase());
                afterPlacements.push(boardTile);
                crossRow += crossRowStep;
                crossColumn += crossColumnStep;
              }
              const crossWord = [...before, expectedLetter.toLowerCase(), ...after].join('');
              if (crossWord.length > 1 && !dictionary.has(crossWord)) {
                valid = false;
                break;
              }
              if (crossWord.length > 1) {
                let crossingLetterPoints =
                  rackLetterPoints +
                  [...beforePlacements, ...afterPlacements].reduce(
                    (total, placement) => total + placement.tile.points,
                    0
                  );
                crossingLetterPoints *= rackWordMultiplier;
                crossingWordPoints += crossingLetterPoints;
              }
            }
          }

          if (
            !valid ||
            boardTileCount === 0 ||
            rackTileCount === 0 ||
            boardBySquare.has(
              squareKey(
                startRow - (direction === 'vertical' ? 1 : 0),
                startColumn - (direction === 'horizontal' ? 1 : 0)
              )
            ) ||
            boardBySquare.has(
              squareKey(endRow + (direction === 'vertical' ? 1 : 0), endColumn + (direction === 'horizontal' ? 1 : 0))
            )
          ) {
            continue;
          }

          const bingo = rack.length === RACK_SIZE && rackTileCount === RACK_SIZE;
          if (bingo) bingoCount += 1;
          const match: RackWordMatch = {
            word,
            points:
              mainLetterPoints * mainWordMultiplier +
              crossingWordPoints +
              (bingo ? BINGO_BONUS : 0),
            blankLetterIndices,
            ...(boardLetterIndices.length > 0 ? { boardLetterIndices } : {}),
            ...(boardBlankLetterIndices.length > 0 ? { boardBlankLetterIndices } : {}),
          };
          const existing = matchesByWord.get(word);
          if (!existing || match.points > existing.points) matchesByWord.set(word, match);
        }
      }
    }
  }

  const matches = [...matchesByWord.values()];
  matches.sort(
    (first, second) =>
      second.points - first.points ||
      second.word.length - first.word.length ||
      (first.word < second.word ? -1 : first.word > second.word ? 1 : 0)
  );

  return {
    matches: matches.slice(0, MAX_RACK_WORD_RESULTS),
    totalMatches: matches.length,
    bingoCount,
  };
}

function squareKey(row: number, column: number) {
  return `${row}-${column}`;
}

function getLetter(placement: PlacedTile): BoardLetter | null {
  return placement.tile.letter === 'blank'
    ? (placement.assignedLetter ?? null)
    : placement.tile.letter;
}

function getWordRun(
  tilesBySquare: Map<string, PlacedTile>,
  placement: PlacedTile,
  direction: Direction
): WordRun {
  const rowStep = direction === 'vertical' ? 1 : 0;
  const columnStep = direction === 'horizontal' ? 1 : 0;
  let { row, column } = placement;

  while (tilesBySquare.has(squareKey(row - rowStep, column - columnStep))) {
    row -= rowStep;
    column -= columnStep;
  }

  const placements: PlacedTile[] = [];
  while (true) {
    const current = tilesBySquare.get(squareKey(row, column));
    if (!current) {
      break;
    }

    placements.push(current);
    row += rowStep;
    column += columnStep;
  }

  return { direction, placements };
}

function hasContinuousPlacement(
  pendingTiles: PlacedTile[],
  tilesBySquare: Map<string, PlacedTile>
): boolean {
  if (pendingTiles.length < 2) {
    return true;
  }

  const rows = new Set(pendingTiles.map(({ row }) => row));
  const columns = new Set(pendingTiles.map(({ column }) => column));
  if (rows.size !== 1 && columns.size !== 1) {
    return false;
  }

  const isHorizontal = rows.size === 1;
  const line = isHorizontal
    ? pendingTiles.map(({ column }) => column)
    : pendingTiles.map(({ row }) => row);
  const start = Math.min(...line);
  const end = Math.max(...line);
  const fixedCoordinate = isHorizontal ? pendingTiles[0].row : pendingTiles[0].column;

  for (let coordinate = start; coordinate <= end; coordinate += 1) {
    const row = isHorizontal ? fixedCoordinate : coordinate;
    const column = isHorizontal ? coordinate : fixedCoordinate;
    if (!tilesBySquare.has(squareKey(row, column))) {
      return false;
    }
  }

  return true;
}

function getFormedWords(
  pendingTiles: PlacedTile[],
  tilesBySquare: Map<string, PlacedTile>,
  isFirstPlay: boolean
): WordRun[] {
  const runs = new Map<string, WordRun>();

  for (const placement of pendingTiles) {
    for (const direction of ['horizontal', 'vertical'] as const) {
      const run = getWordRun(tilesBySquare, placement, direction);
      if (run.placements.length > 1) {
        const firstPlacement = run.placements[0];
        runs.set(`${direction}:${firstPlacement.row}-${firstPlacement.column}`, run);
      }
    }
  }

  if (runs.size === 0 && isFirstPlay && pendingTiles.length === 1) {
    runs.set('single', { direction: 'horizontal', placements: pendingTiles });
  }

  return [...runs.values()];
}

function getWordScore(placements: PlacedTile[], pendingTileIds: Set<string>): number {
  let wordMultiplier = 1;
  const letterScore = placements.reduce((total, placement) => {
    let points = placement.tile.points;
    if (!pendingTileIds.has(placement.tile.id)) {
      return total + points;
    }

    const bonus = premiumSquares.get(squareKey(placement.row, placement.column));
    if (bonus === 'double-letter') {
      points *= 2;
    } else if (bonus === 'triple-letter') {
      points *= 3;
    } else if (bonus === 'double-word' || bonus === 'center') {
      wordMultiplier *= 2;
    } else if (bonus === 'triple-word') {
      wordMultiplier *= 3;
    }

    return total + points;
  }, 0);

  return letterScore * wordMultiplier;
}

export function evaluatePendingTurn(game: GameState): TurnResult | null {
  if (game.gameOver || game.pendingTileIds.length === 0) {
    return null;
  }

  const pendingTileIds = new Set(game.pendingTileIds);
  const pendingTiles = game.placedTiles.filter(({ tile }) => pendingTileIds.has(tile.id));
  if (pendingTiles.length !== pendingTileIds.size) {
    return null;
  }

  const fixedTiles = game.placedTiles.filter(({ tile }) => !pendingTileIds.has(tile.id));
  const isFirstPlay = fixedTiles.length === 0;
  const tilesBySquare = new Map(
    game.placedTiles.map((placement) => [squareKey(placement.row, placement.column), placement])
  );

  if (
    !hasContinuousPlacement(pendingTiles, tilesBySquare) ||
    (isFirstPlay && !pendingTiles.some(({ row, column }) => row === 7 && column === 7))
  ) {
    return null;
  }

  if (!isFirstPlay) {
    const fixedSquares = new Set(fixedTiles.map(({ row, column }) => squareKey(row, column)));
    const connectsToBoard = pendingTiles.some(({ row, column }) =>
      [
        [row - 1, column],
        [row + 1, column],
        [row, column - 1],
        [row, column + 1],
      ].some(([adjacentRow, adjacentColumn]) =>
        fixedSquares.has(squareKey(adjacentRow, adjacentColumn))
      )
    );

    if (!connectsToBoard) {
      return null;
    }
  }

  const formedWords = getFormedWords(pendingTiles, tilesBySquare, isFirstPlay);
  if (formedWords.length === 0) {
    return null;
  }

  const words: string[] = [];
  let score = 0;
  for (const { placements } of formedWords) {
    const letters = placements.map(getLetter);
    if (letters.some((letter) => letter === null)) {
      return null;
    }

    const word = letters.join('').toLowerCase();
    if (!dictionary.has(word)) {
      return null;
    }

    words.push(word);
    score += getWordScore(placements, pendingTileIds);
  }

  if (pendingTiles.length === RACK_SIZE) {
    score += BINGO_BONUS;
  }

  return { words, score };
}

export function submitTurn(game: GameState): GameState | null {
  if (game.gameOver) {
    return null;
  }

  const result = evaluatePendingTurn(game);
  if (!result) {
    return null;
  }

  const activePlayer = game.players[game.currentPlayerIndex];
  const drawCount = Math.min(RACK_SIZE - activePlayer.rack.length, game.tileBag.length);
  const nextPlayers = game.players.map((player, index) =>
    index === game.currentPlayerIndex
      ? {
          ...player,
          score: player.score + result.score,
          rack: [...player.rack, ...game.tileBag.slice(0, drawCount)],
        }
      : player
  );

  const nextGame: GameState = {
    ...game,
    players: nextPlayers,
    currentPlayerIndex: (game.currentPlayerIndex + 1) % game.players.length,
    tileBag: game.tileBag.slice(drawCount),
    pendingTileIds: [],
    consecutiveScorelessTurns: result.score === 0 ? game.consecutiveScorelessTurns + 1 : 0,
  };

  if (nextGame.tileBag.length === 0 && nextPlayers[game.currentPlayerIndex].rack.length === 0) {
    return endGame(nextGame, { reason: 'went-out', playerIndex: game.currentPlayerIndex });
  }

  return nextGame.consecutiveScorelessTurns >= SCORELESS_TURN_LIMIT
    ? endGame(nextGame, { reason: 'scoreless-turns' })
    : nextGame;
}
