// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import StartGameDialog from './StartGameDialog';

afterEach(cleanup);

describe('StartGameDialog', () => {
  it('reports player-count changes and starting a game', async () => {
    const user = userEvent.setup();
    const onPlayerCountChange = vi.fn();
    const onStart = vi.fn();
    render(
      <StartGameDialog
        open
        playerCount={2}
        onPlayerCountChange={onPlayerCountChange}
        onStart={onStart}
      />
    );

    await user.click(screen.getByRole('radio', { name: '3 players' }));
    expect(onPlayerCountChange).toHaveBeenCalledWith(3);

    await user.click(screen.getByRole('button', { name: 'Start game' }));
    expect(onStart).toHaveBeenCalledOnce();
  });
});
