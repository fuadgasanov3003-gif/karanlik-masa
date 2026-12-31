import React, { useEffect, useState } from 'react';
import { AlertTriangle, Home, Banknote, ScrollText, Skull } from 'lucide-react';
import { RoomPublicState } from '@shared/types';

interface RescueModalProps {
  room: RoomPublicState;
  onSellHouse: (tileId: number) => void;
  onSellShareBank: (tileId: number) => void;
  onRequestLoan: (lenderId: string, amount: number) => void;
  onDeclareBankruptcy: () => void;
}

export const RescueModal: React.FC<RescueModalProps> = ({
  room,
  onSellHouse,
  onSellShareBank,
  onRequestLoan,
  onDeclareBankruptcy,
}) => {
  const rescue = room.rescue;
  const [remainingSec, setRemainingSec] = useState(30);
  const others = room.players.filter(
    (p) => !p.bankrupt && p.id !== room.myPlayerId
  );
  const [lenderId, setLenderId] = useState(others[0]?.id || '');

  useEffect(() => {
    if (!rescue) return;
    const update = () => {
      const diff = Math.max(0, Math.ceil((rescue.deadline - Date.now()) / 1000));
      setRemainingSec(diff);
    };
    update();
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [rescue]);

  if (!rescue) return null;

  const rescuePlayer = room.players.find((p) => p.id === rescue.playerId);
  if (!rescuePlayer) return null;

  const isMe = rescuePlayer.id === room.myPlayerId;
  const myTiles = room.tiles.filter((t) =>
    t.owners.some((o) => o.playerId === room.myPlayerId)
  );
  const needed = Math.max(20, Math.ceil(Math.abs(rescuePlayer.cash) / 20) * 20);

  return (
    <div className="fixed inset-0 z-50 bg-[#2C3531]/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-sm rounded-2xl shadow-2xl border-2 border-[#D96B6B] overflow-hidden">
        <div className="bg-[#D96B6B] text-white p-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5" />
            <div>
              <h3 className="text-sm font-extrabold">ACİL KURTARMA</h3>
              <p className="text-[11px] opacity-90">{rescue.reason}</p>
            </div>
          </div>
          <div className="px-2.5 py-1 rounded-xl bg-white/20 text-base font-extrabold tabular-nums">
            {remainingSec}s
          </div>
        </div>

        <div className="p-4 space-y-3 max-h-[68vh] overflow-y-auto">
          <div className="p-3 rounded-xl bg-[#FCECEC] text-center">
            <div className="text-xs font-bold text-[#8E3C3C]">
              {rescuePlayer.avatar} {rescuePlayer.name} Güncel Bakiye
            </div>
            <div className="text-2xl font-extrabold text-[#D96B6B]">
              {rescuePlayer.cash}M
            </div>
          </div>

          {!isMe ? (
            <p className="text-xs text-center text-[#5E6A64] leading-relaxed">
              {rescuePlayer.name} iflastan kurtulmak için mülk satabilir veya senden acil borç isteyebilir. Ticaret sekmesinden gelen acil borç taleplerini kontrol edebilirsin!
            </p>
          ) : (
            <>
              <p className="text-xs text-[#5E6A64]">
                Bakiyeni <strong>0M veya üzerine</strong> çıkarırsan oyuna devam edersin!
              </p>

              {/* Quick Sell Assets */}
              {myTiles.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-extrabold text-[#2C3531]">
                    Hızlı Varlık Satışı
                  </div>
                  {myTiles.map((tile) => (
                    <div
                      key={tile.id}
                      className="flex items-center justify-between p-2 rounded-xl bg-[#FAF7F2] border border-[#E8E1D5]"
                    >
                      <span className="text-xs font-bold text-[#2C3531] truncate pr-2">
                        {tile.name} ({tile.houses}🏠)
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {tile.houses > 0 && (
                          <button
                            type="button"
                            onClick={() => onSellHouse(tile.id)}
                            className="px-2 py-1 rounded-lg bg-[#D4A359] text-white text-[10px] font-bold flex items-center gap-0.5"
                          >
                            <Home className="w-3 h-3" /> Ev Sat
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSellShareBank(tile.id)}
                          className="px-2 py-1 rounded-lg bg-[#5F8575] text-white text-[10px] font-bold flex items-center gap-0.5"
                        >
                          <Banknote className="w-3 h-3" /> Hisse Sat
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Quick Emergency Loan */}
              {others.length > 0 && (
                <div className="p-3 rounded-xl bg-[#FBF3E4] border border-[#EEDAB8] space-y-2">
                  <div className="text-xs font-extrabold text-[#8A6120] flex items-center gap-1">
                    <ScrollText className="w-3.5 h-3.5" /> Acil Senet İste ({needed}M)
                  </div>
                  <div className="flex gap-1.5">
                    <select
                      value={
                        others.some((o) => o.id === lenderId)
                          ? lenderId
                          : others[0].id
                      }
                      onChange={(e) => setLenderId(e.target.value)}
                      className="flex-1 px-2 py-1.5 rounded-lg bg-white border border-[#E3DACB] text-xs font-bold"
                    >
                      {others.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.avatar} {o.name} ({o.cash}M)
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        onRequestLoan(
                          others.some((o) => o.id === lenderId)
                            ? lenderId
                            : others[0].id,
                          Math.min(500, needed)
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#D4A359] text-white text-xs font-bold shrink-0"
                    >
                      İste
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={onDeclareBankruptcy}
                className="w-full py-2.5 rounded-xl bg-[#FAF7F2] hover:bg-[#FCECEC] text-[#D96B6B] border border-[#F2CACA] text-xs font-extrabold flex items-center justify-center gap-1.5"
              >
                <Skull className="w-4 h-4" />
                İflası Kabul Et
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
