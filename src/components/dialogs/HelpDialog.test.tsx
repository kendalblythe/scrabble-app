// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import HelpDialog from './HelpDialog';

afterEach(cleanup);

const rackResults = {
  matches: [{ word: 'cats', points: 6, blankLetterIndices: [] }],
  totalMatches: 1,
  bingoCount: 0,
};

describe('HelpDialog', () => {
  it('renders rack-only results and includes board tiles', async () => {
    const user = userEvent.setup();
    const onIncludeBoardTiles = vi.fn();
    render(
      <HelpDialog
        results={rackResults}
        includeBoardTiles={false}
        onIncludeBoardTiles={onIncludeBoardTiles}
        onRackOnly={vi.fn()}
        onClose={vi.fn()}
      />
    );

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Words from your tiles' })).toBeTruthy();
    expect(within(dialog).getByRole('list', { name: 'Matching words' }).textContent).toContain(
      'cats6 pts'
    );
    await user.click(within(dialog).getByRole('button', { name: 'Include board tiles' }));
    expect(onIncludeBoardTiles).toHaveBeenCalledOnce();
  });

  it('renders board-aware highlighting and rack-only action', async () => {
    const user = userEvent.setup();
    const onRackOnly = vi.fn();
    render(
      <HelpDialog
        results={{
          matches: [
            {
              word: 'cats',
              points: 6,
              blankLetterIndices: [3],
              boardLetterIndices: [1],
              boardBlankLetterIndices: [0],
            },
          ],
          totalMatches: 1,
          bingoCount: 0,
        }}
        includeBoardTiles
        onIncludeBoardTiles={vi.fn()}
        onRackOnly={onRackOnly}
        onClose={vi.fn()}
      />
    );

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Words from rack and board' })).toBeTruthy();
    expect(within(dialog).getByText('board tile')).toBeTruthy();
    const wordItem = within(dialog).getByRole('listitem');
    expect(within(wordItem).getByLabelText('c, board blank').className).toContain('bg-[#dcecf7]');
    expect(within(wordItem).getByLabelText('a, board tile').className).toContain('bg-[#dcecf7]');
    expect(within(wordItem).getByLabelText('s, blank from current rack').tagName).toBe('STRONG');
    expect(within(wordItem).getByLabelText('s, blank from current rack').className).toContain(
      'bg-[#f5d8e7]'
    );
    expect(
      within(dialog).getByText(/Bold pink letters use blanks from the current rack/)
    ).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Rack only' }));
    expect(onRackOnly).toHaveBeenCalledOnce();
  });

  it('shows a busy indicator while board words are being calculated', () => {
    render(
      <HelpDialog
        results={rackResults}
        includeBoardTiles={false}
        isLoading
        onIncludeBoardTiles={vi.fn()}
        onRackOnly={vi.fn()}
        onClose={vi.fn()}
      />
    );

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('status').textContent).toContain(
      'Finding words from the rack and board'
    );
    expect(
      (within(dialog).getByRole('button', { name: 'Finding words…' }) as HTMLButtonElement).disabled
    ).toBe(true);
  });

  it('shows a recoverable error when board word calculation fails', () => {
    render(
      <HelpDialog
        results={rackResults}
        includeBoardTiles={false}
        error="Board word search could not finish. Please try again."
        onIncludeBoardTiles={vi.fn()}
        onRackOnly={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByRole('alert').textContent).toContain('Please try again');
    expect(
      (
        within(screen.getByRole('dialog')).getByRole('button', {
          name: 'Include board tiles',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(false);
  });
});
