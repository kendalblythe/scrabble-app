import type { GameState } from '../game';

export default function GameResult({ game }: { game: GameState }) {
  const highestScore = Math.max(...game.players.map(({ score }) => score));
  const winners = game.players.filter((player) => player.score === highestScore);
  const heading = winners.length === 1 ? `Player ${winners[0].id} wins!` : "It's a tie!";
  return (
    <section
      aria-label="Game result"
      className="game-rack-panel flex flex-wrap items-center justify-center gap-3 text-center"
    >
      <div>
        <h2 className="text-lg font-semibold text-green-800">{heading}</h2>
        <p className="text-sm text-[#665b5b]">
          {game.gameOver?.reason === 'went-out'
            ? 'A player used all their tiles with the bag empty.'
            : 'The game ended after six consecutive scoreless turns.'}
        </p>
      </div>
    </section>
  );
}
