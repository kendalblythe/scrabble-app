import { useEffect, useRef, useState } from 'react';
import type { GameState } from '../game';
import { findOpeningRackWords, findRackWords, type RackWordSearchResult } from '../scrabbleRules';

type HelpResultCache = {
  signature: string;
  rackSignature: string;
  rack: RackWordSearchResult;
  board?: RackWordSearchResult;
};

export function getRackSignature(game: GameState): string {
  const pendingTileIds = new Set(game.pendingTileIds);
  const pendingTiles = game.placedTiles.filter(({ tile }) => pendingTileIds.has(tile.id));
  const availableTiles = [
    ...game.players[game.currentPlayerIndex].rack,
    ...pendingTiles.map(({ tile }) => tile),
  ].map(({ letter, points }) => [letter, points]);

  return JSON.stringify(
    availableTiles.sort((first, second) =>
      `${first[0]}-${first[1]}`.localeCompare(`${second[0]}-${second[1]}`)
    )
  );
}

export function getHelpSignature(game: GameState): string {
  const pendingTileIds = new Set(game.pendingTileIds);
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
    rackSignature: getRackSignature(game),
    fixedBoardTiles: fixedBoardTiles.sort(
      (first, second) => first.row - second.row || first.column - second.column
    ),
  });
}

export function getHelpTiles(game: GameState) {
  const pendingTileIds = new Set(game.pendingTileIds);
  const pendingTiles = game.placedTiles
    .filter(({ tile }) => pendingTileIds.has(tile.id))
    .map(({ tile, assignedLetter }) =>
      tile.letter === 'blank' && assignedLetter !== undefined
        ? { ...tile, letter: assignedLetter, points: 0 }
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
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cache = useRef<HelpResultCache | null>(null);
  const computationId = useRef(0);
  const worker = useRef<Worker | null>(null);
  const requestSignatures = useRef(new Map<number, string>());
  const activeWorkerRequestId = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      computationId.current += 1;
      requestSignatures.current.clear();
      worker.current?.terminate();
    };
  }, []);

  const stopWorker = () => {
    requestSignatures.current.clear();
    activeWorkerRequestId.current = null;
    worker.current?.terminate();
    worker.current = null;
  };

  const handleWorkerFailure = (requestId: number | null) => {
    if (requestId === null || computationId.current !== requestId) return;
    stopWorker();
    setIsLoading(false);
    setError('Board word search could not finish. Please try again.');
  };

  const getWorker = () => {
    if (worker.current) return worker.current;

    const nextWorker = new Worker(new URL('../helpWords.worker.ts', import.meta.url), {
      type: 'module',
    });
    nextWorker.onmessage = (
      event: MessageEvent<{
        requestId: number;
        board: RackWordSearchResult;
      }>
    ) => {
      const { requestId, board } = event.data;
      if (computationId.current !== requestId) return;

      const signature = requestSignatures.current.get(requestId);
      requestSignatures.current.delete(requestId);
      if (signature && cache.current) {
        cache.current = { ...cache.current, signature, board };
      }
      activeWorkerRequestId.current = null;
      setIncludeBoardTiles(true);
      setResults(board);
      setIsLoading(false);
    };
    nextWorker.onerror = (event) => {
      event.preventDefault();
      handleWorkerFailure(activeWorkerRequestId.current);
    };
    nextWorker.onmessageerror = () => {
      handleWorkerFailure(activeWorkerRequestId.current);
    };
    worker.current = nextWorker;
    return nextWorker;
  };

  const openRackOnly = () => {
    if (!game) return;
    computationId.current += 1;
    stopWorker();
    setIsLoading(false);
    setError(null);
    const signature = getHelpSignature(game);
    const rackSignature = getRackSignature(game);
    if (cache.current?.rackSignature !== rackSignature) cache.current = null;
    const { rackTiles } = getHelpTiles(game);
    const rack = cache.current?.rack ?? findRackWords(rackTiles);
    if (!cache.current) cache.current = { signature, rackSignature, rack };
    setIncludeBoardTiles(false);
    setResults(rack);
  };

  const includeBoard = () => {
    if (!game) return;
    const requestId = ++computationId.current;
    const signature = getHelpSignature(game);
    const rackSignature = getRackSignature(game);
    if (cache.current?.rackSignature !== rackSignature) {
      const { rackTiles } = getHelpTiles(game);
      cache.current = { signature, rackSignature, rack: findRackWords(rackTiles) };
    } else if (cache.current.signature !== signature) {
      cache.current = { ...cache.current, signature, board: undefined };
    }
    const { rackTiles, fixedBoardTiles } = getHelpTiles(game);

    if (cache.current?.board) {
      setIncludeBoardTiles(true);
      setResults(cache.current.board);
      setIsLoading(false);
      setError(null);
      return;
    }

    if (fixedBoardTiles.length === 0) {
      const board = cache.current?.board ?? findOpeningRackWords(rackTiles);
      cache.current = cache.current
        ? { ...cache.current, signature, board }
        : { signature, rackSignature, rack: findRackWords(rackTiles), board };
      setIncludeBoardTiles(true);
      setResults(board);
      setIsLoading(false);
      setError(null);
      return;
    }

    setError(null);
    setIsLoading(true);
    requestSignatures.current.set(requestId, signature);
    activeWorkerRequestId.current = requestId;
    try {
      getWorker().postMessage({ requestId, boardTiles: fixedBoardTiles, rackTiles });
    } catch {
      handleWorkerFailure(requestId);
    }
  };

  const close = () => {
    computationId.current += 1;
    requestSignatures.current.clear();
    stopWorker();
    setIsLoading(false);
    setError(null);
    setResults(null);
    setIncludeBoardTiles(false);
  };

  return {
    results,
    includeBoardTiles,
    isLoading,
    error,
    openRackOnly,
    includeBoard,
    rackOnly: openRackOnly,
    close,
  };
}
