import { useState } from 'react';
import {
  Button,
  Dialog,
  Heading,
  Modal,
  ModalOverlay,
  Radio,
  RadioGroup,
} from 'react-aria-components';
import Board from './components/Board/Board';
import Rack from './components/Rack/Rack';
import {
  assignBlankTile,
  BOARD_LETTERS,
  type BoardLetter,
  createNewGame,
  exchangeRackTiles,
  GAME_STORAGE_KEY,
  type GameState,
  isPlayerCount,
  movePendingTileOnBoard,
  normalizeGameState,
  PLAYER_COUNTS,
  type PlayerCount,
  passTurn,
  placeTileOnBoard,
  reorderRackTile,
  returnAllPendingTilesToRack,
  returnPendingTileToRack,
  shuffleCurrentRack,
} from './game';
import {
  evaluatePendingTurn,
  findRackWords,
  submitTurn,
  type RackWordSearchResult,
} from './scrabbleRules';

function App() {
  const [game, setGame] = useState<GameState | null>(readCurrentGame);
  const [selectedBlankTileId, setSelectedBlankTileId] = useState<string | null>(null);
  const [playerCount, setPlayerCount] = useState<PlayerCount>(2);
  const [rackWordResults, setRackWordResults] = useState<RackWordSearchResult | null>(null);
  const turnResult = game ? evaluatePendingTurn(game) : null;
  const unassignedBlankTileId = game?.placedTiles.find(
    ({ tile, assignedLetter }) =>
      tile.letter === 'blank' &&
      assignedLetter === undefined &&
      game.pendingTileIds.includes(tile.id)
  )?.tile.id;
  const blankTilePickerId = selectedBlankTileId ?? unassignedBlankTileId ?? null;
  const highestScore = game ? Math.max(...game.players.map(({ score }) => score)) : null;
  const winningPlayers =
    game?.gameOver && highestScore !== null
      ? game.players.filter((player) => player.score === highestScore)
      : [];
  const gameResultHeading =
    winningPlayers.length === 1 ? `Player ${winningPlayers[0].id} wins!` : "It's a tie!";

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

  const handleFindRackWords = () => {
    if (!game) {
      return;
    }

    const pendingTileIds = new Set(game.pendingTileIds);
    const pendingTiles = game.placedTiles
      .filter(({ tile }) => pendingTileIds.has(tile.id))
      .map(({ tile, assignedLetter }) =>
        tile.letter === 'blank' && assignedLetter !== undefined
          ? { ...tile, letter: assignedLetter }
          : tile
      );

    setRackWordResults(
      findRackWords([...game.players[game.currentPlayerIndex].rack, ...pendingTiles])
    );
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
          <header className="game-header grid w-full max-w-(--game-board-size) grid-cols-[auto_minmax(0,1fr)_auto] items-center justify-self-center gap-2 max-sm:grid-cols-[minmax(0,1fr)_auto]">
            <h1 className="text-lg font-semibold text-[#765050] max-sm:col-span-2">Scrabble</h1>
            <ol
              aria-label="Scores"
              className="flex min-w-0 justify-center gap-1 max-sm:justify-start"
            >
              {game.players.map((player, index) => {
                const isCurrentPlayer = !game.gameOver && index === game.currentPlayerIndex;
                const isWinner = game.gameOver !== null && player.score === highestScore;

                return (
                  <li
                    aria-current={isCurrentPlayer ? 'true' : undefined}
                    aria-label={`Player ${player.id}, ${player.score} points${
                      isCurrentPlayer ? ', current player' : ''
                    }${isWinner ? ', winner' : ''}`}
                    className={`flex min-w-0 items-center justify-center gap-1 rounded-lg border px-1.5 py-1 text-sm ${
                      isWinner
                        ? 'border-green-700 bg-green-50 font-semibold text-green-800 ring-1 ring-green-700'
                        : isCurrentPlayer
                          ? 'border-[#765050] bg-[#f2eaea] font-semibold text-[#765050]'
                          : 'border-[#d9d3c4] bg-white/70 text-[#665b5b]'
                    }`}
                    key={player.id}
                  >
                    <span aria-hidden="true">P{player.id}</span>
                    <span aria-hidden="true">{player.score}</span>
                  </li>
                );
              })}
            </ol>
            <Button
              className={`cursor-pointer rounded-lg border px-2 py-1 text-sm font-semibold outline-none transition focus-visible:ring-2 ${
                game.gameOver
                  ? 'border-green-700 bg-green-700 text-white hover:bg-green-800 focus-visible:ring-green-700'
                  : 'border-[#765050] text-[#765050] hover:bg-[#f2eaea] focus-visible:ring-[#765050]'
              }`}
              onPress={quitGame}
            >
              {game.gameOver ? 'New game' : 'Quit'}
            </Button>
          </header>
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
            <section
              aria-label="Game result"
              className="game-rack-panel flex flex-wrap items-center justify-center gap-3 text-center"
            >
              <div>
                <h2 className="text-lg font-semibold text-green-800">{gameResultHeading}</h2>
                <p className="text-sm text-[#665b5b]">
                  {game.gameOver.reason === 'went-out'
                    ? 'A player used all their tiles with the bag empty.'
                    : 'The game ended after six consecutive scoreless turns.'}
                </p>
              </div>
            </section>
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
              onFindWords={handleFindRackWords}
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
      <ModalOverlay
        className="fixed inset-0 z-10 grid place-items-center bg-black/35 p-3 backdrop-blur-[2px]"
        isDismissable={false}
        isOpen={game === null}
      >
        <Modal className="w-full max-w-sm">
          <Dialog className="rounded-2xl border border-[#d9d3c4] bg-[#fffefa] p-6 shadow-[0_20px_46px_rgba(47,47,47,0.2)]">
            <Heading className="text-2xl font-semibold text-[#765050]" slot="title">
              Start a game
            </Heading>
            <p className="mt-2 text-sm text-[#665b5b]">How many players?</p>
            <RadioGroup
              aria-label="Number of players"
              className="mt-4 grid gap-2"
              value={String(playerCount)}
              onChange={(value) => {
                const count = Number(value);
                if (isPlayerCount(count)) {
                  setPlayerCount(count);
                }
              }}
            >
              {PLAYER_COUNTS.map((count) => (
                <Radio
                  className="group flex cursor-pointer items-center gap-3 rounded-xl border border-[#d9d3c4] p-3 text-[#765050] outline-none transition data-selected:border-[#765050] data-selected:bg-[#f2eaea] focus-visible:ring-2 focus-visible:ring-[#765050]"
                  key={count}
                  value={String(count)}
                >
                  <span className="grid size-5 place-items-center rounded-full border border-[#ab9999] group-data-selected:border-[#765050]">
                    <span className="size-2.5 rounded-full bg-[#765050] opacity-0 group-data-selected:opacity-100" />
                  </span>
                  {count} players
                </Radio>
              ))}
            </RadioGroup>
            <Button
              className="mt-5 w-full cursor-pointer rounded-xl bg-[#765050] px-4 py-3 font-semibold text-white outline-none transition hover:bg-[#624141] focus-visible:ring-2 focus-visible:ring-[#765050] focus-visible:ring-offset-2"
              onPress={startGame}
            >
              Start game
            </Button>
          </Dialog>
        </Modal>
      </ModalOverlay>
      <ModalOverlay
        className="fixed inset-0 z-20 grid place-items-center bg-black/35 p-3 backdrop-blur-[2px]"
        isDismissable={false}
        isOpen={blankTilePickerId !== null}
      >
        <Modal className="w-full max-w-sm">
          <Dialog className="rounded-2xl border border-[#d9d3c4] bg-[#fffefa] p-6 shadow-[0_20px_46px_rgba(47,47,47,0.2)]">
            <Heading className="text-xl font-semibold text-[#765050]" slot="title">
              Choose a letter for the blank
            </Heading>
            <p className="mt-2 text-sm text-[#665b5b]">
              A blank tile is worth zero points. You can change its letter until you play the turn.
            </p>
            <div className="mt-4 grid grid-cols-7 gap-1">
              {BOARD_LETTERS.map((letter) => (
                <Button
                  aria-label={`Use blank as ${letter}`}
                  className="rounded-lg border border-[#d9d3c4] py-2 font-semibold text-[#765050] outline-none hover:bg-[#f2eaea] focus-visible:ring-2 focus-visible:ring-[#765050]"
                  key={letter}
                  onPress={() => handleBlankAssignment(letter)}
                >
                  {letter}
                </Button>
              ))}
            </div>
          </Dialog>
        </Modal>
      </ModalOverlay>
      <ModalOverlay
        className="fixed inset-0 z-20 grid place-items-center bg-black/35 p-3 backdrop-blur-[2px]"
        isDismissable
        isOpen={rackWordResults !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) {
            setRackWordResults(null);
          }
        }}
      >
        <Modal className="w-full max-w-sm">
          <Dialog className="max-h-[85vh] overflow-hidden rounded-2xl border border-[#d9d3c4] bg-[#fffefa] p-6 shadow-[0_20px_46px_rgba(47,47,47,0.2)]">
            <Heading className="text-xl font-semibold text-[#765050]" slot="title">
              Words from your tiles
            </Heading>
            <p className="mt-2 text-sm text-[#665b5b]">
              Showing {rackWordResults?.matches.length ?? 0} of {rackWordResults?.totalMatches ?? 0}{' '}
              matching words.
            </p>
            <p className="mt-1 text-xs text-[#665b5b]">
              Ranked by length, then score. Letters in bold use blanks. Includes the 50-point bingo
              bonus; board bonuses aren&apos;t included.
            </p>
            {rackWordResults?.matches.length ? (
              <ol
                aria-label="Matching words"
                className="mt-3 max-h-[55vh] divide-y divide-[#d9d3c4] overflow-y-auto rounded-lg border border-[#d9d3c4]"
              >
                {rackWordResults.matches.map(({ word, points, blankLetterIndices }) => (
                  <li className="flex items-center justify-between px-3 py-2" key={word}>
                    <span className="font-semibold uppercase text-[#765050]">
                      {renderRackWordLetters(word, blankLetterIndices)}
                    </span>
                    <span className="text-sm text-[#665b5b]">{points} pts</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-4 rounded-lg bg-[#f2eaea] p-3 text-sm text-[#665b5b]">
                No words can be made from your rack.
              </p>
            )}
            <Button
              className="mt-5 w-full rounded-xl border border-[#765050] px-4 py-2 font-semibold text-[#765050] outline-none hover:bg-[#f2eaea] focus-visible:ring-2 focus-visible:ring-[#765050]"
              onPress={() => setRackWordResults(null)}
            >
              Close
            </Button>
          </Dialog>
        </Modal>
      </ModalOverlay>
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

/** Renders each rack-word letter and emphasizes letters supplied by blank tiles. */
function renderRackWordLetters(word: string, blankLetterIndices: number[]) {
  const blankPositions = new Set(blankLetterIndices);
  const letterOccurrences = new Map<string, number>();
  let position = 0;

  return [...word].map((letter) => {
    const occurrence = letterOccurrences.get(letter) ?? 0;
    letterOccurrences.set(letter, occurrence + 1);

    const isBlank = blankPositions.has(position);
    position += 1;
    const key = `${isBlank ? 'blank' : 'tile'}-${letter}-${occurrence}`;

    return isBlank ? (
      <strong key={key}>{letter}</strong>
    ) : (
      <span key={key}>{letter}</span>
    );
  });
}

export default App;
