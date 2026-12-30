// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from './App';
import {
  createNewGame,
  GAME_STORAGE_KEY,
  type GameState,
  isGameState,
  TILE_DISTRIBUTION,
  type TileLetter,
} from './game';
import { GAME_RECORDS_STORAGE_KEY } from './gameRecords';

afterEach(cleanup);
let user: ReturnType<typeof userEvent.setup>;
beforeEach(() => {
  localStorage.clear();
  user = userEvent.setup();
});

function gameWithRackLetters(
  letters: TileLetter[],
  excludedRackFillLetters: TileLetter[] = []
): GameState {
  const game = createNewGame(2);
  const availableTiles = [...game.players.flatMap(({ rack }) => rack), ...game.tileBag];
  const rackTiles = letters.map((letter) => {
    const tileIndex = availableTiles.findIndex((tile) => tile.letter === letter);
    if (tileIndex < 0) {
      throw new Error(`No ${letter} tile is available for the test game.`);
    }

    return availableTiles.splice(tileIndex, 1)[0];
  });
  const rackFillTiles = availableTiles.filter(
    ({ letter }) => !excludedRackFillLetters.includes(letter)
  );
  const rackFill = rackFillTiles.splice(0, 7 - rackTiles.length);
  const rackFillIds = new Set(rackFill.map(({ id }) => id));
  const remainingTiles = availableTiles.filter(({ id }) => !rackFillIds.has(id));
  const currentRack = [...rackTiles, ...rackFill];
  const nextRack = remainingTiles.splice(0, 7);

  return {
    ...game,
    players: [
      { ...game.players[0], rack: currentRack },
      { ...game.players[1], rack: nextRack },
    ],
    tileBag: remainingTiles,
  };
}

function getWordRow(dialog: HTMLElement, word: string): HTMLLIElement | undefined {
  return [
    ...within(dialog).getByRole('list', { name: 'Matching words' }).querySelectorAll('li'),
  ].find((item) => item.textContent?.startsWith(word));
}

describe('App', () => {
  it('enables valid plays and ends the turn with the correct score', async () => {
    localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(gameWithRackLetters(['C', 'A', 'T'])));
    render(<App />);

    const rack = within(screen.getByRole('region', { name: 'P1' })).getByRole('list');
    let draggedTileId = '';
    const dataTransfer = {
      effectAllowed: 'none',
      getData: () => draggedTileId,
      setData: (_format: string, value: string) => {
        draggedTileId = value;
      },
      setDragImage: () => {},
    };
    const placeRackTile = (letter: string, row: number, column: number) => {
      const tile = within(rack).getAllByRole('listitem', {
        name: `${letter}, ${letter === 'C' ? 3 : 1} points`,
      })[0];
      if (!tile) {
        throw new Error(`The test rack does not contain a ${letter} tile.`);
      }

      fireEvent.dragStart(tile, { dataTransfer });
      fireEvent.drop(
        screen.getByRole('cell', { name: new RegExp(`^Row ${row}, column ${column}`) }),
        { dataTransfer }
      );
    };

    placeRackTile('C', 8, 7);
    expect(
      screen
        .getByRole('button', { name: 'Play word, valid play required' })
        .hasAttribute('disabled')
    ).toBe(true);
    placeRackTile('A', 8, 8);
    placeRackTile('T', 8, 9);

    const playButton = screen.getByRole('button', {
      name: 'Play word for 10 points and end turn',
    });
    expect(playButton.hasAttribute('disabled')).toBe(false);
    expect(playButton.textContent).toBe('Play');
    expect(screen.getByText('+10')).toBeTruthy();
    await user.click(playButton);

    expect(screen.getByRole('heading', { name: 'P2' })).toBeTruthy();
    expect(screen.getByRole('listitem', { name: 'Player 1, 10 points' })).toBeTruthy();
    expect(
      screen.getByRole('listitem', { name: 'Player 2, 0 points, current player' })
    ).toBeTruthy();
    expect(
      screen
        .getByRole('button', { name: 'Play word, valid play required' })
        .hasAttribute('disabled')
    ).toBe(true);

    const savedGame: unknown = JSON.parse(localStorage.getItem(GAME_STORAGE_KEY) ?? 'null');
    expect(isGameState(savedGame)).toBe(true);
    if (!isGameState(savedGame)) {
      throw new Error('Expected the submitted game to be valid.');
    }
    expect(savedGame.pendingTileIds).toEqual([]);
    expect(savedGame.currentPlayerIndex).toBe(1);
  });

  it('shuffles and saves only the current player rack', async () => {
    const game = createNewGame(2);
    const initialRackTileIds = game.players[0].rack.map(({ id }) => id);
    localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(game));
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Shuffle rack' }));

    const savedGame: unknown = JSON.parse(localStorage.getItem(GAME_STORAGE_KEY) ?? 'null');
    expect(isGameState(savedGame)).toBe(true);
    if (!isGameState(savedGame)) {
      throw new Error('Expected the shuffled game to be valid.');
    }

    expect(savedGame.players[0].rack.map(({ id }) => id)).not.toEqual(initialRackTileIds);
    expect(savedGame.players[1]).toEqual(game.players[1]);
    expect(savedGame.currentPlayerIndex).toBe(game.currentPlayerIndex);
    expect(savedGame.players[0].score).toBe(game.players[0].score);
  });

  it('shows the highest-scoring rack words and can include board tiles', async () => {
    localStorage.setItem(
      GAME_STORAGE_KEY,
      JSON.stringify(gameWithRackLetters(['A', 'E', 'R', 'S', 'T', 'L', 'N']))
    );
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Find words from rack' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Words from your tiles' })).toBeTruthy();
    expect(within(dialog).getByText(/^Showing 20 of \d+ matching words\.$/)).toBeTruthy();
    expect(within(dialog).getByRole('list', { name: 'Matching words' }).children).toHaveLength(20);
    await user.click(within(dialog).getByRole('button', { name: 'Include board tiles' }));
    expect(within(dialog).getByRole('heading', { name: 'Words from rack and board' })).toBeTruthy();

    await user.click(within(dialog).getByRole('button', { name: 'Close' }));

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows the bingo bonus in the score for a seven-letter rack word', async () => {
    localStorage.setItem(
      GAME_STORAGE_KEY,
      JSON.stringify(gameWithRackLetters(['J', 'U', 'M', 'P', 'I', 'N', 'G']))
    );
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Find words from rack' }));

    const dialog = screen.getByRole('dialog');
    expect(getWordRow(dialog, 'jumping')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'jumping69 pts'
    );
  });

  it('scores first-turn rack and board words with opening premiums', async () => {
    localStorage.setItem(
      GAME_STORAGE_KEY,
      JSON.stringify(gameWithRackLetters(['J', 'U', 'M', 'P', 'I', 'N', 'G']))
    );
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Find words from rack' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Include board tiles' }));

    expect(getWordRow(dialog, 'jumping')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'jumping104 pts'
    );
  });

  it('shows letters supplied by blank tiles in bold', async () => {
    localStorage.setItem(
      GAME_STORAGE_KEY,
      JSON.stringify(gameWithRackLetters(['J', 'U', 'M', 'P', 'I', 'N', 'blank']))
    );
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Find words from rack' }));

    const dialog = screen.getByRole('dialog');
    const wordRow = getWordRow(dialog, 'jumping');
    expect(wordRow?.querySelector('strong')?.textContent).toBe('g');
  });

  it('includes pending board tiles when finding words from the rack', async () => {
    localStorage.setItem(
      GAME_STORAGE_KEY,
      JSON.stringify(gameWithRackLetters(['J', 'U', 'M', 'P', 'I', 'N', 'G']))
    );
    render(<App />);

    const rack = within(screen.getByRole('region', { name: 'P1' })).getByRole('list');
    let draggedTileId = '';
    const dataTransfer = {
      effectAllowed: 'none',
      getData: () => draggedTileId,
      setData: (_format: string, value: string) => {
        draggedTileId = value;
      },
      setDragImage: () => {},
    };
    fireEvent.dragStart(within(rack).getByRole('listitem', { name: 'J, 8 points' }), {
      dataTransfer,
    });
    fireEvent.drop(screen.getByRole('cell', { name: 'Row 8, column 8, center start' }), {
      dataTransfer,
    });

    await user.click(screen.getByRole('button', { name: 'Find words from rack' }));

    const dialog = screen.getByRole('dialog');
    expect(getWordRow(dialog, 'jumping')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'jumping69 pts'
    );
  });

  it('requires a letter choice for a blank tile before validating the word', async () => {
    const game = gameWithRackLetters(['blank', 'T'], ['blank']);
    const blanks = game.players[0].rack.filter(({ letter }) => letter === 'blank');
    expect(blanks).toHaveLength(1);
    localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(game));
    render(<App />);

    const rack = within(screen.getByRole('region', { name: 'P1' })).getByRole('list');
    let draggedTileId = '';
    const dataTransfer = {
      effectAllowed: 'none',
      getData: () => draggedTileId,
      setData: (_format: string, value: string) => {
        draggedTileId = value;
      },
      setDragImage: () => {},
    };
    const blankTile = rack.querySelector<HTMLElement>(`[data-rack-tile-id="${blanks[0].id}"]`);
    if (!blankTile) {
      throw new Error('Expected the requested blank tile to be in the rack.');
    }
    fireEvent.dragStart(blankTile, { dataTransfer });
    fireEvent.drop(screen.getByRole('cell', { name: 'Row 8, column 8, center start' }), {
      dataTransfer,
    });

    expect(screen.getByRole('dialog')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Use blank as A' }));
    const assignedBlank = screen.getByRole('button', { name: 'Change blank letter from A' });
    expect(assignedBlank.parentElement?.getAttribute('draggable')).toBeNull();
    expect(assignedBlank.closest('td')?.getAttribute('draggable')).toBe('true');
    fireEvent.dragStart(assignedBlank, { dataTransfer });
    fireEvent.drop(screen.getByRole('cell', { name: 'Row 8, column 7' }), { dataTransfer });

    const movedBlankCell = screen.getByRole('cell', {
      name: /Row 8, column 7, Blank tile assigned as A/,
    });
    expect(movedBlankCell.textContent).toContain('A');
    expect(screen.getByRole('cell', { name: 'Row 8, column 8, center start' })).toBeTruthy();
    fireEvent.dragStart(screen.getByRole('button', { name: 'Change blank letter from A' }), {
      dataTransfer,
    });
    fireEvent.drop(screen.getByRole('cell', { name: 'Row 8, column 8, center start' }), {
      dataTransfer,
    });

    const assignedBlankCell = screen.getByRole('cell', { name: /Blank tile assigned as A/ });
    expect(assignedBlankCell.textContent).toContain('A');

    const assignedBlankButton = screen.getByRole('button', { name: 'Change blank letter from A' });
    await user.click(assignedBlankButton);
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.dblClick(assignedBlankButton);
    expect(screen.getByRole('dialog')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Use blank as B' }));

    expect(screen.getByRole('cell', { name: /Blank tile assigned as B/ }).textContent).toContain(
      'B'
    );
    await user.pointer([
      {
        keys: '[TouchA>]',
        target: screen.getByRole('button', { name: 'Change blank letter from B' }),
      },
      { keys: '[/TouchA]' },
    ]);
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.pointer([
      {
        keys: '[TouchA>]',
        target: screen.getByRole('button', { name: 'Change blank letter from B' }),
      },
      { keys: '[/TouchA]' },
    ]);
    expect(screen.getByRole('dialog')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Use blank as A' }));

    const tTile = within(rack).getAllByRole('listitem', { name: 'T, 1 points' })[0];
    if (!tTile) {
      throw new Error('The test rack does not contain a T tile.');
    }

    fireEvent.dragStart(tTile, { dataTransfer });
    fireEvent.drop(screen.getByRole('cell', { name: 'Row 8, column 9' }), { dataTransfer });

    const playButton = screen.getByRole('button', {
      name: 'Play word for 2 points and end turn',
    });
    expect(playButton.hasAttribute('disabled')).toBe(false);
    expect(playButton.textContent).toBe('Play');
    expect(screen.getByText('+2')).toBeTruthy();
  });

  it('moves rack tiles onto empty board cells and keeps occupied cells unchanged', async () => {
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Start game' }));

    const rack = within(screen.getByRole('region', { name: 'P1' })).getByRole('list');
    const boardCell = screen.getByRole('cell', { name: 'Row 1, column 1, triple word' });
    let draggedTileId = '';
    const dataTransfer = {
      effectAllowed: 'none',
      getData: () => draggedTileId,
      setData: (_format: string, value: string) => {
        draggedTileId = value;
      },
      setDragImage: () => {},
    };

    fireEvent.dragStart(within(rack).getAllByRole('listitem')[0], { dataTransfer });
    fireEvent.drop(boardCell, { dataTransfer });

    expect(within(rack).getAllByRole('listitem')).toHaveLength(6);
    expect(boardCell.getAttribute('aria-label')).toContain('occupied');
    const placedTileLabel = boardCell.getAttribute('aria-label');
    const savedGame: unknown = JSON.parse(localStorage.getItem(GAME_STORAGE_KEY) ?? 'null');
    expect(isGameState(savedGame)).toBe(true);
    if (!isGameState(savedGame)) {
      throw new Error('Expected the saved game to be valid.');
    }

    expect(savedGame.placedTiles).toHaveLength(1);

    fireEvent.dragStart(within(rack).getAllByRole('listitem')[0], { dataTransfer });
    fireEvent.drop(boardCell, { dataTransfer });

    expect(within(rack).getAllByRole('listitem')).toHaveLength(6);
    expect(boardCell.getAttribute('aria-label')).toBe(placedTileLabel);
    const updatedGame: unknown = JSON.parse(localStorage.getItem(GAME_STORAGE_KEY) ?? 'null');
    expect(isGameState(updatedGame)).toBe(true);
    if (!isGameState(updatedGame)) {
      throw new Error('Expected the updated game to be valid.');
    }

    expect(updatedGame.placedTiles).toHaveLength(1);
  });

  it('moves a tile placed this turn and returns it to the rack', async () => {
    localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(gameWithRackLetters(['A'])));
    render(<App />);

    const rack = within(screen.getByRole('region', { name: 'P1' })).getByRole('list');
    let draggedTileId = '';
    const dataTransfer = {
      effectAllowed: 'none',
      getData: () => draggedTileId,
      setData: (_format: string, value: string) => {
        draggedTileId = value;
      },
      setDragImage: () => {},
    };
    const firstRackTile = within(rack).getAllByRole('listitem')[0];
    fireEvent.dragStart(firstRackTile, { dataTransfer });
    fireEvent.drop(screen.getByRole('cell', { name: 'Row 1, column 1, triple word' }), {
      dataTransfer,
    });

    const firstCell = screen.getByRole('cell', { name: /Row 1, column 1, .* occupied/ });
    const nextCell = screen.getByRole('cell', { name: 'Row 1, column 2' });
    fireEvent.dragStart(firstCell, { dataTransfer });
    fireEvent.drop(nextCell, { dataTransfer });

    expect(screen.getByRole('cell', { name: 'Row 1, column 1, triple word' })).toBeTruthy();
    const movedCell = screen.getByRole('cell', { name: /Row 1, column 2, .* occupied/ });
    expect(movedCell.getAttribute('draggable')).toBe('true');

    fireEvent.dragStart(movedCell, { dataTransfer });
    fireEvent.drop(rack, { dataTransfer });

    expect(within(rack).getAllByRole('listitem')).toHaveLength(7);
    expect(screen.getByRole('cell', { name: 'Row 1, column 2' })).toBeTruthy();
    const savedGame: unknown = JSON.parse(localStorage.getItem(GAME_STORAGE_KEY) ?? 'null');
    expect(isGameState(savedGame)).toBe(true);
    if (!isGameState(savedGame)) {
      throw new Error('Expected the saved game to be valid.');
    }

    expect(savedGame.pendingTileIds).toEqual([]);
    expect(savedGame.placedTiles).toEqual([]);
  });

  it('returns all current-turn tiles to the rack without moving fixed tiles', async () => {
    const game = gameWithRackLetters(['A', 'T']);
    const fixedTileIndex = game.tileBag.findIndex(({ letter }) => letter === 'C');
    const fixedTile = game.tileBag[fixedTileIndex];
    if (!fixedTile) {
      throw new Error('The test game does not contain a fixed C tile.');
    }
    const initialRackTileIds = game.players[0].rack.map(({ id }) => id);
    const gameWithFixedTile: GameState = {
      ...game,
      tileBag: game.tileBag.filter(({ id }) => id !== fixedTile.id),
      placedTiles: [{ row: 7, column: 7, tile: fixedTile }],
    };
    localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(gameWithFixedTile));
    render(<App />);

    const rack = within(screen.getByRole('region', { name: 'P1' })).getByRole('list');
    let draggedTileId = '';
    const dataTransfer = {
      effectAllowed: 'none',
      getData: () => draggedTileId,
      setData: (_format: string, value: string) => {
        draggedTileId = value;
      },
      setDragImage: () => {},
    };
    const placeRackTile = (letter: string, column: number) => {
      const tile = within(rack).getAllByRole('listitem', {
        name: `${letter}, 1 points`,
      })[0];
      if (!tile) {
        throw new Error(`The test rack does not contain a ${letter} tile.`);
      }

      fireEvent.dragStart(tile, { dataTransfer });
      fireEvent.drop(screen.getByRole('cell', { name: `Row 8, column ${column}` }), {
        dataTransfer,
      });
    };

    const returnButton = screen.getByRole('button', { name: 'Return all placed tiles to rack' });
    expect(returnButton.hasAttribute('disabled')).toBe(true);

    placeRackTile('A', 9);
    placeRackTile('T', 10);

    expect(returnButton.hasAttribute('disabled')).toBe(false);
    expect(
      screen
        .getByRole('button', { name: 'Play word for 5 points and end turn' })
        .hasAttribute('disabled')
    ).toBe(false);
    await user.click(returnButton);

    expect(within(rack).getAllByRole('listitem')).toHaveLength(7);
    expect(screen.getByRole('cell', { name: /^Row 8, column 8, C tile/ })).toBeTruthy();
    expect(screen.getByRole('cell', { name: 'Row 8, column 9' })).toBeTruthy();
    expect(screen.getByRole('cell', { name: 'Row 8, column 10' })).toBeTruthy();
    expect(returnButton.hasAttribute('disabled')).toBe(true);
    expect(
      screen
        .getByRole('button', { name: 'Play word, valid play required' })
        .hasAttribute('disabled')
    ).toBe(true);

    const savedGame: unknown = JSON.parse(localStorage.getItem(GAME_STORAGE_KEY) ?? 'null');
    expect(isGameState(savedGame)).toBe(true);
    if (!isGameState(savedGame)) {
      throw new Error('Expected the returned game to be valid.');
    }
    expect(savedGame.placedTiles).toEqual([{ row: 7, column: 7, tile: fixedTile }]);
    expect(savedGame.pendingTileIds).toEqual([]);
    expect(savedGame.players[0].rack.map(({ id }) => id).sort()).toEqual(initialRackTileIds.sort());
  });

  it('reorders rack tiles and persists their new order', async () => {
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Start game' }));

    const savedGame: unknown = JSON.parse(localStorage.getItem(GAME_STORAGE_KEY) ?? 'null');
    expect(isGameState(savedGame)).toBe(true);
    if (!isGameState(savedGame)) {
      throw new Error('Expected the saved game to be valid.');
    }

    const player = savedGame.players[savedGame.currentPlayerIndex];
    const originalTileIds = player.rack.map(({ id }) => id);
    const rack = within(screen.getByRole('region', { name: 'P1' })).getByRole('list');
    const [draggedTile, targetTile] = within(rack).getAllByRole('listitem');
    let draggedTileId = '';
    const dataTransfer = {
      effectAllowed: 'none',
      getData: () => draggedTileId,
      setData: (_format: string, value: string) => {
        draggedTileId = value;
      },
      setDragImage: () => {},
    };

    fireEvent.dragStart(draggedTile, { dataTransfer });
    const dropEvent = new MouseEvent('drop', { bubbles: true, cancelable: true, clientX: 1 });
    Object.defineProperty(dropEvent, 'dataTransfer', { value: dataTransfer });
    fireEvent(targetTile, dropEvent);
    fireEvent.dragEnd(draggedTile);

    const updatedGame: unknown = JSON.parse(localStorage.getItem(GAME_STORAGE_KEY) ?? 'null');
    expect(isGameState(updatedGame)).toBe(true);
    if (!isGameState(updatedGame)) {
      throw new Error('Expected the updated game to be valid.');
    }

    expect(updatedGame.players[updatedGame.currentPlayerIndex].rack.map(({ id }) => id)).toEqual([
      originalTileIds[1],
      originalTileIds[0],
      ...originalTileIds.slice(2),
    ]);
  });

  it('exchanges selected tiles, persists the new rack, and advances the turn', async () => {
    const game = gameWithRackLetters(['A', 'T']);
    const selectedTiles = game.players[0].rack.slice(0, 2);
    const unselectedTiles = game.players[0].rack.slice(2);
    const replacementTiles = game.tileBag.slice(0, selectedTiles.length);
    localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(game));
    render(<App />);

    const rack = within(screen.getByRole('region', { name: 'P1' })).getByRole('list');
    await user.click(screen.getByRole('button', { name: 'Exchange tiles' }));
    for (const tile of selectedTiles) {
      const tileButton = rack.querySelector(`[data-rack-tile-id="${tile.id}"] button`);
      if (!tileButton) {
        throw new Error(`Could not find the exchange selector for ${tile.id}.`);
      }

      await user.click(tileButton);
    }

    await user.click(screen.getByRole('button', { name: 'Exchange 2 tiles' }));

    const savedGame: unknown = JSON.parse(localStorage.getItem(GAME_STORAGE_KEY) ?? 'null');
    expect(isGameState(savedGame)).toBe(true);
    if (!isGameState(savedGame)) {
      throw new Error('Expected the exchanged game to be valid.');
    }

    expect(savedGame.currentPlayerIndex).toBe(1);
    expect(savedGame.players[0].rack).toEqual([...unselectedTiles, ...replacementTiles]);
    expect(savedGame.tileBag).toHaveLength(game.tileBag.length);
    expect(savedGame.tileBag.map(({ id }) => id)).toEqual(
      expect.arrayContaining(selectedTiles.map(({ id }) => id))
    );
    expect(screen.getByRole('region', { name: 'P2' })).toBeTruthy();
  });

  it('shows the start dialog over the board when no game is saved', () => {
    render(<App />);

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('table', { hidden: true, name: 'Scrabble game board' })).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(3);
  });

  it('ends after six passes, deducts rack points, and highlights tied winners', async () => {
    const game = createNewGame(3);
    const tiedGame: GameState = {
      ...game,
      players: game.players.map((player) => ({
        ...player,
        score: player.rack.reduce((total, tile) => total + tile.points, 0),
      })),
    };
    localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(tiedGame));
    render(<App />);

    for (let turn = 0; turn < 6; turn += 1) {
      await user.click(screen.getByRole('button', { name: 'Pass turn' }));
    }

    expect(screen.getByRole('heading', { name: "It's a tie!" })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Game result' })).toBeTruthy();
    expect(screen.getByRole('listitem', { name: 'Player 1, 0 points, winner' })).toBeTruthy();
    expect(screen.getByRole('listitem', { name: 'Player 2, 0 points, winner' })).toBeTruthy();
    expect(screen.getByRole('listitem', { name: 'Player 3, 0 points, winner' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'New game' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Quit' })).toBeNull();
    expect(
      within(screen.getByRole('region', { name: 'Game result' })).queryByRole('button')
    ).toBeNull();
    expect(screen.queryByRole('button', { name: 'Pass turn' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'New game' }));

    expect(screen.queryByRole('region', { name: 'Game result' })).toBeNull();
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('radio', { name: '3 players' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Start game' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Pass turn' })).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Scores' }).children).toHaveLength(3);
    expect(
      screen.getByRole('listitem', { name: 'Player 1, 0 points, current player' })
    ).toBeTruthy();
  });

  it('highlights the player with the highest final score after passing', async () => {
    const game = createNewGame(2);
    const leadingGame: GameState = {
      ...game,
      players: game.players.map((player, index) => ({
        ...player,
        score: index === 0 ? 100 : 0,
      })),
    };
    localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(leadingGame));
    render(<App />);

    for (let turn = 0; turn < 6; turn += 1) {
      await user.click(screen.getByRole('button', { name: 'Pass turn' }));
    }

    expect(screen.getByRole('heading', { name: 'Player 1 wins!' })).toBeTruthy();
    expect(screen.getByRole('listitem', { name: /Player 1, \d+ points, winner/ })).toBeTruthy();
    expect(screen.getByRole('listitem', { name: /Player 2, -\d+ points/ })).toBeTruthy();
  });

  it('tracks new score records across games and restores the end-game announcement', async () => {
    const game = createNewGame(2);
    const highScoringGame: GameState = {
      ...game,
      players: game.players.map((player, index) => ({
        ...player,
        score: index === 0 ? 100_000 : 50_000,
      })),
    };
    localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(highScoringGame));
    const { unmount } = render(<App />);

    for (let turn = 0; turn < 6; turn += 1) {
      await user.click(screen.getByRole('button', { name: 'Pass turn' }));
    }

    expect(screen.getByRole('heading', { name: 'Player 1 wins!' })).toBeTruthy();
    expect(screen.getByText(/New individual score record: Player 1 — \d+ points/)).toBeTruthy();
    expect(screen.getByText(/New total game score record: \d+ points/)).toBeTruthy();

    const savedGame: unknown = JSON.parse(localStorage.getItem(GAME_STORAGE_KEY) ?? 'null');
    expect(isGameState(savedGame)).toBe(true);
    if (!isGameState(savedGame)) {
      throw new Error('Expected the completed game to be valid.');
    }
    const savedRecords: unknown = JSON.parse(
      localStorage.getItem(GAME_RECORDS_STORAGE_KEY) ?? 'null'
    );
    const finalScores = savedGame.players.map(({ score }) => score);
    expect(savedRecords).toMatchObject({
      highestIndividualScore: Math.max(...finalScores),
      highestTotalScore: finalScores.reduce((total, score) => total + score, 0),
    });

    unmount();
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Player 1 wins!' })).toBeTruthy();
    expect(screen.getByText(/New individual score record: Player 1 — \d+ points/)).toBeTruthy();
    expect(screen.getByText(/New total game score record: \d+ points/)).toBeTruthy();
  });

  it('saves a shuffled game, restores it, and starts with player one', async () => {
    const { unmount } = render(<App />);

    await user.click(screen.getByRole('radio', { name: '4 players' }));
    await user.click(screen.getByRole('button', { name: 'Start game' }));

    const serializedGame = localStorage.getItem(GAME_STORAGE_KEY);
    expect(serializedGame).not.toBeNull();
    const savedGame: unknown = JSON.parse(serializedGame ?? 'null');
    expect(isGameState(savedGame)).toBe(true);
    if (!isGameState(savedGame)) {
      throw new Error('Expected the saved game to be valid.');
    }

    expect(savedGame.players).toHaveLength(4);
    expect(savedGame.players.map(({ rack }) => rack)).toHaveLength(4);
    expect(savedGame.players.every(({ rack }) => rack.length === 7)).toBe(true);
    expect(savedGame.tileBag).toHaveLength(72);
    expect(savedGame.currentPlayerIndex).toBe(0);
    expect(screen.getByRole('list', { name: 'Scores' }).children).toHaveLength(4);
    expect(screen.getByRole('heading', { name: 'P1' })).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Scrabble game board' })).toBeTruthy();

    unmount();
    render(<App />);

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('list', { name: 'Scores' }).children).toHaveLength(4);
    expect(screen.getByRole('heading', { name: 'P1' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Quit' }));

    expect(localStorage.getItem(GAME_STORAGE_KEY)).toBeNull();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('deals tiles using the standard Scrabble distribution', async () => {
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Start game' }));

    const savedGame: unknown = JSON.parse(localStorage.getItem(GAME_STORAGE_KEY) ?? 'null');
    expect(isGameState(savedGame)).toBe(true);
    if (!isGameState(savedGame)) {
      throw new Error('Expected the saved game to be valid.');
    }

    const allTiles = [...savedGame.players.flatMap(({ rack }) => rack), ...savedGame.tileBag];
    expect(allTiles).toHaveLength(100);

    const expectedCounts = Object.fromEntries(
      TILE_DISTRIBUTION.map(({ letter, count }) => [letter, count])
    );
    const actualCounts = Object.fromEntries(
      TILE_DISTRIBUTION.map(({ letter }) => [
        letter,
        allTiles.filter((tile) => tile.letter === letter).length,
      ])
    );
    expect(actualCounts).toEqual(expectedCounts);
  });

  it.each([
    ['malformed JSON', '{'],
    ['invalid game data', JSON.stringify({})],
  ])('clears %s from storage and opens game setup', (_description, serializedGame) => {
    localStorage.setItem(GAME_STORAGE_KEY, serializedGame);

    render(<App />);

    expect(localStorage.getItem(GAME_STORAGE_KEY)).toBeNull();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('restores games saved before board placements were added', () => {
    const { placedTiles, ...legacyGame } = createNewGame(2);
    expect(placedTiles).toEqual([]);
    localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(legacyGame));

    render(<App />);

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('heading', { name: 'P1' })).toBeTruthy();
  });
});
