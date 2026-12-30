// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { GameState } from '../game';
import GameResult from './GameResult';

afterEach(cleanup);

const game = (scores: number[], reason: 'went-out' | 'scoreless-turns'): GameState => ({
  players: scores.map((score, index) => ({ id: index + 1, score, rack: [] })),
  currentPlayerIndex: 0,
  tileBag: [],
  placedTiles: [],
  pendingTileIds: [],
  consecutiveScorelessTurns: 0,
  gameOver: { reason },
});

describe('GameResult', () => {
  it('announces a single winner and the went-out reason', () => {
    render(<GameResult game={game([42, 30], 'went-out')} />);

    expect(screen.getByRole('heading', { name: 'Player 1 wins!' })).toBeTruthy();
    expect(screen.getByText('A player used all their tiles with the bag empty.')).toBeTruthy();
  });

  it('announces a tie and the scoreless-turns reason', () => {
    render(<GameResult game={game([42, 42], 'scoreless-turns')} />);

    expect(screen.getByRole('heading', { name: "It's a tie!" })).toBeTruthy();
    expect(screen.getByText('The game ended after six consecutive scoreless turns.')).toBeTruthy();
  });

  it('announces new individual and total records alongside the winner', () => {
    render(
      <GameResult
        game={game([100, 60], 'went-out')}
        newRecords={{
          individualScore: { score: 100, playerIds: [1] },
          totalScore: 160,
        }}
      />
    );

    expect(screen.getByRole('heading', { name: 'Player 1 wins!' })).toBeTruthy();
    expect(screen.getByText('New individual score record: Player 1 — 100 points')).toBeTruthy();
    expect(screen.getByText('New total game score record: 160 points')).toBeTruthy();
  });
});
