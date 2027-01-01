import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Home,
  Banknote,
  ScrollText,
  Skull,
  Tag,
  Coins,
  Check,
  X,
} from 'lucide-react';
import { RoomPublicState } from '@shared/types';

interface RescueModalProps {
  room: RoomPublicState;
  onSellHouse: (tileId: number) => void;
  onSellShareBank: (tileId: number) => void;
  onRequestLoan: (lenderId: string, amount: number) => void;
  onRespondLoan: (loanId: string, accept: boolean) => void;
  onProposeFullSale: (toPlayerId: string, tileId: number, price: number) => void;
  onProposeBuyRequest: (toPlayerId: string, tileId: number, price: number) => void;
  onRespondTrade: (offerId: string, accept: boolean) => void;
  onDeclareBankruptcy: () => void;
}

export const RescueModal: React.FC<RescueModalProps> = ({
  room,
  onSellHouse,
  onSellShareBank,
  onRequestLoan,
  onRespondLoan,
  onProposeFullSale,
  onProposeBuyRequest,
  onRespondTrade,
  onDeclareBankruptcy,
}) => {
  const rescue = room.rescue;
  const [remainingSec, setRemainingSec] = useState(45);
  const others = room.players.filter(
    (p) => !p.bankrupt && p.id !== room.myPlayerId
  );
  const [lenderId, setLenderId] = useState(others[0]?.id || '');
  const [saleBuyerId, setSaleBuyerId] = useState(others[0]?.id || '');
  const [saleTileId, setSaleTileId] = useState<number>(-1);
  const [salePrice, setSalePrice] = useState<number>(200);
  const [bidTileId, setBidTileId] = useState<number>(-1);
  const [bidPrice, setBidPrice] = useState<number>(200);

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

  const me = room.players.find((p) => p.id === room.myPlayerId);
  const myPower = (me?.cash || 0) + (room.bankerSecret?.stash || 0);
  const isMe = rescuePlayer.id === room.myPlayerId;
  const rescuePlayerTiles = room.tiles.filter((t) =>
    t.owners.some((o) => o.playerId === rescuePlayer.id)
  );
  const needed = Math.max(20, Math.ceil(Math.abs(rescuePlayer.cash) / 20) * 20);

  // Active tile selection for Emergency Full Sale (by rescue player)
  const activeSaleTile =
    rescuePlayerTiles.find((t) => t.id === saleTileId) || rescuePlayerTiles[0] || null;

  // Active tile selection for Rival Quick Bid (by another player)
  const activeBidTile =
    rescuePlayerTiles.find((t) => t.id === bidTileId) || rescuePlayerTiles[0] || null;

  // Pending offers & loans relevant right inside RescueModal so nobody is blocked by overlay!
  const incomingBuyBids = room.tradeOffers.filter(
    (o) =>
      o.status === 'pending' &&
      o.type === 'buy_request' &&
      o.toPlayerId === room.myPlayerId
  );
  const incomingEmergencySales = room.tradeOffers.filter(
    (o) =>
      o.status === 'pending' &&
      o.type === 'full_sale' &&
      o.toPlayerId === room.myPlayerId
  );
  const incomingEmergencyLoans = room.loans.filter(
    (l) => l.status === 'pending' && l.lenderId === room.myPlayerId
  );

  const getPlayerLabel = (id: string) => {
    const p = room.players.find((pl) => pl.id === id);
    return p ? `${p.avatar} ${p.name}` : 'Oyuncu';
  };
  const getTileLabel = (id: number) =>
    room.tiles.find((t) => t.id === id)?.name || `Kare #${id}`;

  return (
    <div className="fixed inset-0 z-50 bg-[#2C3531]/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border-2 border-[#D96B6B] overflow-hidden">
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

        <div className="p-4 space-y-3 max-h-[74vh] overflow-y-auto">
          <div className="p-3 rounded-xl bg-[#FCECEC] text-center">
            <div className="text-xs font-bold text-[#8E3C3C]">
              {rescuePlayer.avatar} {rescuePlayer.name} Güncel Bakiye
            </div>
            <div className="text-2xl font-extrabold text-[#D96B6B]">
              {rescuePlayer.cash}M
            </div>
          </div>

          {!isMe ? (
            <div className="space-y-3">
              {/* Direct Accept/Reject for incoming Emergency Share Sales */}
              {incomingEmergencySales.map((offer) => (
                <div
                  key={offer.id}
                  className="p-3 rounded-xl bg-[#EBF2EE] border border-[#C8DED2] space-y-2"
                >
                  <div className="flex items-center justify-between text-xs font-extrabold text-[#3B5B4E]">
                    <span>🏷️ ACİL TAPU SATIŞ TEKLİFİ</span>
                    <span>{offer.price}M</span>
                  </div>
                  <p className="text-xs text-[#2C3531]">
                    <strong>{getPlayerLabel(offer.fromPlayerId)}</strong>,{' '}
                    <strong>{getTileLabel(offer.tileId)}</strong> (%{offer.offeredShare}) tapusunu
                    sana <strong>{offer.price}M</strong> karşılığında devretmek istiyor!
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onRespondTrade(offer.id, false)}
                      className="py-1.5 rounded-lg bg-white text-[#D96B6B] text-xs font-bold flex items-center justify-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" /> Reddet
                    </button>
                    <button
                      type="button"
                      disabled={myPower < offer.price}
                      onClick={() => onRespondTrade(offer.id, true)}
                      className="py-1.5 rounded-lg bg-[#5F8575] disabled:opacity-40 text-white text-xs font-extrabold flex items-center justify-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" /> Satın Al ({offer.price}M)
                    </button>
                  </div>
                </div>
              ))}

              {/* Direct Accept/Reject for incoming Emergency Loans */}
              {incomingEmergencyLoans.map((loan) => (
                <div
                  key={loan.id}
                  className="p-3 rounded-xl bg-[#FBF3E4] border border-[#EEDAB8] space-y-2"
                >
                  <div className="flex items-center justify-between text-xs font-extrabold text-[#8A6120]">
                    <span>📜 ACİL SENET TALEBİ</span>
                    <span>
                      {loan.principal}M → {loan.repayAmount}M
                    </span>
                  </div>
                  <p className="text-xs text-[#5E6A64]">
                    <strong>{getPlayerLabel(loan.borrowerId)}</strong> senden{' '}
                    <strong>{loan.principal}M</strong> acil borç istiyor (3 tur sonra{' '}
                    <strong>{loan.repayAmount}M</strong>).
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onRespondLoan(loan.id, false)}
                      className="py-1.5 rounded-lg bg-white text-[#D96B6B] text-xs font-bold"
                    >
                      Reddet
                    </button>
                    <button
                      type="button"
                      disabled={(me?.cash || 0) < loan.principal}
                      onClick={() => onRespondLoan(loan.id, true)}
                      className="py-1.5 rounded-lg bg-[#D4A359] disabled:opacity-40 text-white text-xs font-extrabold"
                    >
                      Borç Ver ({loan.principal}M)
                    </button>
                  </div>
                </div>
              ))}

              {/* Rival can proactively bid on the rescue player's properties! */}
              {activeBidTile && me && !me.bankrupt && (
                <div className="p-3 rounded-xl bg-[#FAF7F2] border border-[#E8E1D5] space-y-2">
                  <div className="text-xs font-extrabold text-[#2C3531] flex items-center gap-1">
                    <Coins className="w-3.5 h-3.5 text-[#D4A359]" />
                    Tapusuna Acil Satın Alma Teklifi Yap
                  </div>
                  <select
                    value={activeBidTile.id}
                    onChange={(e) => {
                      const id = Number(e.target.value);
                      setBidTileId(id);
                      const t = rescuePlayerTiles.find((x) => x.id === id);
                      if (t?.price) setBidPrice(t.price);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E3DACB] text-xs font-bold"
                  >
                    {rescuePlayerTiles.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} (Değer {t.price}M • {t.houses}🏠)
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={10}
                      max={5000}
                      value={bidPrice}
                      onChange={(e) => setBidPrice(Number(e.target.value))}
                      className="w-24 px-2.5 py-1.5 rounded-lg bg-white border border-[#E3DACB] text-xs font-bold"
                    />
                    <button
                      type="button"
                      disabled={myPower < bidPrice}
                      onClick={() =>
                        onProposeBuyRequest(rescuePlayer.id, activeBidTile.id, bidPrice)
                      }
                      className="flex-1 py-1.5 rounded-lg bg-[#D4A359] disabled:opacity-40 text-white text-xs font-extrabold"
                    >
                      Teklif Et ({bidPrice}M)
                    </button>
                  </div>
                </div>
              )}

              {incomingEmergencySales.length === 0 && incomingEmergencyLoans.length === 0 && (
                <p className="text-xs text-center text-[#5E6A64] leading-relaxed">
                  {rescuePlayer.name} iflastan kurtulmak için mülk satabilir veya sana teklif yollayabilir. Gelen teklifler anında bu pencerede görünür!
                </p>
              )}
            </div>
          ) : (
            <>
              <p className="text-xs text-[#5E6A64]">
                Bakiyeni <strong>0M veya üzerine</strong> çıkarırsan oyuna devam edersin!
              </p>

              {/* Incoming Rival Buy Bids right inside RescueModal! */}
              {incomingBuyBids.map((offer) => (
                <div
                  key={offer.id}
                  className="p-3 rounded-xl bg-[#EBF2EE] border-2 border-[#5F8575] space-y-2"
                >
                  <div className="flex items-center justify-between text-xs font-extrabold text-[#3B5B4E]">
                    <span>💰 GELEN ACİL ALIM TEKLİFİ!</span>
                    <span>+{offer.price}M</span>
                  </div>
                  <p className="text-xs text-[#2C3531]">
                    <strong>{getPlayerLabel(offer.fromPlayerId)}</strong>,{' '}
                    <strong>{getTileLabel(offer.tileId)}</strong> tapun için{' '}
                    <strong>{offer.price}M</strong> teklif ediyor!
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onRespondTrade(offer.id, false)}
                      className="py-1.5 rounded-lg bg-white text-[#D96B6B] text-xs font-bold"
                    >
                      Reddet
                    </button>
                    <button
                      type="button"
                      onClick={() => onRespondTrade(offer.id, true)}
                      className="py-1.5 rounded-lg bg-[#5F8575] text-white text-xs font-extrabold"
                    >
                      Sat & Nakit Al (+{offer.price}M)
                    </button>
                  </div>
                </div>
              ))}

              {/* Sell Full Share to Another Player at YOUR Price (Higher than 60% Bank!) */}
              {activeSaleTile && others.length > 0 && (
                <div className="p-3 rounded-xl bg-[#EBF2EE] border border-[#C8DED2] space-y-2">
                  <div className="text-xs font-extrabold text-[#3B5B4E] flex items-center gap-1">
                    <Tag className="w-3.5 h-3.5" />
                    Oyuncuya Acil Tapu/Hisse Sat (Kendi Fiyatınla!)
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={activeSaleTile.id}
                      onChange={(e) => {
                        const id = Number(e.target.value);
                        setSaleTileId(id);
                        const t = rescuePlayerTiles.find((x) => x.id === id);
                        if (t?.price) setSalePrice(Math.max(needed, t.price));
                      }}
                      className="px-2 py-1.5 rounded-lg bg-white border border-[#C8DED2] text-xs font-bold"
                    >
                      {rescuePlayerTiles.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.price}M)
                        </option>
                      ))}
                    </select>
                    <select
                      value={
                        others.some((o) => o.id === saleBuyerId)
                          ? saleBuyerId
                          : others[0].id
                      }
                      onChange={(e) => setSaleBuyerId(e.target.value)}
                      className="px-2 py-1.5 rounded-lg bg-white border border-[#C8DED2] text-xs font-bold"
                    >
                      {others.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.avatar} {o.name} ({o.cash}M)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={10}
                      max={5000}
                      value={salePrice}
                      onChange={(e) => setSalePrice(Number(e.target.value))}
                      className="w-24 px-2.5 py-1.5 rounded-lg bg-white border border-[#C8DED2] text-xs font-bold"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onProposeFullSale(
                          others.some((o) => o.id === saleBuyerId)
                            ? saleBuyerId
                            : others[0].id,
                          activeSaleTile.id,
                          salePrice
                        )
                      }
                      className="flex-1 py-1.5 rounded-lg bg-[#5F8575] hover:bg-[#4B6B5E] text-white text-xs font-extrabold"
                    >
                      Teklif Gönder ({salePrice}M)
                    </button>
                  </div>
                </div>
              )}

              {/* Quick Sell Assets to Bank (Instant 50% / 60%) */}
              {rescuePlayerTiles.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-extrabold text-[#2C3531]">
                    Bankaya Anında Sat (%50 Ev / %60 Tapu)
                  </div>
                  {rescuePlayerTiles.map((tile) => (
                    <div
                      key={tile.id}
                      className="flex items-center justify-between p-2 rounded-xl bg-[#FAF7F2] border border-[#E8E1D5]"
                    >
                      <span className="text-xs font-bold text-[#2C3531] truncate pr-2">
                        {tile.name} ({tile.houses === 5 ? '🏨' : `${tile.houses}🏠`})
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {tile.houses > 0 && (
                          <button
                            type="button"
                            onClick={() => onSellHouse(tile.id)}
                            className="px-2 py-1 rounded-lg bg-[#D4A359] text-white text-[10px] font-bold flex items-center gap-0.5"
                          >
                            <Home className="w-3 h-3" />{' '}
                            {tile.houses === 5 ? 'Otel Sat' : 'Ev Sat'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSellShareBank(tile.id)}
                          className="px-2 py-1 rounded-lg bg-[#5F8575] text-white text-[10px] font-bold flex items-center gap-0.5"
                        >
                          <Banknote className="w-3 h-3" /> Bankaya Sat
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
                    <ScrollText className="w-3.5 h-3.5" /> Acil Senet İste (
                    {Math.min(1000, needed)}M)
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
                          Math.min(1000, needed)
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
