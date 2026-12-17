import { useRef, useState } from 'react';
import type { GameState } from '../game';
import { findBoardAndRackWords, findRackWords, type RackWordSearchResult } from '../scrabbleRules';

type HelpResultCache = {
  signature: string;
  rack: RackWordSearchResult;
  board?: RackWordSearchResult;
};

export function getHelpSignature(game: GameState): string {
  const pendingTileIds = new Set(game.pendingTileIds);
  const pendingTiles = game.placedTiles
    .filter(({ tile }) => pendingTileIds.has(tile.id))
    .map(({ tile, assignedLetter }) =>
      tile.letter === 'blank' && assignedLetter !== undefined
        ? { ...tile, letter: assignedLetter }
        : tile
    );
  const availableTiles = [...game.players[game.currentPlayerIndex].rack, ...pendingTiles].map(
    ({ letter, points }) => [letter, points]
  );
  const fixedBoardTiles = game.placedTiles
    .filter(({ tile }) => !pendingTileIds.has(tile.id))
    .map(({ row, column, tile, assignedLetter }) => ({
      row,
      column,
      letter: tile.letter === 'blank' ? (assignedLetter ?? null) : tile.letter,
      points: tile.points,
      tileLetter: tile.letter,
    }));

  return JSON.stringify({
    availableTiles: availableTiles.sort((first, second) =>
      `${first[0]}-${first[1]}`.localeCompare(`${second[0]}-${second[1]}`)
    ),
    fixedBoardTiles: fixedBoardTiles.sort(
      (first, second) => first.row - second.row || first.column - second.column
    ),
  });
}

function getHelpTiles(game: GameState) {
  const pendingTileIds = new Set(game.pendingTileIds);
  const pendingTiles = game.placedTiles
    .filter(({ tile }) => pendingTileIds.has(tile.id))
    .map(({ tile, assignedLetter }) =>
      tile.letter === 'blank' && assignedLetter !== undefined
        ? { ...tile, letter: assignedLetter }
        : tile
    );

  return {
    rackTiles: [...game.players[game.currentPlayerIndex].rack, ...pendingTiles],
    fixedBoardTiles: game.placedTiles.filter(({ tile }) => !pendingTileIds.has(tile.id)),
  };
}

export function useHelpWords(game: GameState | null) {
  const [results, setResults] = useState<RackWordSearchResult | null>(null);
  const [includeBoardTiles, setIncludeBoardTiles] = useState(false);
  const cache = useRef<HelpResultCache | null>(null);

  const openRackOnly = () => {
    if (!game) return;
    const signature = getHelpSignature(game);
    if (cache.current?.signature !== signature) cache.current = null;
    const { rackTiles } = getHelpTiles(game);
    const rack = cache.current?.rack ?? findRackWords(rackTiles);
    if (!cache.current) cache.current = { signature, rack };
    setIncludeBoardTiles(false);
    setResults(rack);
  };

  const includeBoard = () => {
    if (!game) return;
    const signature = getHelpSignature(game);
    if (cache.current?.signature !== signature) cache.current = null;
    const { rackTiles, fixedBoardTiles } = getHelpTiles(game);
    const rack = cache.current?.rack ?? findRackWords(rackTiles);
    if (!cache.current) cache.current = { signature, rack };

    if (fixedBoardTiles.length === 0) {
      setIncludeBoardTiles(true);
      setResults(rack);
      return;
    }

    const board = cache.current.board ?? findBoardAndRackWords(fixedBoardTiles, rackTiles);
    if (!cache.current.board) cache.current.board = board;
    setIncludeBoardTiles(true);
    setResults(board);
  };

  const close = () => {
    setResults(null);
    setIncludeBoardTiles(false);
  };

  return { results, includeBoardTiles, openRackOnly, includeBoard, rackOnly: openRackOnly, close };
}
