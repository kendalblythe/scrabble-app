import type { GameState } from './game';

export const GAME_RECORDS_STORAGE_KEY = 'scrabble-game-records';

export type GameRecordAchievements = {
  individualScore: { score: number; playerIds: number[] } | null;
  totalScore: number | null;
};

export type GameRecords = {
  highestIndividualScore: number;
  highestTotalScore: number;
  latestAchievements: GameRecordAchievements;
};

function isGameRecordAchievements(value: unknown): value is GameRecordAchievements {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('individualScore' in value) ||
    !('totalScore' in value)
  ) {
    return false;
  }

  const individualScore = value.individualScore;
  const totalScore = value.totalScore;
  return (
    (individualScore === null ||
      (typeof individualScore === 'object' &&
        individualScore !== null &&
        'score' in individualScore &&
        'playerIds' in individualScore &&
        typeof individualScore.score === 'number' &&
        Number.isSafeInteger(individualScore.score) &&
        Array.isArray(individualScore.playerIds) &&
        individualScore.playerIds.every(
          (playerId) => typeof playerId === 'number' && Number.isSafeInteger(playerId)
        ))) &&
    (totalScore === null || (typeof totalScore === 'number' && Number.isSafeInteger(totalScore)))
  );
}

function isGameRecords(value: unknown): value is GameRecords {
  return (
    typeof value === 'object' &&
    value !== null &&
    'highestIndividualScore' in value &&
    typeof value.highestIndividualScore === 'number' &&
    Number.isSafeInteger(value.highestIndividualScore) &&
    'highestTotalScore' in value &&
    typeof value.highestTotalScore === 'number' &&
    Number.isSafeInteger(value.highestTotalScore) &&
    'latestAchievements' in value &&
    isGameRecordAchievements(value.latestAchievements)
  );
}

export function readGameRecords(): GameRecords | null {
  const serializedRecords = localStorage.getItem(GAME_RECORDS_STORAGE_KEY);
  if (!serializedRecords) {
    return null;
  }

  try {
    const parsedRecords: unknown = JSON.parse(serializedRecords);
    if (isGameRecords(parsedRecords)) {
      return parsedRecords;
    }
  } catch (error) {
    if (!(error instanceof SyntaxError)) {
      throw error;
    }
  }

  localStorage.removeItem(GAME_RECORDS_STORAGE_KEY);
  return null;
}

export function updateGameRecords(game: GameState, previous: GameRecords | null): GameRecords {
  const highestIndividualScore = Math.max(...game.players.map(({ score }) => score));
  const highestTotalScore = game.players.reduce((total, { score }) => total + score, 0);
  const individualRecord = highestIndividualScore > (previous?.highestIndividualScore ?? 0);
  const totalRecord = highestTotalScore > (previous?.highestTotalScore ?? 0);

  return {
    highestIndividualScore: Math.max(previous?.highestIndividualScore ?? 0, highestIndividualScore),
    highestTotalScore: Math.max(previous?.highestTotalScore ?? 0, highestTotalScore),
    latestAchievements: {
      individualScore: individualRecord
        ? {
            score: highestIndividualScore,
            playerIds: game.players
              .filter(({ score }) => score === highestIndividualScore)
              .map(({ id }) => id),
          }
        : null,
      totalScore: totalRecord ? highestTotalScore : null,
    },
  };
}
