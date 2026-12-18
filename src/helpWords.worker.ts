import type { Tile } from './game';
import type { PlacedTile } from './game';
import { findBoardAndRackWords, findRackWords } from './scrabbleRules';

type HelpWordsRequest = {
  requestId: number;
  boardTiles: PlacedTile[];
  rackTiles: Tile[];
};

const workerScope = globalThis as unknown as {
  addEventListener: (
    type: 'message',
    listener: (event: MessageEvent<HelpWordsRequest>) => void
  ) => void;
  postMessage: (message: unknown) => void;
};

workerScope.addEventListener('message', (event) => {
  const { requestId, boardTiles, rackTiles } = event.data;
  workerScope.postMessage({
    requestId,
    rack: findRackWords(rackTiles),
    board: findBoardAndRackWords(boardTiles, rackTiles),
  });
});
