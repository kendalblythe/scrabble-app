import { Button } from 'react-aria-components';
import type { GameState } from '../game';

export default function GameHeader({ game, onQuit }: { game: GameState; onQuit: () => void }) {
  const highestScore = Math.max(...game.players.map(({ score }) => score));
  return (
    <header className="game-header grid w-full max-w-(--game-board-size) grid-cols-[auto_minmax(0,1fr)_auto] items-center justify-self-center gap-2 max-sm:grid-cols-[minmax(0,1fr)_auto]">
      <h1 className="text-lg font-semibold text-[#765050] max-sm:col-span-2">Scrabble</h1>
      <ol aria-label="Scores" className="flex min-w-0 justify-center gap-1 max-sm:justify-start">
        {game.players.map((player, index) => {
          const isCurrentPlayer = !game.gameOver && index === game.currentPlayerIndex;
          const isWinner = game.gameOver !== null && player.score === highestScore;
          return (
            <li
              aria-current={isCurrentPlayer ? 'true' : undefined}
              aria-label={`Player ${player.id}, ${player.score} points${isCurrentPlayer ? ', current player' : ''}${isWinner ? ', winner' : ''}`}
              className={`flex min-w-0 items-center justify-center gap-1 rounded-lg border px-1.5 py-1 text-sm ${isWinner ? 'border-green-700 bg-green-50 font-semibold text-green-800 ring-1 ring-green-700' : isCurrentPlayer ? 'border-[#765050] bg-[#f2eaea] font-semibold text-[#765050]' : 'border-[#d9d3c4] bg-white/70 text-[#665b5b]'}`}
              key={player.id}
            >
              <span aria-hidden="true">P{player.id}</span>
              <span aria-hidden="true">{player.score}</span>
            </li>
          );
        })}
      </ol>
      <Button
        className={`cursor-pointer rounded-lg border px-2 py-1 text-sm font-semibold outline-none transition focus-visible:ring-2 ${game.gameOver ? 'border-green-700 bg-green-700 text-white hover:bg-green-800 focus-visible:ring-green-700' : 'border-[#765050] text-[#765050] hover:bg-[#f2eaea] focus-visible:ring-[#765050]'}`}
        onPress={onQuit}
      >
        {game.gameOver ? 'New game' : 'Quit'}
      </Button>
    </header>
  );
}
