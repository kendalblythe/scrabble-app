// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import BlankTileDialog from './BlankTileDialog';

afterEach(cleanup);

describe('BlankTileDialog', () => {
  it('offers board letters and reports the selected assignment', async () => {
    const user = userEvent.setup();
    const onAssign = vi.fn();
    render(<BlankTileDialog open onAssign={onAssign} />);

    expect(screen.getByRole('heading', { name: 'Choose a letter for the blank' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Use blank as Q' }));
    expect(onAssign).toHaveBeenCalledWith('Q');
  });
});
