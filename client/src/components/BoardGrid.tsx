import React from 'react';
import { Home, ScrollText } from 'lucide-react';
import { getTileGridPosition } from '@shared/board';
import { PlayerState, RoomPublicState, TileState } from '@shared/types';

interface BoardGridProps {
  room: RoomPublicState;
  displayPositions: Record<string, number>;
  diceAnimating: boolean;
  onSelectTile: (tile: TileState) => void;
  onBuyTile: (tileId: number, isAuction?: boolean) => void;
  onOpenNewsArchive?: () => void;
}

const TILE_ICONS: Record<TileState['type'], string> = {
  start: '🏁',
  district: '',
  transit: '🚇',
  opportunity: '🍀',
  crisis: '⚡',
  jail: '⛓️',
  bank_auction: '🏛️',
  tax: '🧾',
};

function getDiceFace(val: number): string {
  const faces = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
  return faces[Math.max(0, Math.min(5, val - 1))] || '🎲';
}

export const BoardGrid: React.FC<BoardGridProps> = ({
  room,
  displayPositions,
  diceAnimating,
  onSelectTile,
  onOpenNewsArchive,
}) => {
  const currentPlayer = room.players[room.currentTurnIndex];
  const recentNews = room.news.slice(0, 5);
  const currentTile = currentPlayer ? room.tiles[currentPlayer.position] : null;

  const playersByTile = new Map<number, PlayerState[]>();
  for (const p of room.players) {
    if (p.bankrupt) continue;
    const pos = displayPositions[p.id] ?? p.position;
    const list = playersByTile.get(pos) || [];
    list.push(p);
    playersByTile.set(pos, list);
  }

  return (
    <div className="w-full lg:w-auto lg:h-full desktop-board-square lg:mx-auto bg-[#EDE6DA] p-1 lg:p-1.5 rounded-2xl shadow-inner border border-[#E2D9C9]">
      <div className="grid grid-cols-11 gap-[2px] lg:gap-[3px] w-full board-grid-11">
        {/* 40 Symmetrical Perimeter Tiles (9 middle tiles per side + 4 corners) */}
        {room.tiles.map((tile) => {
          const { row, col } = getTileGridPosition(tile.id);
          const occupants = playersByTile.get(tile.id) || [];
          const isCurrentFocus =
            currentPlayer &&
            (displayPositions[currentPlayer.id] ?? currentPlayer.position) === tile.id;

          const ownerColors = tile.owners.map(
            (o) => room.players.find((p) => p.id === o.playerId)?.color || '#5F8575'
          );

          const isCorner = tile.id % 10 === 0;
          const displayLabel = tile.shortName || tile.name;
          const hasFooter = Boolean(tile.price || tile.houses > 0);

          const tileBg =
            tile.type === 'start'
              ? 'bg-[#EBF2EE]'
              : tile.type === 'jail'
              ? 'bg-[#FCECEC]'
              : tile.type === 'bank_auction'
              ? 'bg-[#FBF3E4]'
              : tile.type === 'tax'
              ? 'bg-[#F7ECEB]'
              : tile.type === 'opportunity'
              ? 'bg-[#EEF6F0]'
              : tile.type === 'crisis'
              ? 'bg-[#FDF0ED]'
              : 'bg-white';

          return (
            <button
              key={tile.id}
              type="button"
              onClick={() => onSelectTile(tile)}
              style={{ gridRow: row, gridColumn: col }}
              className={`relative rounded-[5px] lg:rounded-lg ${tileBg} border overflow-hidden flex flex-col justify-between p-[1.5px] lg:px-1 lg:py-[2px] text-left transition-all active:scale-95 lg:hover:border-[#5F8575] lg:hover:shadow-sm ${
                isCurrentFocus
                  ? 'border-[#5F8575] ring-2 ring-[#5F8575]/55 z-10'
                  : 'border-[#DFD6C7]'
              }`}
              title={`${tile.name}${tile.price ? ` (${tile.price}M)` : ''}`}
            >
              {/* Color bar (only for districts/transits so icon tiles keep full vertical room) */}
              {tile.colorHex ? (
                <div
                  className="w-full h-[4px] lg:h-[5px] rounded-t-xs shrink-0"
                  style={{ backgroundColor: tile.colorHex }}
                />
              ) : (
                <div className="h-[1px] lg:hidden shrink-0" />
              )}

              {/* Owner indicator dots top-right */}
              {ownerColors.length > 0 && (
                <div className="absolute top-[5px] lg:top-[8px] right-[1.5px] lg:right-1 flex -space-x-0.5 pointer-events-none">
                  {ownerColors.map((hex, i) => (
                    <span
                      key={i}
                      className="w-[6px] h-[6px] lg:w-2 lg:h-2 rounded-full border border-white shadow-xs"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              )}

              {/* Tile Name & Icon — full crisp legibility inside true 1:1 square tiles on desktop! */}
              <div className="flex-1 flex flex-col items-center justify-center min-h-0 px-[0.5px] gap-[1px]">
                {TILE_ICONS[tile.type] && (
                  <span
                    className={`leading-none shrink-0 ${
                      tile.type === 'transit'
                        ? 'text-[7.5px] lg:text-[9.5px]'
                        : 'text-[7.5px] lg:text-[11px]'
                    }`}
                  >
                    {TILE_ICONS[tile.type]}
                  </span>
                )}
                <span
                  className={`leading-[1.02] lg:leading-[1.06] font-bold text-center text-[#2C3531] w-full truncate lg:whitespace-normal lg:overflow-visible lg:text-clip lg:break-normal ${
                    isCorner
                      ? 'text-[5.8px] lg:text-[8.8px] xl:text-[9.5px] lg:tracking-[-0.02em]'
                      : 'text-[5.6px] lg:text-[8.5px] xl:text-[9.2px] tracking-tighter lg:tracking-[-0.02em]'
                  }`}
                >
                  <span className="lg:hidden">{displayLabel}</span>
                  <span className="hidden lg:inline">{tile.name}</span>
                </span>
              </div>

              {/* Price or Houses / Hotel (hidden on desktop when empty so special tiles never clip!) */}
              <div
                className={`w-full flex items-center justify-between px-[1px] min-h-[8px] lg:min-h-0 ${
                  hasFooter ? '' : 'lg:hidden'
                }`}
              >
                {tile.houses === 5 ? (
                  <span className="flex items-center text-[6px] lg:text-[10px] leading-none font-extrabold text-[#B8873D]">
                    🏨
                  </span>
                ) : tile.houses > 0 ? (
                  <span className="flex items-center text-[5.8px] lg:text-[9px] leading-none font-extrabold text-[#5F8575]">
                    <Home className="w-[6.5px] h-[6.5px] lg:w-2.5 lg:h-2.5 mr-[0.5px] fill-current" />
                    {tile.houses}
                  </span>
                ) : tile.price ? (
                  <span className="text-[5.4px] lg:text-[8.5px] leading-none font-bold text-[#7A847F]">
                    {tile.price}M
                  </span>
                ) : (
                  <span />
                )}
              </div>

              {/* Player Pawns tucked bottom-right */}
              {occupants.length > 0 && (
                <div className="absolute bottom-[1px] lg:bottom-0.5 right-[1px] lg:right-0.5 flex -space-x-1.5 lg:-space-x-2 pointer-events-none">
                  {occupants.map((p) => (
                    <span
                      key={p.id}
                      className={`w-[13px] h-[13px] lg:w-5 lg:h-5 rounded-full flex items-center justify-center text-[7.5px] lg:text-xs bg-white shadow-md border-[1.5px] lg:border-2 ${
                        p.id === currentPlayer?.id ? 'animate-pawn-hop scale-105 z-10' : ''
                      }`}
                      style={{ borderColor: p.color }}
                    >
                      {p.avatar}
                    </span>
                  ))}
                </div>
              )}
            </button>
          );
        })}

        {/* Spacious Symmetrical Center 9x9 Hub */}
        <div
          style={{ gridRow: '2 / span 9', gridColumn: '2 / span 9' }}
          className="bg-[#FAF7F2] rounded-xl lg:rounded-2xl border border-[#E5DDD0] p-2.5 lg:p-5 flex flex-col justify-between overflow-hidden shadow-xs"
        >
          {/* Top: Turn Counter & Salary Health */}
          <div className="flex items-center justify-between gap-1">
            <span className="px-2 lg:px-3 py-0.5 lg:py-1 rounded-full bg-white border border-[#E5DDD0] text-[10px] lg:text-xs font-extrabold text-[#2C3531]">
              {room.maxTurns === 0
                ? `TUR ${room.turnNumber} • ∞`
                : `TUR ${room.turnNumber}/${room.maxTurns}`}
            </span>
            <span
              className={`px-2 lg:px-3 py-0.5 lg:py-1 rounded-full text-[10px] lg:text-xs font-bold ${
                room.currentSalary < 200
                  ? 'bg-[#FCECEC] text-[#D96B6B]'
                  : 'bg-[#EBF2EE] text-[#5F8575]'
              }`}
              title="Başlangıç geçiş maaşı (Kasa açığı arttıkça düşer)"
            >
              Maaş: {room.currentSalary}M
            </span>
          </div>

          {/* Middle: Active Turn + Tactile 2 Dice */}
          <div className="flex flex-col items-center justify-center my-auto py-1 space-y-2 lg:space-y-3">
            <div className="text-[11px] lg:text-sm font-bold text-[#6B7671] truncate max-w-full">
              {currentPlayer ? (
                <span>
                  Sıra:{' '}
                  <strong className="text-[#2C3531]">
                    {currentPlayer.avatar} {currentPlayer.name}
                  </strong>
                </span>
              ) : (
                'Hazır'
              )}
            </div>

            <div
              className={`flex items-center gap-2 lg:gap-3 ${
                diceAnimating ? 'animate-dice-roll' : ''
              }`}
            >
              {room.lastDice && room.lastDice.length > 0 ? (
                room.lastDice.map((val, idx) => (
                  <div
                    key={idx}
                    className={`w-12 h-12 lg:w-16 lg:h-16 rounded-2xl bg-white border-2 shadow-md flex items-center justify-center text-3xl lg:text-5xl text-[#2C3531] ${
                      room.lastDice &&
                      room.lastDice.length === 2 &&
                      room.lastDice[0] === room.lastDice[1]
                        ? 'border-[#D4A359] ring-2 ring-[#D4A359]/30'
                        : 'border-[#E3DACB]'
                    }`}
                  >
                    {getDiceFace(val)}
                  </div>
                ))
              ) : (
                <div className="px-3.5 lg:px-5 py-2.5 lg:py-3 rounded-xl bg-white border border-[#E3DACB] text-xs lg:text-sm font-bold text-[#5F8575] shadow-xs">
                  🎲 2 Zar Bekleniyor
                </div>
              )}
            </div>

            {room.doubleBonusRoll && currentPlayer && (
              <div className="px-2.5 lg:px-3.5 py-0.5 lg:py-1 rounded-full bg-[#FBF3E4] border border-[#EEDAB8] text-[10px] lg:text-xs font-extrabold text-[#9E722C]">
                ⚡ ÇİFT ZAR! Tekrar At ({currentPlayer.consecutiveDoubles}/3 — 3. çift hapis!)
              </div>
            )}

            {currentTile && room.lastMoveSteps > 0 && (
              <div className="px-2.5 lg:px-3.5 py-0.5 lg:py-1 rounded-full bg-white border border-[#E8E1D5] text-[10px] lg:text-xs font-bold text-[#5E6A64] truncate max-w-full">
                +{room.lastMoveSteps} adım →{' '}
                <strong className="text-[#2C3531]">{currentTile.name}</strong>
              </div>
            )}
          </div>

          {/* Bottom: Live News Feed (3 items on mobile, 5 items on desktop) + Full Archive Button */}
          <div className="bg-white rounded-xl border border-[#E8E1D5] p-2 lg:p-3 space-y-1 lg:space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[9px] lg:text-[11px] font-extrabold uppercase tracking-wider text-[#D4A359]">
                Canlı Haber Bandı
              </span>
              {onOpenNewsArchive ? (
                <button
                  type="button"
                  onClick={onOpenNewsArchive}
                  className="px-2 py-0.5 rounded-lg bg-[#FAF7F2] hover:bg-[#EFE9DF] border border-[#E3DACB] text-[9px] lg:text-[11px] font-extrabold text-[#5F8575] flex items-center gap-1 transition-colors"
                  title="Tüm geçmiş haberleri tam metin oku"
                >
                  <ScrollText className="w-2.5 h-2.5 lg:w-3 lg:h-3" />
                  Arşiv ({room.news.length})
                </button>
              ) : (
                <span className="text-[9px] lg:text-[10px] font-bold text-[#9C9488]">
                  11×11 • 40 Kare
                </span>
              )}
            </div>
            <div className="space-y-1">
              {recentNews.length === 0 ? (
                <p className="text-[10px] lg:text-xs text-[#6B7671]">
                  Masada her şey şimdilik sakin...
                </p>
              ) : (
                recentNews.map((item, idx) => (
                  <p
                    key={item.id}
                    className={`text-[9.5px] lg:text-xs leading-snug ${
                      idx === 0 ? 'line-clamp-1 lg:line-clamp-2 ' : 'line-clamp-1 '
                    }${idx >= 3 ? 'hidden lg:block ' : ''}${
                      idx === 0
                        ? 'font-bold text-[#2C3531]'
                        : 'font-medium text-[#7A847F] border-t border-[#F4EFE7] pt-0.5'
                    }`}
                  >
                    {item.text}
                  </p>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
