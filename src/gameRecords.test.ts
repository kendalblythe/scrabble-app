import { describe, expect, it } from 'vitest';
import { createNewGame } from './game';
import { updateGameRecords } from './gameRecords';

function gameWithScores(scores: [number, number]) {
  const game = createNewGame(2);
  return {
    ...game,
    players: game.players.map((player, index) => ({ ...player, score: scores[index] })),
  };
}

describe('updateGameRecords', () => {
  it('records new individual and total highs, including tied individual leaders', () => {
    const updated = updateGameRecords(gameWithScores([40, 40]), null);

    expect(updated).toEqual({
      highestIndividualScore: 40,
      highestTotalScore: 80,
      latestAchievements: {
        individualScore: { score: 40, playerIds: [1, 2] },
        totalScore: 80,
      },
    });
  });

  it('reports only the individual record when the total score is not a new high', () => {
    const previous = {
      highestIndividualScore: 30,
      highestTotalScore: 100,
      latestAchievements: { individualScore: null, totalScore: null },
    };
    const updated = updateGameRecords(gameWithScores([40, 40]), previous);

    expect(updated.highestIndividualScore).toBe(40);
    expect(updated.highestTotalScore).toBe(100);
    expect(updated.latestAchievements).toEqual({
      individualScore: { score: 40, playerIds: [1, 2] },
      totalScore: null,
    });
  });

  it('reports only the total record when the individual score ties its high', () => {
    const previous = {
      highestIndividualScore: 40,
      highestTotalScore: 70,
      latestAchievements: { individualScore: null, totalScore: null },
    };
    const updated = updateGameRecords(gameWithScores([40, 40]), previous);

    expect(updated.highestIndividualScore).toBe(40);
    expect(updated.highestTotalScore).toBe(80);
    expect(updated.latestAchievements).toEqual({
      individualScore: null,
      totalScore: 80,
    });
  });

  it('clears the previous announcement when a game sets no new records', () => {
    const previous = {
      highestIndividualScore: 40,
      highestTotalScore: 80,
      latestAchievements: {
        individualScore: { score: 40, playerIds: [1] },
        totalScore: 80,
      },
    };
    const updated = updateGameRecords(gameWithScores([40, 40]), previous);

    expect(updated.latestAchievements).toEqual({
      individualScore: null,
      totalScore: null,
    });
  });
});
