import { Button, Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import type { RackWordMatch, RackWordSearchResult } from '../../scrabbleRules';

type HelpDialogProps = {
  results: RackWordSearchResult | null;
  includeBoardTiles: boolean;
  isLoading?: boolean;
  error?: string | null;
  onIncludeBoardTiles: () => void;
  onRackOnly: () => void;
  onClose: () => void;
};

function renderWord(match: RackWordMatch) {
  const blankPositions = new Set(match.blankLetterIndices);
  const boardPositions = new Set(match.boardLetterIndices ?? []);
  const boardBlankPositions = new Set(match.boardBlankLetterIndices ?? []);
  const occurrences = new Map<string, number>();

  return [...match.word].map((letter, position) => {
    const occurrence = occurrences.get(letter) ?? 0;
    occurrences.set(letter, occurrence + 1);
    const key = `${letter}-${occurrence}`;
    if (blankPositions.has(position)) {
      return (
        <strong
          role="img"
          aria-label={`${letter}, blank from current rack`}
          className="rounded bg-[#f5d8e7] px-0.5 text-[#8a2858] ring-1 ring-[#c95a91]"
          key={key}
        >
          {letter}
        </strong>
      );
    }
    if (boardBlankPositions.has(position)) {
      return (
        <span
          role="img"
          aria-label={`${letter}, board blank`}
          className="rounded bg-[#dcecf7] px-0.5 text-[#285b7a] ring-1 ring-[#78a8c8]"
          key={key}
        >
          {letter}
        </span>
      );
    }
    if (boardPositions.has(position)) {
      return (
        <span
          role="img"
          aria-label={`${letter}, board tile`}
          className="rounded bg-[#dcecf7] px-0.5 text-[#285b7a] ring-1 ring-[#78a8c8]"
          key={key}
        >
          {letter}
        </span>
      );
    }
    return <span key={key}>{letter}</span>;
  });
}

export default function HelpDialog({
  results,
  includeBoardTiles,
  isLoading = false,
  error = null,
  onIncludeBoardTiles,
  onRackOnly,
  onClose,
}: HelpDialogProps) {
  return (
    <ModalOverlay
      className="fixed inset-0 z-20 grid place-items-center bg-black/35 p-3 backdrop-blur-[2px] landscape:p-2"
      isDismissable
      isOpen={results !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Modal className="w-full max-w-sm landscape:max-w-2xl">
        <Dialog className="flex max-h-[85vh] flex-col overflow-hidden rounded-2xl border border-[#d9d3c4] bg-[#fffefa] px-6 pt-6 pb-8 shadow-[0_20px_46px_rgba(47,47,47,0.2)] landscape:max-h-[96vh] landscape:px-4 landscape:pt-3 landscape:pb-3">
          <Heading className="text-xl font-semibold text-[#765050] landscape:text-lg" slot="title">
            {includeBoardTiles ? 'Words from rack and board' : 'Words from your tiles'}
          </Heading>
          <p className="mt-2 text-sm text-[#665b5b] landscape:mt-1 landscape:text-xs">
            Showing {results?.matches.length ?? 0} of {results?.totalMatches ?? 0} matching words.
          </p>
          {isLoading && (
            <p
              aria-live="polite"
              role="status"
              className="mt-3 flex items-center gap-2 rounded-lg bg-[#f2eaea] p-3 text-sm font-semibold text-[#765050]"
            >
              <span
                aria-hidden="true"
                className="h-4 w-4 animate-spin rounded-full border-2 border-[#765050]/30 border-t-[#765050]"
              />
              Finding words from the rack and board…
            </p>
          )}
          {error && (
            <p
              role="alert"
              className="mt-3 rounded-lg bg-[#f2eaea] p-3 text-sm font-semibold text-[#8a2858]"
            >
              {error}
            </p>
          )}
          <p className="mt-1 text-xs text-[#665b5b] landscape:hidden">
            Ranked by score. Bold pink letters use blanks from the current rack; blue letters are
            board tiles, including board blanks. Bingos: {results?.bingoCount ?? 0}. Includes the
            50-point bingo bonus and board letter/word premiums.
          </p>
          {includeBoardTiles && (
            <p className="mt-2 flex gap-3 text-xs text-[#665b5b] landscape:mt-1">
              <span>
                <span className="mr-1 rounded bg-[#dcecf7] px-1 text-[#285b7a] ring-1 ring-[#78a8c8]">
                  A
                </span>
                board tile
              </span>
              <span>
                <span className="mr-1 rounded bg-[#f5d8e7] px-1 font-bold text-[#8a2858] ring-1 ring-[#c95a91]">
                  A
                </span>
                rack blank
              </span>
            </p>
          )}
          {results?.matches.length ? (
            <ol
              aria-label="Matching words"
              className="mt-3 min-h-0 flex-1 divide-y divide-[#d9d3c4] overflow-y-auto rounded-lg border border-[#d9d3c4]"
            >
              {results.matches.map((match) => (
                <li className="flex items-center justify-between px-3 py-2" key={match.word}>
                  <span className="font-semibold uppercase text-[#765050]">
                    {renderWord(match)}
                  </span>
                  <span className="text-sm text-[#665b5b]">{match.points} pts</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-4 rounded-lg bg-[#f2eaea] p-3 text-sm text-[#665b5b]">
              {includeBoardTiles
                ? 'No valid dictionary words can be made from your rack and board.'
                : 'No words can be made from your rack.'}
            </p>
          )}
          <div className="mt-5 grid shrink-0 gap-2 landscape:mt-2 landscape:grid-cols-2">
            {!includeBoardTiles ? (
              <Button
                className="w-full rounded-xl bg-[#765050] px-4 py-2 font-semibold text-white outline-none hover:bg-[#624141] focus-visible:ring-2 focus-visible:ring-[#765050]"
                isDisabled={isLoading}
                onPress={onIncludeBoardTiles}
              >
                {isLoading ? 'Finding words…' : 'Include board tiles'}
              </Button>
            ) : (
              <Button
                className="w-full rounded-xl border border-[#765050] px-4 py-2 font-semibold text-[#765050] outline-none hover:bg-[#f2eaea] focus-visible:ring-2 focus-visible:ring-[#765050]"
                onPress={onRackOnly}
              >
                Rack only
              </Button>
            )}
            <Button
              className="w-full rounded-xl border border-[#765050] px-4 py-2 font-semibold text-[#765050] outline-none hover:bg-[#f2eaea] focus-visible:ring-2 focus-visible:ring-[#765050]"
              onPress={onClose}
            >
              Close
            </Button>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
