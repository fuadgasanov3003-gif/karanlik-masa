import React from 'react';
import { Home, Building2, Banknote, Lock } from 'lucide-react';
import { calculateTileRent, canBuildHouseOnTile, MAX_BUILDING_LEVEL } from '@shared/board';
import { RoomPublicState, TileState } from '@shared/types';

interface PropertiesTabProps {
  room: RoomPublicState;
  onSelectTile: (tile: TileState) => void;
  onBuildHouse: (tileId: number) => void;
  onSellShareBank: (tileId: number) => void;
}

export const PropertiesTab: React.FC<PropertiesTabProps> = ({
  room,
  onSelectTile,
  onBuildHouse,
  onSellShareBank,
}) => {
  const myTiles = room.tiles.filter((t) =>
    t.owners.some((o) => o.playerId === room.myPlayerId)
  );

  return (
    <div className="space-y-3 pb-4">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-sm font-extrabold text-[#2C3531] flex items-center gap-1.5">
          <Building2 className="w-4 h-4 text-[#5F8575]" />
          Tapularım & Hisselerim ({myTiles.length})
        </h2>
      </div>

      {myTiles.length === 0 ? (
        <div className="bg-white rounded-2xl p-6 text-center border border-[#E8E1D5]">
          <Building2 className="w-8 h-8 text-[#B7B0A3] mx-auto mb-2" />
          <p className="text-xs font-bold text-[#2C3531]">Henüz tapun yok</p>
          <p className="text-[11px] text-[#6B7671] mt-1">
            Zar atıp sahipsiz İstanbul semtlerine inerek veya diğer oyuncularla ortaklık kurarak mülk edinebilirsin.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {myTiles.map((tile) => {
            const myShare = tile.owners.find(
              (o) => o.playerId === room.myPlayerId
            )?.percentage;
            const rent = calculateTileRent(tile, room.tiles);
            const canBuild =
              tile.type === 'district' &&
              tile.houses < MAX_BUILDING_LEVEL &&
              canBuildHouseOnTile(tile, room.tiles, room.myPlayerId).allowed;

            return (
              <div
                key={tile.id}
                className="bg-white rounded-2xl p-3.5 border border-[#E8E1D5] shadow-xs space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onSelectTile(tile)}
                    className="flex items-center gap-2 text-left"
                  >
                    <span
                      className="w-3 h-9 rounded-full shrink-0"
                      style={{ backgroundColor: tile.colorHex || '#5F8575' }}
                    />
                    <div>
                      <div className="text-sm font-extrabold text-[#2C3531]">
                        {tile.name}
                      </div>
                      <div className="text-[11px] text-[#6B7671]">
                        Kira: <strong className="text-[#5F8575]">{rent}M</strong> •{' '}
                        {tile.houses === MAX_BUILDING_LEVEL ? (
                          <strong className="text-[#B8873D]">🏨 1 Otel</strong>
                        ) : (
                          <>
                            Ev: <strong>{tile.houses}/4</strong>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                  <span className="px-2.5 py-1 rounded-xl bg-[#EBF2EE] text-[#5F8575] text-xs font-extrabold">
                    %{myShare} Hisse
                  </span>
                </div>

                {/* Co-owners strip */}
                {tile.owners.length > 1 && (
                  <div className="flex flex-wrap gap-1.5">
                    {tile.owners.map((o) => {
                      const p = room.players.find((pl) => pl.id === o.playerId);
                      return (
                        <span
                          key={o.playerId}
                          className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FAF7F2] border border-[#E8E1D5]"
                        >
                          {p?.avatar} {p?.name}: %{o.percentage}
                        </span>
                      );
                    })}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => onSelectTile(tile)}
                    className="py-1.5 rounded-xl bg-[#FAF7F2] border border-[#E3DACB] text-[11px] font-bold text-[#2C3531]"
                  >
                    Detay / Sat
                  </button>
                  {tile.type === 'district' && tile.houses < MAX_BUILDING_LEVEL ? (
                    canBuild ? (
                      <button
                        type="button"
                        onClick={() => onBuildHouse(tile.id)}
                        className={`py-1.5 rounded-xl text-white text-[11px] font-bold flex items-center justify-center gap-1 ${
                          tile.houses === 4 ? 'bg-[#D4A359]' : 'bg-[#5F8575]'
                        }`}
                      >
                        <Home className="w-3 h-3" /> {tile.houses === 4 ? 'Otel Dik' : 'Ev Dik'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectTile(tile)}
                        className="py-1.5 rounded-xl bg-[#F5F2EC] text-[#7A847F] border border-[#E3DACB] text-[10.5px] font-bold flex items-center justify-center gap-1"
                        title="Tüm renk grubu veya ortaklık gerekli"
                      >
                        <Lock className="w-3 h-3" /> Renk Kilidi
                      </button>
                    )
                  ) : (
                    <div />
                  )}
                  <button
                    type="button"
                    onClick={() => onSellShareBank(tile.id)}
                    className="py-1.5 rounded-xl bg-[#FCECEC] text-[#D96B6B] text-[11px] font-bold flex items-center justify-center gap-1"
                  >
                    <Banknote className="w-3 h-3" /> İade
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
