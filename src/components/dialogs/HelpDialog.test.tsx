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
              boardLetterIndices: [0, 1],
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
    await user.click(within(dialog).getByRole('button', { name: 'Rack only' }));
    expect(onRackOnly).toHaveBeenCalledOnce();
  });
});
