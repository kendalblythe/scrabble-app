// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Rack from './Rack';

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(document, 'elementFromPoint');
});

describe('Rack component', () => {
  it('allows passing only when no tiles are pending', () => {
    const onPassTurn = vi.fn();
    const { rerender } = render(
      <Rack playerId={1} tiles={[]} onRackDrop={vi.fn()} onPassTurn={onPassTurn} />
    );
    const passButton = screen.getByRole('button', { name: 'Pass turn' });

    expect(passButton.hasAttribute('disabled')).toBe(false);
    fireEvent.click(passButton);
    expect(onPassTurn).toHaveBeenCalledOnce();

    rerender(
      <Rack playerId={1} tiles={[]} onRackDrop={vi.fn()} onPassTurn={onPassTurn} hasPendingTiles />
    );

    expect(screen.getByRole('button', { name: 'Pass turn' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Pass turn' }));
    expect(onPassTurn).toHaveBeenCalledOnce();
  });

  it('uses compact action labels and keeps the play score preview visible', () => {
    const onShuffle = vi.fn();
    const onFindWords = vi.fn();
    render(
      <Rack
        playerId={1}
        tiles={[
          { id: 'A-0', letter: 'A', points: 1 },
          { id: 'B-0', letter: 'B', points: 3 },
        ]}
        onRackDrop={vi.fn()}
        turnScore={10}
        onSubmitTurn={vi.fn()}
        onPassTurn={vi.fn()}
        onReturnTiles={vi.fn()}
        tileBagCount={20}
        onExchangeTiles={vi.fn()}
        onShuffle={onShuffle}
        onFindWords={onFindWords}
      />
    );

    expect(
      screen.getByRole('button', { name: 'Play word for 10 points and end turn' }).textContent
    ).toBe('Play');
    expect(screen.getByText('+10')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pass turn' }).textContent).toBe('Pass');
    expect(
      screen.getByRole('button', { name: 'Return all placed tiles to rack' }).textContent
    ).toBe('Return');
    expect(screen.getByRole('button', { name: 'Exchange tiles' }).textContent).toBe('Exchange');
    const rackRegion = within(screen.getByRole('region', { name: 'P1' }));
    expect(rackRegion.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Play',
      'Return',
      'Pass',
      'Exchange',
      'Shuffle',
      'Help',
    ]);
    const shuffleButton = rackRegion.getByRole('button', { name: 'Shuffle rack' });
    const helpButton = rackRegion.getByRole('button', { name: 'Find words from rack' });
    expect(shuffleButton.parentElement).toBe(helpButton.parentElement);
    expect(shuffleButton.parentElement?.className).toContain('max-sm:basis-full');
    fireEvent.click(screen.getByRole('button', { name: 'Shuffle rack' }));
    fireEvent.click(screen.getByRole('button', { name: 'Find words from rack' }));

    expect(onShuffle).toHaveBeenCalledOnce();
    expect(onFindWords).toHaveBeenCalledOnce();
  });

  it('keeps its height when empty', () => {
    render(<Rack playerId={1} tiles={[]} onRackDrop={vi.fn()} />);

    expect(screen.getByRole('list').style.minHeight).toBe('calc(var(--game-cell-size) + 1rem)');
  });

  it('disables shuffling when fewer than two tiles remain', () => {
    const onShuffle = vi.fn();
    render(
      <Rack
        playerId={1}
        tiles={[{ id: 'A-0', letter: 'A', points: 1 }]}
        onRackDrop={vi.fn()}
        onShuffle={onShuffle}
      />
    );
    const shuffleButton = screen.getByRole('button', { name: 'Shuffle rack' });

    expect(shuffleButton.hasAttribute('disabled')).toBe(true);
    fireEvent.click(shuffleButton);
    expect(onShuffle).not.toHaveBeenCalled();
  });

  it('reserves space for seven tiles when the rack is partially filled', () => {
    render(
      <Rack playerId={1} tiles={[{ id: 'A-0', letter: 'A', points: 1 }]} onRackDrop={vi.fn()} />
    );

    expect(screen.getByRole('list').style.gridTemplateColumns).toBe(
      'repeat(7, var(--game-cell-size))'
    );
  });

  it('renders the player rack and makes its tiles draggable', () => {
    let draggedTileId = '';
    let dragImageSize = 0;
    const dataTransfer = {
      effectAllowed: 'none',
      setData: (_format: string, value: string) => {
        draggedTileId = value;
      },
      setDragImage: (element: HTMLCanvasElement) => {
        dragImageSize = element.width;
      },
    };

    const { container } = render(
      <Rack playerId={2} tiles={[{ id: 'A-0', letter: 'A', points: 1 }]} onRackDrop={vi.fn()} />
    );

    const tile = screen.getByRole('listitem', { name: 'A, 1 points' });
    expect(screen.getByRole('heading', { name: 'P2' })).toBeTruthy();
    expect(tile.getAttribute('draggable')).toBe('true');

    fireEvent.dragStart(tile, { dataTransfer });

    expect(draggedTileId).toBe('A-0');
    expect(tile.style.opacity).toBe('0');
    expect(dataTransfer.effectAllowed).toBe('move');
    expect(dragImageSize).toBe(1);
    const preview = container.querySelector<HTMLElement>('[data-drag-preview]');
    expect(preview).not.toBeNull();
    expect(preview?.className).toContain('bg-[#e9e3ce]');
    expect(preview?.style.width).toBe('var(--game-cell-size)');

    fireEvent.dragEnd(tile);
    expect(container.querySelector('[data-drag-preview]')).toBeNull();
    expect(tile.style.opacity).toBe('');
  });

  it('reorders a dragged tile before or after the tile it is dropped on', () => {
    const onRackDrop = vi.fn();
    render(
      <Rack
        playerId={1}
        tiles={[
          { id: 'A-0', letter: 'A', points: 1 },
          { id: 'B-0', letter: 'B', points: 3 },
        ]}
        onRackDrop={onRackDrop}
      />
    );

    const targetTile = screen.getByRole('listitem', { name: 'B, 3 points' });
    vi.spyOn(targetTile, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 20, 20));
    const dropAt = (clientX: number) => {
      const event = new MouseEvent('drop', { bubbles: true, cancelable: true, clientX });
      Object.defineProperty(event, 'dataTransfer', { value: { getData: () => 'A-0' } });
      fireEvent(targetTile, event);
    };

    dropAt(15);
    dropAt(5);

    expect(onRackDrop.mock.calls).toEqual([
      ['A-0', 'B-0', true],
      ['A-0', 'B-0', false],
    ]);
  });

  it('appends a dragged tile when dropped in the empty rack area', () => {
    const onRackDrop = vi.fn();
    render(
      <Rack
        playerId={1}
        tiles={[
          { id: 'A-0', letter: 'A', points: 1 },
          { id: 'B-0', letter: 'B', points: 3 },
        ]}
        onRackDrop={onRackDrop}
      />
    );

    fireEvent.drop(screen.getByRole('list'), {
      dataTransfer: { getData: () => 'A-0' },
    });

    expect(onRackDrop).toHaveBeenCalledWith('A-0', null, false);
  });

  it('moves a tile to the board with a touch pointer without initiating page scrolling', () => {
    const onTileDrop = vi.fn();
    const { container } = render(
      <Rack
        playerId={1}
        tiles={[{ id: 'A-0', letter: 'A', points: 1 }]}
        onRackDrop={vi.fn()}
        onTileDrop={onTileDrop}
      />
    );
    const tile = screen.getByRole('listitem', { name: 'A, 1 points' });
    const boardCell = document.createElement('td');
    boardCell.dataset.boardCell = 'true';
    boardCell.dataset.row = '7';
    boardCell.dataset.column = '7';
    Object.defineProperty(document, 'elementFromPoint', {
      configurable: true,
      value: () => boardCell,
    });

    expect(tile.style.touchAction).toBe('none');
    fireEvent.pointerDown(tile, {
      pointerId: 1,
      pointerType: 'touch',
      isPrimary: true,
      clientX: 10,
      clientY: 10,
    });
    fireEvent.pointerMove(window, {
      pointerId: 1,
      pointerType: 'touch',
      clientX: 20,
      clientY: 20,
    });
    fireEvent.pointerUp(window, {
      pointerId: 1,
      pointerType: 'touch',
      clientX: 20,
      clientY: 20,
    });

    expect(onTileDrop).toHaveBeenCalledWith('A-0', 7, 7);
    expect(container.querySelector('[data-drag-preview]')).toBeNull();
  });

  it('cancels a touch drag without dropping the tile', () => {
    const onTileDrop = vi.fn();
    const { container } = render(
      <Rack
        playerId={1}
        tiles={[{ id: 'A-0', letter: 'A', points: 1 }]}
        onRackDrop={vi.fn()}
        onTileDrop={onTileDrop}
      />
    );
    const tile = screen.getByRole('listitem', { name: 'A, 1 points' });

    fireEvent.pointerDown(tile, {
      pointerId: 1,
      pointerType: 'touch',
      isPrimary: true,
      clientX: 10,
      clientY: 10,
    });
    fireEvent.pointerMove(window, {
      pointerId: 1,
      pointerType: 'touch',
      clientX: 20,
      clientY: 20,
    });
    expect(container.querySelector('[data-drag-preview]')).not.toBeNull();

    fireEvent.pointerCancel(window, {
      pointerId: 1,
      pointerType: 'touch',
      clientX: 20,
      clientY: 20,
    });

    expect(onTileDrop).not.toHaveBeenCalled();
    expect(container.querySelector('[data-drag-preview]')).toBeNull();
  });

  it('selects rack tiles for exchange and supports cancelling or confirming', () => {
    const onExchangeTiles = vi.fn();
    render(
      <Rack
        playerId={1}
        tiles={[
          { id: 'A-0', letter: 'A', points: 1 },
          { id: 'B-0', letter: 'B', points: 3 },
        ]}
        onRackDrop={vi.fn()}
        tileBagCount={20}
        onExchangeTiles={onExchangeTiles}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Exchange tiles' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select A tile for exchange' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select B tile for exchange' }));

    expect(
      screen
        .getByRole('button', { name: 'Deselect A tile for exchange' })
        .getAttribute('aria-pressed')
    ).toBe('true');
    expect(screen.getByRole('button', { name: 'Exchange 2 tiles' }).hasAttribute('disabled')).toBe(
      false
    );

    fireEvent.click(screen.getByRole('button', { name: 'Deselect A tile for exchange' }));
    expect(
      screen
        .getByRole('button', { name: 'Select A tile for exchange' })
        .getAttribute('aria-pressed')
    ).toBe('false');
    expect(screen.getByRole('button', { name: 'Exchange 1 tile' }).hasAttribute('disabled')).toBe(
      false
    );
    fireEvent.click(screen.getByRole('button', { name: 'Select A tile for exchange' }));

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onExchangeTiles).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Exchange tiles' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select A tile for exchange' }));
    fireEvent.click(screen.getByRole('button', { name: 'Exchange 1 tile' }));

    expect(onExchangeTiles).toHaveBeenCalledWith(['A-0']);
  });

  it.each([
    {
      tileBagCount: 6,
      hasPendingTiles: false,
    },
    {
      tileBagCount: 20,
      hasPendingTiles: true,
    },
  ])('disables exchange when tiles are unavailable', ({ tileBagCount, hasPendingTiles }) => {
    render(
      <Rack
        playerId={1}
        tiles={[{ id: 'A-0', letter: 'A', points: 1 }]}
        onRackDrop={vi.fn()}
        tileBagCount={tileBagCount}
        hasPendingTiles={hasPendingTiles}
        onExchangeTiles={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: 'Exchange tiles' }).hasAttribute('disabled')).toBe(
      true
    );
    expect(screen.queryByText('Return placed tiles before exchanging.')).toBeNull();
    if (!hasPendingTiles) {
      expect(screen.getByText('Exchange requires at least 7 tiles in the bag.')).toBeTruthy();
    }
  });
});
