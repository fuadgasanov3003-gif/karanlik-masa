import React, { useState } from 'react';
import { X, Home, Handshake, EyeOff, ShoppingBag, Banknote, Lock, Tag, Coins } from 'lucide-react';
import {
  calculateTileRent,
  canBuildHouseOnTile,
  getHotelCost,
  getNextBuildCost,
  getTileRentSchedule,
  MAX_BUILDING_LEVEL,
} from '@shared/board';
import { RoomPublicState, TileState } from '@shared/types';

interface TileModalProps {
  tile: TileState;
  room: RoomPublicState;
  onClose: () => void;
  onBuyTile: (tileId: number, isAuction?: boolean) => void;
  onBuildHouse: (tileId: number) => void;
  onProposePartnership: (
    toPlayerId: string,
    tileId: number,
    targetShare: number,
    customPrice?: number
  ) => void;
  onProposeSecretSale: (toPlayerId: string, tileId: number, price: number) => void;
  onProposeFullSale: (toPlayerId: string, tileId: number, price: number) => void;
  onProposeBuyRequest: (toPlayerId: string, tileId: number, price: number) => void;
  onSellHouse: (tileId: number) => void;
  onSellShareBank: (tileId: number) => void;
}

export const TileModal: React.FC<TileModalProps> = ({
  tile,
  room,
  onClose,
  onBuyTile,
  onBuildHouse,
  onProposePartnership,
  onProposeSecretSale,
  onProposeFullSale,
  onProposeBuyRequest,
  onSellHouse,
  onSellShareBank,
}) => {
  const me = room.players.find((p) => p.id === room.myPlayerId);
  const currentPlayer = room.players[room.currentTurnIndex];
  const isMyTurn = currentPlayer?.id === room.myPlayerId;
  const myHolding = tile.owners.find((o) => o.playerId === room.myPlayerId);
  const otherActivePlayers = room.players.filter(
    (p) => !p.bankrupt && p.id !== room.myPlayerId
  );
  const thirdPartyPlayers = otherActivePlayers.filter(
    (p) => !tile.owners.some((o) => o.playerId === p.id)
  );
  const rivalOwners = tile.owners
    .filter((o) => o.playerId !== room.myPlayerId)
    .map((o) => ({
      holding: o,
      player: room.players.find((p) => p.id === o.playerId && !p.bankrupt),
    }))
    .filter((x) => Boolean(x.player));

  const [subMode, setSubMode] = useState<
    'none' | 'partner' | 'secret' | 'full_sale' | 'buy_request'
  >('none');
  const [targetId, setTargetId] = useState(otherActivePlayers[0]?.id || '');
  const [sharePct, setSharePct] = useState(50);
  const [customPrice, setCustomPrice] = useState(
    tile.price ? Math.round(tile.price * 0.5) : 60
  );

  const rent = calculateTileRent(tile, room.tiles);
  const rentSchedule = getTileRentSchedule(tile);
  const nextBuildCost = getNextBuildCost(tile);
  const hotelCost = getHotelCost(tile);
  const isNextHotel = tile.houses === 4;
  const houseCheck =
    tile.type === 'district'
      ? canBuildHouseOnTile(tile, room.tiles, room.myPlayerId)
      : null;
  const firstRivalOwner = houseCheck?.rivalOwnerIds?.[0]
    ? room.players.find((p) => p.id === houseCheck.rivalOwnerIds[0])
    : null;
  const isBuyableNow =
    isMyTurn &&
    room.turnPhase === 'post_roll' &&
    tile.owners.length === 0 &&
    tile.price !== undefined &&
    (tile.type === 'district' || tile.type === 'transit') &&
    (me?.position === tile.id || room.bankAuctionTileId === tile.id);

  const isAuction = room.bankAuctionTileId === tile.id && me?.position !== tile.id;
  const effectivePrice = tile.price
    ? isAuction
      ? Math.round(tile.price * 0.8)
      : tile.price
    : 0;

  const canProposeUnownedPartner =
    isMyTurn &&
    room.turnPhase === 'post_roll' &&
    tile.owners.length === 0 &&
    me?.position === tile.id &&
    (tile.type === 'district' || tile.type === 'transit') &&
    otherActivePlayers.length > 0;

  const canProposeExistingPartner =
    Boolean(myHolding) && (myHolding?.percentage || 0) > 10 && otherActivePlayers.length > 0;

  const canSecretSell =
    Boolean(myHolding) && tile.owners.length >= 2 && thirdPartyPlayers.length > 0;

  const canFullSell = Boolean(myHolding) && otherActivePlayers.length > 0;
  const canBuyFromRival =
    (tile.type === 'district' || tile.type === 'transit') && rivalOwners.length > 0;

  return (
    <div className="fixed inset-0 z-50 bg-[#2C3531]/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-3">
      <div className="bg-white w-full max-w-sm rounded-2xl shadow-xl border border-[#E8E1D5] overflow-hidden">
        {/* Colored Header */}
        <div
          className="p-4 text-white flex items-center justify-between"
          style={{ backgroundColor: tile.colorHex || '#5F8575' }}
        >
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider opacity-85">
              Kare #{tile.id} •{' '}
              {tile.type === 'district'
                ? 'İstanbul Semti'
                : tile.type === 'transit'
                ? 'Ulaşım / Metro'
                : tile.type === 'start'
                ? 'Başlangıç'
                : tile.type === 'jail'
                ? 'Hapis'
                : tile.type === 'tax'
                ? 'Belediye Vergisi'
                : tile.type === 'bank_auction'
                ? 'Banka & İhale'
                : tile.type === 'opportunity'
                ? 'Fırsat Kartı'
                : 'Kriz Kartı'}
            </span>
            <h3 className="text-lg font-extrabold leading-tight">{tile.name}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-white/20 hover:bg-white/30"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5 max-h-[70vh] overflow-y-auto">
          {/* Special Tile Info */}
          {tile.type !== 'district' && tile.type !== 'transit' && (
            <p className="text-xs text-[#5E6A64] leading-relaxed bg-[#FAF7F2] p-3 rounded-xl border border-[#ECE4D8]">
              {tile.type === 'start' &&
                `Başlangıç karesinden her geçişte güncel kasa maaşı (${room.currentSalary}M) ödenir. Kasa açığı büyürse maaş düşer!`}
              {tile.type === 'jail' &&
                'Buraya düşen oyuncu 3 tur bekler. Sırası geldiğinde çift zar atarak BEDAVA çıkabilir veya 250M kefaletle hemen özgür olabilir!'}
              {tile.type === 'tax' &&
                'Bu kareye inen oyuncu belediyeye 200M vergi öder.'}
              {tile.type === 'bank_auction' &&
                'Buraya inen oyuncu +120M Banka Temettüsü kazanır ve rastgele sahipsiz bir semt için %20 indirimli ihale hakkı açılır!'}
              {tile.type === 'opportunity' &&
                'Şansına güven! İmar Affı, Vergi İadesi veya İçeriden Bilgi gibi 12 farklı Fırsat kartından biri çekilir.'}
              {tile.type === 'crisis' &&
                'Dikkat! Belediye Baskını, Bankacı İncelemesi veya Şantiye Grevi gibi 12 farklı Kriz kartından biri çekilir.'}
            </p>
          )}

          {/* Property Financial Stats */}
          {(tile.type === 'district' || tile.type === 'transit') && (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-xl bg-[#FAF7F2] text-center">
                  <div className="text-[10px] font-semibold text-[#6B7671]">Değer</div>
                  <div className="text-sm font-extrabold text-[#2C3531]">
                    {tile.price}M
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#FAF7F2] text-center">
                  <div className="text-[10px] font-semibold text-[#6B7671]">Güncel Kira</div>
                  <div className="text-sm font-extrabold text-[#5F8575]">
                    {tile.owners.length > 0 ? rent : tile.baseRent}M
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#FAF7F2] text-center">
                  <div className="text-[10px] font-semibold text-[#6B7671]">
                    {tile.type === 'district' ? 'Evler' : 'Bonus'}
                  </div>
                  <div className="text-sm font-extrabold text-[#D4A359]">
                    {tile.type === 'district'
                      ? tile.houses === MAX_BUILDING_LEVEL
                        ? '🏨 Otel'
                        : `${tile.houses}/4 🏠`
                      : '4 Hat'}
                  </div>
                </div>
              </div>

              {/* Complete Rent & Earning Schedule (Arsa / 1-4 Ev / Otel or 1-4 Transit) */}
              {rentSchedule.length > 0 && (
                <div className="p-2.5 rounded-xl bg-[#FAF7F2] border border-[#E8E1D5] space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-extrabold text-[#2C3531]">
                    <span>Kira Kazanç Tablosu</span>
                    {tile.type === 'district' && tile.houseCost && (
                      <span className="text-[10px] font-bold text-[#6B7671]">
                        Ev: {tile.houseCost}M • Otel: {hotelCost}M
                      </span>
                    )}
                  </div>
                  <div
                    className={`grid gap-1 ${
                      tile.type === 'district' ? 'grid-cols-3' : 'grid-cols-4'
                    }`}
                  >
                    {rentSchedule.map((tier) => {
                      const isCurrentLevel =
                        tile.type === 'district'
                          ? tile.owners.length > 0 && tile.houses === tier.level
                          : tile.owners.length > 0 && rent === tier.rent;
                      return (
                        <div
                          key={tier.level}
                          className={`px-1.5 py-1 rounded-lg border text-center ${
                            isCurrentLevel
                              ? tier.level === 5
                                ? 'bg-[#FBF3E4] border-[#D4A359] text-[#8A6120]'
                                : 'bg-[#EBF2EE] border-[#5F8575] text-[#3B5B4E]'
                              : 'bg-white border-[#EAE2D6] text-[#5E6A64]'
                          }`}
                        >
                          <div className="text-[9.5px] font-bold leading-tight">
                            {tier.label}
                          </div>
                          <div className="text-[11px] font-extrabold text-[#2C3531]">
                            {tier.rent}M
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Color Group Monopoly / Partnership Status */}
              {tile.type === 'district' && houseCheck && houseCheck.groupTiles.length > 0 && (
                <div className="p-2.5 rounded-xl bg-[#FAF7F2] border border-[#E8E1D5] space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-extrabold text-[#2C3531]">
                    <span>Aynı Renk Grubu ({houseCheck.groupTiles.length} Semt)</span>
                    {houseCheck.allowed ? (
                      <span className="text-[#5F8575]">
                        {houseCheck.viaPartnership ? '🤝 Ortaklık Açık' : '✅ Ev Açık'}
                      </span>
                    ) : (
                      <span className="text-[#D96B6B] flex items-center gap-0.5">
                        <Lock className="w-3 h-3" /> Ev Kilitli
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {houseCheck.groupTiles.map((gt) => {
                      const ownerNames =
                        gt.owners.length === 0
                          ? 'Sahipsiz'
                          : gt.owners
                              .map((o) => {
                                const pl = room.players.find((p) => p.id === o.playerId);
                                return pl ? `${pl.avatar} ${pl.name.replace(' (Bot)', '')}` : '?';
                              })
                              .join(' + ');
                      return (
                        <span
                          key={gt.id}
                          className={`text-[10px] px-2 py-0.5 rounded-lg border font-bold ${
                            gt.id === tile.id
                              ? 'bg-white border-[#5F8575] text-[#2C3531]'
                              : 'bg-white/70 border-[#E3DACB] text-[#5E6A64]'
                          }`}
                        >
                          {gt.name}: {ownerNames}
                        </span>
                      );
                    })}
                  </div>
                  {!houseCheck.allowed && myHolding && houseCheck.reason && (
                    <p className="text-[10.5px] text-[#8E3C3C] leading-snug">
                      {houseCheck.reason}
                    </p>
                  )}
                </div>
              )}

              {/* Ownership / Shares Breakdown */}
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-[#2C3531]">Hisse Dağılımı</div>
                {tile.owners.length === 0 ? (
                  <div className="text-xs text-[#6B7671] bg-[#FAF7F2] p-2.5 rounded-xl">
                    Sahipsiz (Banka mülkiyetinde)
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {tile.owners.map((h) => {
                      const owner = room.players.find((p) => p.id === h.playerId);
                      return (
                        <div
                          key={h.playerId}
                          className="flex items-center justify-between p-2 rounded-xl bg-[#FAF7F2] border border-[#EDE6DA]"
                        >
                          <div className="flex items-center gap-2 text-xs font-bold text-[#2C3531]">
                            <span>{owner?.avatar}</span>
                            <span>{owner?.name}</span>
                          </div>
                          <span className="px-2 py-0.5 rounded-md bg-white text-xs font-extrabold text-[#5F8575] border border-[#E3DACB]">
                            %{h.percentage}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Sub-form: Propose Partnership */}
              {subMode === 'partner' && (
                <div className="p-3 rounded-xl bg-[#FBF3E4]/70 border border-[#EEDAB8] space-y-2.5">
                  <div className="text-xs font-extrabold text-[#8A6120]">
                    🤝 Ortaklık Teklifi Gönder
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#6B7671]">
                      Kime Teklif Edilecek?
                    </label>
                    <select
                      value={targetId}
                      onChange={(e) => setTargetId(e.target.value)}
                      className="w-full mt-1 px-2.5 py-2 rounded-lg bg-white border border-[#E3DACB] text-xs font-bold"
                    >
                      {otherActivePlayers.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.avatar} {p.name} ({p.cash}M)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] font-bold text-[#2C3531]">
                      <span>Karşı Tarafın Hissesi: %{sharePct}</span>
                      <span>
                        Senin: %
                        {(myHolding ? myHolding.percentage : 100) - sharePct}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={myHolding ? Math.max(10, myHolding.percentage - 10) : 90}
                      step={10}
                      value={sharePct}
                      onChange={(e) => {
                        const pct = Number(e.target.value);
                        setSharePct(pct);
                        if (tile.price) {
                          setCustomPrice(Math.round((tile.price * pct) / 100));
                        }
                      }}
                      className="w-full accent-[#D4A359] mt-1"
                    />
                  </div>
                  {tile.owners.length > 0 && (
                    <div>
                      <label className="text-[11px] font-semibold text-[#6B7671]">
                        İstediğin Tutar (M)
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={2000}
                        value={customPrice}
                        onChange={(e) => setCustomPrice(Number(e.target.value))}
                        className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E3DACB] text-xs font-bold"
                      />
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSubMode('none')}
                      className="py-2 rounded-lg bg-white text-xs font-bold text-[#6B7671]"
                    >
                      İptal
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onProposePartnership(
                          targetId,
                          tile.id,
                          sharePct,
                          tile.owners.length > 0 ? customPrice : undefined
                        );
                        onClose();
                      }}
                      className="py-2 rounded-lg bg-[#D4A359] text-white text-xs font-bold"
                    >
                      Teklifi Gönder
                    </button>
                  </div>
                </div>
              )}

              {/* Sub-form: Secret Share Sale (Betrayal) */}
              {subMode === 'secret' && thirdPartyPlayers.length > 0 && (
                <div className="p-3 rounded-xl bg-[#FCECEC]/80 border border-[#F2CACA] space-y-2.5">
                  <div className="text-xs font-extrabold text-[#B54848]">
                    🗡️ Gizli Hisse Satışı (İhanet)
                  </div>
                  <p className="text-[11px] text-[#7D4444]">
                    Mevcut ortağının haberi olmadan %{myHolding?.percentage} hisseni 3. bir oyuncuya sat. Haber bandında sadece gizli el değişimi yazar!
                  </p>
                  <select
                    value={
                      thirdPartyPlayers.some((p) => p.id === targetId)
                        ? targetId
                        : thirdPartyPlayers[0].id
                    }
                    onChange={(e) => setTargetId(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#E3DACB] text-xs font-bold"
                  >
                    {thirdPartyPlayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.avatar} {p.name} ({p.cash}M)
                      </option>
                    ))}
                  </select>
                  <div>
                    <label className="text-[11px] font-semibold text-[#7D4444]">
                      Gizli Satış Fiyatı (M)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={2000}
                      value={customPrice}
                      onChange={(e) => setCustomPrice(Number(e.target.value))}
                      className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E3DACB] text-xs font-bold"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSubMode('none')}
                      className="py-2 rounded-lg bg-white text-xs font-bold text-[#6B7671]"
                    >
                      İptal
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const recipient = thirdPartyPlayers.some((p) => p.id === targetId)
                          ? targetId
                          : thirdPartyPlayers[0].id;
                        onProposeSecretSale(recipient, tile.id, customPrice);
                        onClose();
                      }}
                      className="py-2 rounded-lg bg-[#D96B6B] text-white text-xs font-bold"
                    >
                      Gizlice Teklif Et
                    </button>
                  </div>
                </div>
              )}

              {/* Sub-form: Full Share Sale to Player */}
              {subMode === 'full_sale' && myHolding && otherActivePlayers.length > 0 && (
                <div className="p-3 rounded-xl bg-[#EBF2EE] border border-[#C8DED2] space-y-2.5">
                  <div className="text-xs font-extrabold text-[#3B5B4E]">
                    🏷️ Tapunu / Hisseni Oyuncuya Tamamen Sat (%{myHolding.percentage})
                  </div>
                  <p className="text-[11px] text-[#4B6B5E]">
                    Bu tapudaki tüm hisseni istediğin bir oyuncuya kendi belirlediğin fiyattan devretmek için teklif yolla.
                  </p>
                  <select
                    value={
                      otherActivePlayers.some((p) => p.id === targetId)
                        ? targetId
                        : otherActivePlayers[0].id
                    }
                    onChange={(e) => setTargetId(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#C8DED2] text-xs font-bold"
                  >
                    {otherActivePlayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.avatar} {p.name} ({p.cash}M)
                      </option>
                    ))}
                  </select>
                  <div>
                    <label className="text-[11px] font-semibold text-[#3B5B4E]">
                      İstediğin Satış Fiyatı (M)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={5000}
                      value={customPrice}
                      onChange={(e) => setCustomPrice(Number(e.target.value))}
                      className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#C8DED2] text-xs font-bold"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSubMode('none')}
                      className="py-2 rounded-lg bg-white text-xs font-bold text-[#6B7671]"
                    >
                      İptal
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const buyer = otherActivePlayers.some((p) => p.id === targetId)
                          ? targetId
                          : otherActivePlayers[0].id;
                        onProposeFullSale(buyer, tile.id, customPrice);
                        onClose();
                      }}
                      className="py-2 rounded-lg bg-[#5F8575] text-white text-xs font-bold"
                    >
                      Satış Teklifi Gönder
                    </button>
                  </div>
                </div>
              )}

              {/* Sub-form: Direct Buy Offer to Rival Owner */}
              {subMode === 'buy_request' && rivalOwners.length > 0 && (
                <div className="p-3 rounded-xl bg-[#FBF3E4]/85 border border-[#EEDAB8] space-y-2.5">
                  <div className="text-xs font-extrabold text-[#8A6120]">
                    💰 Satın Alma Teklifi Gönder
                  </div>
                  <p className="text-[11px] text-[#6E5120]">
                    Ortak olmak istemeyen bir rakibe, tapusunu tamamen satın almak için cazip bir fiyat teklif et!
                  </p>
                  <select
                    value={
                      rivalOwners.some((r) => r.player?.id === targetId)
                        ? targetId
                        : rivalOwners[0].player!.id
                    }
                    onChange={(e) => setTargetId(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#EEDAB8] text-xs font-bold"
                  >
                    {rivalOwners.map((r) => (
                      <option key={r.player!.id} value={r.player!.id}>
                        {r.player!.avatar} {r.player!.name} (%{r.holding.percentage} hisse)
                      </option>
                    ))}
                  </select>
                  <div>
                    <label className="text-[11px] font-semibold text-[#8A6120]">
                      Teklif Ettiğin Tutar (M)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={5000}
                      value={customPrice}
                      onChange={(e) => setCustomPrice(Number(e.target.value))}
                      className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#EEDAB8] text-xs font-bold"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSubMode('none')}
                      className="py-2 rounded-lg bg-white text-xs font-bold text-[#6B7671]"
                    >
                      İptal
                    </button>
                    <button
                      type="button"
                      disabled={
                        (me?.cash || 0) + (room.bankerSecret?.stash || 0) < customPrice
                      }
                      onClick={() => {
                        const seller = rivalOwners.some((r) => r.player?.id === targetId)
                          ? targetId
                          : rivalOwners[0].player!.id;
                        onProposeBuyRequest(seller, tile.id, customPrice);
                        onClose();
                      }}
                      className="py-2 rounded-lg bg-[#D4A359] disabled:opacity-40 text-white text-xs font-bold"
                    >
                      Teklif Gönder ({customPrice}M)
                    </button>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              {subMode === 'none' && (
                <div className="space-y-2 pt-1">
                  {isBuyableNow && (
                    <button
                      type="button"
                      onClick={() => {
                        onBuyTile(tile.id, isAuction);
                        onClose();
                      }}
                      disabled={
                        (me?.cash || 0) + (room.bankerSecret?.stash || 0) < effectivePrice
                      }
                      className="w-full py-2.5 rounded-xl bg-[#5F8575] hover:bg-[#4B6B5E] disabled:opacity-40 text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      Satın Al ({effectivePrice}M{isAuction ? ' — İhale' : ''})
                    </button>
                  )}

                  {myHolding && tile.type === 'district' && tile.houses < MAX_BUILDING_LEVEL && tile.houseCost && (
                    houseCheck?.allowed ? (
                      <button
                        type="button"
                        onClick={() => {
                          onBuildHouse(tile.id);
                          onClose();
                        }}
                        className={`w-full py-2.5 rounded-xl text-white text-xs font-extrabold flex items-center justify-center gap-1.5 ${
                          isNextHotel
                            ? 'bg-[#D4A359] hover:bg-[#B8873D]'
                            : 'bg-[#5F8575] hover:bg-[#4B6B5E]'
                        }`}
                      >
                        <Home className="w-4 h-4" />
                        {isNextHotel
                          ? `🏨 Otel Dik (Toplam ${nextBuildCost}M — Hisseye Bölünür)`
                          : `Ev Dik (${tile.houses + 1}/4 • Toplam ${nextBuildCost}M)`}
                      </button>
                    ) : firstRivalOwner && canProposeExistingPartner ? (
                      <button
                        type="button"
                        onClick={() => {
                          setTargetId(firstRivalOwner.id);
                          setSharePct(
                            Math.min(50, Math.max(10, myHolding.percentage - 10))
                          );
                          setCustomPrice(tile.price ? Math.round(tile.price * 0.4) : 60);
                          setSubMode('partner');
                        }}
                        className="w-full py-2.5 rounded-xl bg-[#D4A359] hover:bg-[#B8873D] text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                      >
                        <Handshake className="w-4 h-4" />
                        {firstRivalOwner.name.replace(' (Bot)', '')} ile Ortaklık Kurup İnşaat Kilidini Aç
                      </button>
                    ) : (
                      <div className="w-full py-2 px-3 rounded-xl bg-[#F5F2EC] border border-[#E5DDD0] text-[#7A847F] text-[11px] font-bold flex items-center justify-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        Ev / Otel Dikmek İçin Tüm Renk Grubu Tamamlanmalı
                      </div>
                    )
                  )}

                  {(canProposeUnownedPartner || canProposeExistingPartner) && (
                    <button
                      type="button"
                      onClick={() => {
                        setTargetId(otherActivePlayers[0]?.id || '');
                        setSharePct(
                          myHolding ? Math.min(50, Math.max(10, myHolding.percentage - 10)) : 50
                        );
                        setCustomPrice(tile.price ? Math.round(tile.price * 0.5) : 60);
                        setSubMode('partner');
                      }}
                      className="w-full py-2.5 rounded-xl bg-[#FBF3E4] hover:bg-[#F4E6C9] text-[#9E722C] text-xs font-extrabold flex items-center justify-center gap-1.5 border border-[#EEDAB8]"
                    >
                      <Handshake className="w-4 h-4" />
                      Ortaklık Teklif Et
                    </button>
                  )}

                  {canFullSell && myHolding && (
                    <button
                      type="button"
                      onClick={() => {
                        setTargetId(otherActivePlayers[0].id);
                        setCustomPrice(
                          tile.price
                            ? Math.round((tile.price * myHolding.percentage) / 100 * 1.15)
                            : 150
                        );
                        setSubMode('full_sale');
                      }}
                      className="w-full py-2.5 rounded-xl bg-[#EBF2EE] hover:bg-[#DCEAE2] text-[#3B5B4E] text-xs font-extrabold flex items-center justify-center gap-1.5 border border-[#C8DED2]"
                    >
                      <Tag className="w-4 h-4" />
                      Tapunu / Hisseni Oyuncuya Sat (%{myHolding.percentage})
                    </button>
                  )}

                  {canBuyFromRival && (
                    <button
                      type="button"
                      onClick={() => {
                        const first = rivalOwners[0];
                        setTargetId(first.player!.id);
                        setCustomPrice(
                          tile.price
                            ? Math.round((tile.price * first.holding.percentage) / 100 * 1.25)
                            : 200
                        );
                        setSubMode('buy_request');
                      }}
                      className="w-full py-2.5 rounded-xl bg-[#FBF3E4] hover:bg-[#F5E6C8] text-[#8A6120] text-xs font-extrabold flex items-center justify-center gap-1.5 border border-[#EEDAB8]"
                    >
                      <Coins className="w-4 h-4" />
                      Satın Alma Teklifi Gönder (Tapuyu İste)
                    </button>
                  )}

                  {canSecretSell && (
                    <button
                      type="button"
                      onClick={() => {
                        setTargetId(thirdPartyPlayers[0].id);
                        setCustomPrice(
                          tile.price && myHolding
                            ? Math.round((tile.price * myHolding.percentage) / 100)
                            : 70
                        );
                        setSubMode('secret');
                      }}
                      className="w-full py-2.5 rounded-xl bg-[#FCECEC] hover:bg-[#F7DCDC] text-[#C25252] text-xs font-extrabold flex items-center justify-center gap-1.5 border border-[#F2CACA]"
                    >
                      <EyeOff className="w-4 h-4" />
                      Hisseni Gizlice Sat (İhanet)
                    </button>
                  )}

                  {myHolding && (
                    <div className="grid grid-cols-2 gap-2">
                      {tile.houses > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            onSellHouse(tile.id);
                            onClose();
                          }}
                          className="py-2 rounded-xl bg-[#FAF7F2] border border-[#E3DACB] text-xs font-bold text-[#5E6A64]"
                        >
                          {tile.houses === MAX_BUILDING_LEVEL
                            ? `Otel Sat (+${Math.round(hotelCost * 0.5)}M)`
                            : `Ev Sat (+${Math.round((tile.houseCost || 0) * 0.5)}M)`}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onSellShareBank(tile.id);
                          onClose();
                        }}
                        className={`py-2 rounded-xl bg-[#FAF7F2] border border-[#E3DACB] text-xs font-bold text-[#D96B6B] flex items-center justify-center gap-1 ${
                          tile.houses === 0 ? 'col-span-2' : ''
                        }`}
                      >
                        <Banknote className="w-3.5 h-3.5" />
                        Bankaya İade Et (%60)
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
