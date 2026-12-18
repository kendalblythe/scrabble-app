import { useState } from 'react';
import Board from './components/Board/Board';
import BlankTileDialog from './components/dialogs/BlankTileDialog';
import HelpDialog from './components/dialogs/HelpDialog';
import StartGameDialog from './components/dialogs/StartGameDialog';
import GameHeader from './components/GameHeader';
import GameResult from './components/GameResult';
import Rack from './components/Rack/Rack';
import {
  assignBlankTile,
  type BoardLetter,
  createNewGame,
  exchangeRackTiles,
  GAME_STORAGE_KEY,
  type GameState,
  isPlayerCount,
  movePendingTileOnBoard,
  normalizeGameState,
  type PlayerCount,
  passTurn,
  placeTileOnBoard,
  reorderRackTile,
  returnAllPendingTilesToRack,
  returnPendingTileToRack,
  shuffleCurrentRack,
} from './game';
import { useHelpWords } from './hooks/useHelpWords';
import { evaluatePendingTurn, submitTurn } from './scrabbleRules';

function App() {
  const [game, setGame] = useState<GameState | null>(readCurrentGame);
  const [selectedBlankTileId, setSelectedBlankTileId] = useState<string | null>(null);
  const [playerCount, setPlayerCount] = useState<PlayerCount>(2);
  const helpWords = useHelpWords(game);
  const turnResult = game ? evaluatePendingTurn(game) : null;
  const unassignedBlankTileId = game?.placedTiles.find(
    ({ tile, assignedLetter }) =>
      tile.letter === 'blank' &&
      assignedLetter === undefined &&
      game.pendingTileIds.includes(tile.id)
  )?.tile.id;
  const blankTilePickerId = selectedBlankTileId ?? unassignedBlankTileId ?? null;

  const startGame = () => {
    const currentGame = createNewGame(playerCount);
    localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(currentGame));
    setGame(currentGame);
  };

  const handleTileDrop = (tileId: string, row: number, column: number) => {
    if (!game) {
      return;
    }

    const nextGame = game.pendingTileIds.includes(tileId)
      ? movePendingTileOnBoard(game, tileId, row, column)
      : placeTileOnBoard(game, tileId, row, column);
    if (!nextGame) {
      return;
    }

    localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(nextGame));
    setGame(nextGame);
  };

  const handleRackDrop = (tileId: string, targetTileId: string | null, insertAfter: boolean) => {
    if (!game) {
      return;
    }

    const nextGame =
      reorderRackTile(game, tileId, targetTileId, insertAfter) ??
      returnPendingTileToRack(game, tileId, targetTileId, insertAfter);
    if (!nextGame) {
      return;
    }

    localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(nextGame));
    setGame(nextGame);
  };

  const handleBlankAssignment = (letter: BoardLetter) => {
    if (!game || !blankTilePickerId) {
      return;
    }

    const nextGame = assignBlankTile(game, blankTilePickerId, letter);
    if (!nextGame) {
      return;
    }

    localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(nextGame));
    setSelectedBlankTileId(null);
    setGame(nextGame);
  };

  const handleBlankTileClick = (tileId: string) => {
    const placedTile = game?.placedTiles.find(({ tile }) => tile.id === tileId);
    if (
      !game ||
      !placedTile ||
      placedTile.tile.letter !== 'blank' ||
      placedTile.assignedLetter === undefined ||
      !game.pendingTileIds.includes(tileId)
    ) {
      return;
    }

    setSelectedBlankTileId(tileId);
  };

  const handleExchangeTiles = (tileIds: string[]) => {
    if (!game) {
      return;
    }

    const nextGame = exchangeRackTiles(game, tileIds);
    if (!nextGame) {
      return;
    }

    localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(nextGame));
    setGame(nextGame);
  };

  const handleSubmitTurn = () => {
    if (!game) {
      return;
    }

    const nextGame = submitTurn(game);
    if (!nextGame) {
      return;
    }

    localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(nextGame));
    setGame(nextGame);
  };

  const handlePassTurn = () => {
    if (!game) {
      return;
    }

    const nextGame = passTurn(game);
    if (!nextGame) {
      return;
    }

    localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(nextGame));
    setGame(nextGame);
  };

  const handleShuffleRack = () => {
    if (!game) {
      return;
    }

    const nextGame = shuffleCurrentRack(game);
    if (!nextGame) {
      return;
    }

    localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(nextGame));
    setGame(nextGame);
  };

  const handleReturnAllTiles = () => {
    if (!game) {
      return;
    }

    const nextGame = returnAllPendingTilesToRack(game);
    if (!nextGame) {
      return;
    }

    localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(nextGame));
    setGame(nextGame);
  };

  const quitGame = () => {
    if (game && isPlayerCount(game.players.length)) {
      setPlayerCount(game.players.length);
    }

    localStorage.removeItem(GAME_STORAGE_KEY);
    setGame(null);
  };

  return (
    <main
      className={
        game
          ? 'game-layout grid min-h-dvh content-center grid-rows-[auto_auto_auto] gap-2 p-3 max-sm:content-start'
          : 'grid min-h-screen place-items-center p-3'
      }
    >
      {game ? (
        <>
          <GameHeader game={game} onQuit={quitGame} />
          <div className="game-board-container flex min-h-0 min-w-0 items-center justify-center">
            <Board
              fitPlayerPanels
              placedTiles={game.placedTiles}
              pendingTileIds={game.pendingTileIds}
              onTileDrop={handleTileDrop}
              onRackDrop={handleRackDrop}
              onBlankTileClick={handleBlankTileClick}
            />
          </div>
          {game.gameOver ? (
            <GameResult game={game} />
          ) : (
            <Rack
              playerId={game.players[game.currentPlayerIndex].id}
              tiles={game.players[game.currentPlayerIndex].rack}
              onRackDrop={handleRackDrop}
              onTileDrop={handleTileDrop}
              turnScore={turnResult?.score ?? null}
              onSubmitTurn={handleSubmitTurn}
              onPassTurn={handlePassTurn}
              onShuffle={handleShuffleRack}
              onFindWords={helpWords.openRackOnly}
              hasPendingTiles={game.pendingTileIds.length > 0}
              onReturnTiles={handleReturnAllTiles}
              tileBagCount={game.tileBag.length}
              onExchangeTiles={handleExchangeTiles}
            />
          )}
        </>
      ) : (
        <section className="setup-layout grid justify-items-center gap-3">
          <h1 className="text-xl font-semibold text-[#765050]">Scrabble</h1>
          <Board />
        </section>
      )}
      <StartGameDialog
        open={game === null}
        playerCount={playerCount}
        onPlayerCountChange={setPlayerCount}
        onStart={startGame}
      />
      <BlankTileDialog open={blankTilePickerId !== null} onAssign={handleBlankAssignment} />
      <HelpDialog
        results={helpWords.results}
        includeBoardTiles={helpWords.includeBoardTiles}
        isLoading={helpWords.isLoading}
        error={helpWords.error}
        onIncludeBoardTiles={helpWords.includeBoard}
        onRackOnly={helpWords.rackOnly}
        onClose={helpWords.close}
      />
    </main>
  );
}

/** Reads the saved game, removing persisted data that cannot be normalized. */
function readCurrentGame(): GameState | null {
  const serializedGame = localStorage.getItem(GAME_STORAGE_KEY);
  if (!serializedGame) {
    return null;
  }

  try {
    const parsedGame: unknown = JSON.parse(serializedGame);
    const game = normalizeGameState(parsedGame);
    if (game) {
      return game;
    }
  } catch (error) {
    if (!(error instanceof SyntaxError)) {
      throw error;
    }
  }

  localStorage.removeItem(GAME_STORAGE_KEY);
  return null;
}

export default App;
