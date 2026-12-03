import { useEffect, useState } from 'react';
import { Button } from 'react-aria-components';
import { RACK_SIZE, type Tile as TileData } from '../../game';
import usePointerTileDrag from '../../hooks/usePointerTileDrag';
import Tile from '../Tile/Tile';

type RackProps = {
  playerId: number;
  tiles: TileData[];
  onRackDrop: (tileId: string, targetTileId: string | null, insertAfter: boolean) => void;
  onTileDrop?: (tileId: string, row: number, column: number) => void;
  turnScore?: number | null;
  onSubmitTurn?: () => void;
  onPassTurn?: () => void;
  onShuffle?: () => void;
  onFindWords?: () => void;
  hasPendingTiles?: boolean;
  onReturnTiles?: () => void;
  tileBagCount?: number;
  onExchangeTiles?: (tileIds: string[]) => void;
};

function Rack({
  playerId,
  tiles,
  onRackDrop,
  onTileDrop,
  turnScore,
  onSubmitTurn,
  onPassTurn,
  onShuffle,
  onFindWords,
  hasPendingTiles,
  onReturnTiles,
  tileBagCount = 0,
  onExchangeTiles,
}: RackProps) {
  const [draggedTile, setDraggedTile] = useState<{
    tile: TileData;
    x: number;
    y: number;
  } | null>(null);
  const [isSelectingExchange, setIsSelectingExchange] = useState(false);
  const [selectedExchangeTileIds, setSelectedExchangeTileIds] = useState<string[]>([]);
  const scorePreview = turnScore ?? null;
  const hasValidPlay = scorePreview !== null;
  const canExchange = tileBagCount >= RACK_SIZE && !hasPendingTiles;
  const pointerDrag = usePointerTileDrag((tileId, target, x) => {
    const boardCell = target.closest<HTMLElement>('[data-board-cell]');
    if (boardCell && onTileDrop) {
      onTileDrop(tileId, Number(boardCell.dataset.row), Number(boardCell.dataset.column));
      return;
    }

    const targetTile = target.closest<HTMLElement>('[data-rack-tile]');
    if (targetTile) {
      if (targetTile.dataset.rackTileId !== tileId) {
        const { left, width } = targetTile.getBoundingClientRect();
        onRackDrop(tileId, targetTile.dataset.rackTileId ?? null, x > left + width / 2);
      }

      return;
    }

    if (target.closest('[data-rack-list]')) {
      onRackDrop(tileId, null, false);
    }
  });
  const pointerDraggedTile = pointerDrag.drag?.isDragging
    ? tiles.find(({ id }) => id === pointerDrag.drag?.tileId)
    : undefined;
  const previewTile = pointerDraggedTile ?? draggedTile?.tile;

  const toggleExchangeTile = (tileId: string) => {
    setSelectedExchangeTileIds((selectedTileIds) =>
      selectedTileIds.includes(tileId)
        ? selectedTileIds.filter((selectedTileId) => selectedTileId !== tileId)
        : [...selectedTileIds, tileId]
    );
  };

  const cancelExchange = () => {
    setIsSelectingExchange(false);
    setSelectedExchangeTileIds([]);
  };

  const exchangeSelectedTiles = () => {
    if (!canExchange || selectedExchangeTileIds.length === 0 || !onExchangeTiles) {
      return;
    }

    onExchangeTiles(selectedExchangeTileIds);
    cancelExchange();
  };

  useEffect(() => {
    const clearDraggedTile = () => setDraggedTile(null);
    window.addEventListener('drop', clearDraggedTile);
    window.addEventListener('dragend', clearDraggedTile);

    return () => {
      window.removeEventListener('drop', clearDraggedTile);
      window.removeEventListener('dragend', clearDraggedTile);
    };
  }, []);

  return (
    <>
      <section
        aria-label={`P${playerId}`}
        className="game-rack-panel flex flex-wrap items-center gap-2 max-sm:grid max-sm:grid-cols-[max-content_minmax(0,1fr)] max-sm:justify-start sm:justify-center"
      >
        <h2 className="text-base font-semibold text-[#765050]">P{playerId}</h2>
        <ul
          className="grid justify-self-start gap-1 rounded-lg bg-[#765050] p-2"
          data-rack-list
          style={{
            gridTemplateColumns: `repeat(${RACK_SIZE}, var(--game-cell-size))`,
            minHeight: 'calc(var(--game-cell-size) + 1rem)',
          }}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const draggedTileId = event.dataTransfer.getData('text/plain');
            if (draggedTileId) {
              onRackDrop(draggedTileId, null, false);
            }
          }}
        >
          {tiles.map((tile) => (
            <li
              aria-label={`${tile.letter === 'blank' ? 'Blank tile' : tile.letter}, ${tile.points} points`}
              draggable={!isSelectingExchange}
              data-rack-tile
              data-rack-tile-id={tile.id}
              key={tile.id}
              style={{
                opacity:
                  draggedTile?.tile.id === tile.id || pointerDraggedTile?.id === tile.id
                    ? 0
                    : undefined,
                touchAction: isSelectingExchange ? undefined : 'none',
              }}
              onPointerDown={(event) => {
                if (!isSelectingExchange) {
                  pointerDrag.startDrag(tile.id, event);
                }
              }}
              onDrag={(event) => {
                if (!isSelectingExchange) {
                  setDraggedTile({ tile, x: event.clientX, y: event.clientY });
                }
              }}
              onDragOver={(event) => event.preventDefault()}
              onDragEnd={() => setDraggedTile(null)}
              onDrop={(event) => {
                event.preventDefault();
                event.stopPropagation();
                const draggedTileId = event.dataTransfer.getData('text/plain');
                if (!draggedTileId || draggedTileId === tile.id) {
                  return;
                }

                const { left, width } = event.currentTarget.getBoundingClientRect();
                const insertAfter = event.clientX > left + width / 2;
                onRackDrop(draggedTileId, tile.id, insertAfter);
              }}
              onDragStart={(event) => {
                event.dataTransfer.setData('text/plain', tile.id);
                event.dataTransfer.effectAllowed = 'move';
                const transparentImage = document.createElement('canvas');
                transparentImage.width = 1;
                transparentImage.height = 1;
                event.dataTransfer.setDragImage(transparentImage, 0, 0);
                setDraggedTile({ tile, x: event.clientX, y: event.clientY });
              }}
            >
              {isSelectingExchange ? (
                <Button
                  aria-label={`${selectedExchangeTileIds.includes(tile.id) ? 'Deselect' : 'Select'} ${tile.letter === 'blank' ? 'blank tile' : `${tile.letter} tile`} for exchange`}
                  aria-pressed={selectedExchangeTileIds.includes(tile.id)}
                  className={`grid size-full place-items-center rounded-md p-0 outline-none focus-visible:ring-2 focus-visible:ring-[#765050] ${
                    selectedExchangeTileIds.includes(tile.id) ? 'ring-2 ring-green-700' : ''
                  }`}
                  onPress={() => toggleExchangeTile(tile.id)}
                >
                  <Tile tile={tile} variant="rack" />
                </Button>
              ) : (
                <Tile tile={tile} variant="rack" />
              )}
            </li>
          ))}
        </ul>
        {(onSubmitTurn ||
          onPassTurn ||
          onReturnTiles ||
          onExchangeTiles ||
          onShuffle ||
          onFindWords) && (
          <div className="flex min-w-0 flex-col items-start gap-2 max-sm:col-start-2 max-sm:w-full">
            {isSelectingExchange ? (
              <>
                <p aria-live="polite" className="text-sm text-[#665b5b]">
                  Select tiles to exchange ({selectedExchangeTileIds.length} selected).
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    aria-label={`Exchange ${selectedExchangeTileIds.length} ${
                      selectedExchangeTileIds.length === 1 ? 'tile' : 'tiles'
                    }`}
                    className="shrink-0 rounded-lg bg-green-700 px-2 py-2 text-sm font-semibold text-white outline-none transition hover:bg-green-800 focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:border disabled:border-[#765050] disabled:bg-transparent disabled:text-[#765050] disabled:opacity-50 disabled:hover:bg-transparent"
                    isDisabled={selectedExchangeTileIds.length === 0}
                    onPress={exchangeSelectedTiles}
                  >
                    Exchange
                  </Button>
                  <Button
                    className="shrink-0 rounded-lg border border-[#765050] px-2 py-2 text-sm font-semibold text-[#765050] outline-none transition hover:bg-[#f2eaea] focus-visible:ring-2 focus-visible:ring-[#765050] focus-visible:ring-offset-2"
                    onPress={cancelExchange}
                  >
                    Cancel
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
                {onSubmitTurn && (
                  <div className="flex items-center gap-1">
                    <Button
                      aria-label={
                        hasValidPlay
                          ? `Play word for ${scorePreview} points and end turn`
                          : 'Play word, valid play required'
                      }
                      className="shrink-0 rounded-lg bg-green-700 px-2 py-2 text-sm font-semibold text-white outline-none transition hover:bg-green-800 focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:border disabled:border-[#765050] disabled:bg-transparent disabled:text-[#765050] disabled:opacity-50 disabled:hover:bg-transparent"
                      isDisabled={!hasValidPlay}
                      onPress={onSubmitTurn}
                    >
                      Play
                    </Button>
                    {hasValidPlay && (
                      <span
                        aria-hidden="true"
                        className="rounded-full bg-green-50 px-1.5 py-1 text-xs font-semibold text-green-800"
                      >
                        +{scorePreview}
                      </span>
                    )}
                  </div>
                )}
                {onReturnTiles && (
                  <Button
                    aria-label="Return all placed tiles to rack"
                    className="shrink-0 rounded-lg border border-[#765050] px-2 py-2 text-sm font-semibold text-[#765050] outline-none transition hover:bg-[#f2eaea] focus-visible:ring-2 focus-visible:ring-[#765050] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
                    isDisabled={!hasPendingTiles}
                    onPress={onReturnTiles}
                  >
                    Return
                  </Button>
                )}
                {onPassTurn && (
                  <Button
                    aria-label="Pass turn"
                    className="shrink-0 rounded-lg border border-[#765050] px-2 py-2 text-sm font-semibold text-[#765050] outline-none transition hover:bg-[#f2eaea] focus-visible:ring-2 focus-visible:ring-[#765050] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
                    isDisabled={hasPendingTiles}
                    onPress={onPassTurn}
                  >
                    Pass
                  </Button>
                )}
                {onExchangeTiles && (
                  <Button
                    aria-label="Exchange tiles"
                    className="shrink-0 rounded-lg border border-[#765050] px-2 py-2 text-sm font-semibold text-[#765050] outline-none transition hover:bg-[#f2eaea] focus-visible:ring-2 focus-visible:ring-[#765050] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
                    isDisabled={!canExchange}
                    onPress={() => {
                      setSelectedExchangeTileIds([]);
                      setIsSelectingExchange(true);
                    }}
                  >
                    Exchange
                  </Button>
                )}
                {(onShuffle || onFindWords) && (
                  <div className="contents max-sm:flex max-sm:basis-full max-sm:items-center max-sm:gap-2">
                    {onShuffle && (
                      <Button
                        aria-label="Shuffle rack"
                        className="shrink-0 rounded-lg border border-[#765050] px-2 py-2 text-sm font-semibold text-[#765050] outline-none transition hover:bg-[#f2eaea] focus-visible:ring-2 focus-visible:ring-[#765050] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
                        isDisabled={tiles.length < 2}
                        onPress={onShuffle}
                      >
                        Shuffle
                      </Button>
                    )}
                    {onFindWords && (
                      <Button
                        aria-label="Find words from rack"
                        className="shrink-0 rounded-lg border border-[#765050] px-2 py-2 text-sm font-semibold text-[#765050] outline-none transition hover:bg-[#f2eaea] focus-visible:ring-2 focus-visible:ring-[#765050] focus-visible:ring-offset-2"
                        onPress={onFindWords}
                      >
                        Help
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )}
            {!isSelectingExchange && onExchangeTiles && !canExchange && !hasPendingTiles && (
              <p className="text-sm text-[#665b5b]">
                Exchange requires at least {RACK_SIZE} tiles in the bag.
              </p>
            )}
          </div>
        )}
      </section>
      {previewTile && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-50 grid place-items-center bg-[#e9e3ce]"
          data-drag-preview
          style={{
            left: pointerDraggedTile ? pointerDrag.drag?.x : draggedTile?.x,
            top: pointerDraggedTile ? pointerDrag.drag?.y : draggedTile?.y,
            width: 'var(--game-cell-size)',
            height: 'var(--game-cell-size)',
            transform: 'translate(-50%, -50%)',
          }}
        >
          <Tile tile={previewTile} variant="rack" />
        </div>
      )}
    </>
  );
}

export default Rack;
