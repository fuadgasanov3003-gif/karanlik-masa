import React, { useEffect, useState } from 'react';
import { Handshake, ScrollText, EyeOff, Check, X } from 'lucide-react';
import { RoomPublicState } from '@shared/types';

interface TradeTabProps {
  room: RoomPublicState;
  initialSection?: 'offers' | 'partner' | 'secret' | 'loan';
  onProposePartnership: (
    toPlayerId: string,
    tileId: number,
    targetShare: number,
    customPrice?: number
  ) => void;
  onProposeSecretSale: (toPlayerId: string, tileId: number, price: number) => void;
  onProposeFullSale: (toPlayerId: string, tileId: number, price: number) => void;
  onProposeBuyRequest: (toPlayerId: string, tileId: number, price: number) => void;
  onRespondTrade: (offerId: string, accept: boolean) => void;
  onRequestLoan: (lenderId: string, amount: number) => void;
  onRespondLoan: (loanId: string, accept: boolean) => void;
}

export const TradeTab: React.FC<TradeTabProps> = ({
  room,
  initialSection = 'offers',
  onProposePartnership,
  onProposeSecretSale,
  onProposeFullSale,
  onProposeBuyRequest,
  onRespondTrade,
  onRequestLoan,
  onRespondLoan,
}) => {
  const me = room.players.find((p) => p.id === room.myPlayerId);
  const currentPlayer = room.players[room.currentTurnIndex];
  const isMyTurn = currentPlayer?.id === room.myPlayerId;
  const others = room.players.filter((p) => !p.bankrupt && p.id !== room.myPlayerId);

  const myOwnedTiles = room.tiles.filter((t) =>
    t.owners.some((o) => o.playerId === room.myPlayerId && o.percentage > 10)
  );
  const myAnyOwnedTiles = room.tiles.filter((t) =>
    t.owners.some((o) => o.playerId === room.myPlayerId)
  );
  const rivalOwnedTiles = room.tiles.filter(
    (t) =>
      (t.type === 'district' || t.type === 'transit') &&
      t.owners.some((o) => o.playerId !== room.myPlayerId)
  );
  const standingUnownedTile =
    isMyTurn &&
    room.turnPhase === 'post_roll' &&
    me
      ? room.tiles.find(
          (t) =>
            t.id === me.position &&
            (t.type === 'district' || t.type === 'transit') &&
            t.owners.length === 0 &&
            t.price !== undefined
        ) || null
      : null;

  const partnerCandidateTiles = [
    ...(standingUnownedTile ? [standingUnownedTile] : []),
    ...myOwnedTiles,
  ];
  const myCoOwnedTiles = room.tiles.filter(
    (t) =>
      t.owners.length >= 2 &&
      t.owners.some((o) => o.playerId === room.myPlayerId)
  );

  // Partnership & Direct Buy/Sell form state
  const [section, setSection] = useState<'offers' | 'partner' | 'secret' | 'loan'>(initialSection);
  const [dealSubMode, setDealSubMode] = useState<'partner' | 'full_sale' | 'buy_request'>('partner');
  const [selectedTileId, setSelectedTileId] = useState<number>(
    partnerCandidateTiles[0]?.id ?? -1
  );
  const [targetId, setTargetId] = useState<string>(others[0]?.id || '');
  const [sharePct, setSharePct] = useState<number>(50);
  const [offerPrice, setOfferPrice] = useState<number>(80);
  const [loanAmount, setLoanAmount] = useState<number>(100);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (others.length > 0 && !others.some((o) => o.id === targetId)) {
      setTargetId(others[0].id);
    }
  }, [others, targetId]);

  const incomingOffers = room.tradeOffers.filter(
    (o) => o.toPlayerId === room.myPlayerId && o.status === 'pending'
  );
  const outgoingOffers = room.tradeOffers.filter(
    (o) => o.fromPlayerId === room.myPlayerId && o.status === 'pending'
  );
  const incomingLoans = room.loans.filter(
    (l) => l.lenderId === room.myPlayerId && l.status === 'pending'
  );
  const activeLoans = room.loans.filter((l) => l.status === 'active');

  const getPlayerName = (id: string) => {
    const p = room.players.find((pl) => pl.id === id);
    return p ? `${p.avatar} ${p.name}` : 'Oyuncu';
  };

  const getTileName = (id: number) =>
    room.tiles.find((t) => t.id === id)?.name || `Kare #${id}`;

  const pendingBadge = incomingOffers.length + incomingLoans.length;

  return (
    <div className="space-y-3 pb-4">
      {/* Sub-navigation pills */}
      <div className="grid grid-cols-4 gap-1 bg-white p-1 rounded-xl border border-[#E8E1D5]">
        <button
          type="button"
          onClick={() => setSection('offers')}
          className={`py-2 rounded-lg text-[11px] font-bold relative ${
            section === 'offers'
              ? 'bg-[#5F8575] text-white'
              : 'text-[#6B7671]'
          }`}
        >
          Teklifler
          {pendingBadge > 0 && (
            <span className="ml-1 px-1.5 py-0.2 rounded-full bg-[#D96B6B] text-white text-[9px]">
              {pendingBadge}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            setSection('partner');
            if (myOwnedTiles.length > 0 && !myOwnedTiles.some((t) => t.id === selectedTileId)) {
              setSelectedTileId(myOwnedTiles[0].id);
            }
          }}
          className={`py-2 rounded-lg text-[11px] font-bold ${
            section === 'partner'
              ? 'bg-[#D4A359] text-white'
              : 'text-[#6B7671]'
          }`}
        >
          Ortaklık
        </button>
        <button
          type="button"
          onClick={() => {
            setSection('secret');
            if (myCoOwnedTiles.length > 0) {
              setSelectedTileId(myCoOwnedTiles[0].id);
            }
          }}
          className={`py-2 rounded-lg text-[11px] font-bold ${
            section === 'secret'
              ? 'bg-[#D96B6B] text-white'
              : 'text-[#6B7671]'
          }`}
        >
          Gizli Satış
        </button>
        <button
          type="button"
          onClick={() => setSection('loan')}
          className={`py-2 rounded-lg text-[11px] font-bold ${
            section === 'loan'
              ? 'bg-[#2C3531] text-white'
              : 'text-[#6B7671]'
          }`}
        >
          Senet/Borç
        </button>
      </div>

      {/* SECTION 1: Pending Offers & Active Loans */}
      {section === 'offers' && (
        <div className="space-y-3">
          {incomingOffers.length === 0 &&
          incomingLoans.length === 0 &&
          outgoingOffers.length === 0 &&
          activeLoans.length === 0 ? (
            <div className="bg-white rounded-2xl p-6 text-center border border-[#E8E1D5]">
              <Handshake className="w-8 h-8 text-[#B7B0A3] mx-auto mb-2" />
              <p className="text-xs font-bold text-[#2C3531]">
                Henüz aktif teklif veya senet yok
              </p>
              <p className="text-[11px] text-[#6B7671] mt-1">
                Yukarıdaki sekmelerden ortaklık kurabilir, gizli hisse satışı teklif edebilir veya senetle borç isteyebilirsin.
              </p>
            </div>
          ) : null}

          {incomingOffers.map((offer) => {
            const isBuyReq = offer.type === 'buy_request';
            const myPower = (me?.cash || 0) + (room.bankerSecret?.stash || 0);
            const acceptDisabled = !isBuyReq && myPower < offer.price;

            return (
              <div
                key={offer.id}
                className={`rounded-2xl p-3.5 border shadow-xs space-y-2.5 ${
                  offer.type === 'secret_sale'
                    ? 'bg-[#FCECEC]/70 border-[#F2CACA]'
                    : isBuyReq
                    ? 'bg-[#FBF3E4]/75 border-[#EEDAB8]'
                    : 'bg-white border-[#E8E1D5]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#2C3531]">
                    {offer.type === 'secret_sale'
                      ? '🗡️ GİZLİ HİSSE TEKLİFİ'
                      : offer.type === 'full_sale'
                      ? '🏷️ Tam Tapu / Hisse Satış Teklifi'
                      : isBuyReq
                      ? '💰 Tapu Satın Alma Teklifi'
                      : offer.type === 'partnership_buy'
                      ? '🤝 Ortak Alım Teklifi'
                      : '🤝 Hisse Ortaklığı Teklifi'}
                  </span>
                  <span className="text-xs font-extrabold text-[#5F8575]">
                    {offer.price}M
                  </span>
                </div>
                <p className="text-xs text-[#5E6A64]">
                  {isBuyReq ? (
                    <>
                      <strong>{getPlayerName(offer.fromPlayerId)}</strong>, senin{' '}
                      <strong>{getTileName(offer.tileId)}</strong> (%{offer.offeredShare}) tapunu{' '}
                      <strong>{offer.price}M</strong> karşılığında tamamen satın almak istiyor!
                    </>
                  ) : (
                    <>
                      <strong>{getPlayerName(offer.fromPlayerId)}</strong>,{' '}
                      <strong>{getTileName(offer.tileId)}</strong> mülkünün{' '}
                      <strong>%{offer.offeredShare}</strong> hissesini sana{' '}
                      <strong>{offer.price}M</strong> karşılığında teklif ediyor.
                    </>
                  )}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onRespondTrade(offer.id, false)}
                    className="py-2 rounded-xl bg-[#FAF7F2] text-[#D96B6B] text-xs font-bold flex items-center justify-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" /> Reddet
                  </button>
                  <button
                    type="button"
                    disabled={acceptDisabled}
                    onClick={() => onRespondTrade(offer.id, true)}
                    className="py-2 rounded-xl bg-[#5F8575] disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />{' '}
                    {isBuyReq ? `Sat (+${offer.price}M)` : 'Kabul Et'}
                  </button>
                </div>
              </div>
            );
          })}

          {incomingLoans.map((loan) => (
            <div
              key={loan.id}
              className="bg-white rounded-2xl p-3.5 border border-[#EEDAB8] shadow-xs space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-[#8A6120]">
                  📜 Acil Senet / Borç Talebi
                </span>
                <span className="text-xs font-extrabold text-[#5F8575]">
                  {loan.principal}M → {loan.repayAmount}M
                </span>
              </div>
              <p className="text-xs text-[#5E6A64]">
                <strong>{getPlayerName(loan.borrowerId)}</strong> senden{' '}
                <strong>{loan.principal}M</strong> nakit istiyor. 3 tur sonra{' '}
                <strong>{loan.repayAmount}M</strong> (%20 faizle) otomatik hesabına geçer.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onRespondLoan(loan.id, false)}
                  className="py-2 rounded-xl bg-[#FAF7F2] text-[#D96B6B] text-xs font-bold"
                >
                  Reddet
                </button>
                <button
                  type="button"
                  disabled={(me?.cash || 0) < loan.principal}
                  onClick={() => onRespondLoan(loan.id, true)}
                  className="py-2 rounded-xl bg-[#D4A359] disabled:opacity-40 text-white text-xs font-bold"
                >
                  Borç Ver ({loan.principal}M)
                </button>
              </div>
            </div>
          ))}

          {outgoingOffers.length > 0 && (
            <div className="bg-white rounded-2xl p-3.5 border border-[#E8E1D5] space-y-2">
              <div className="text-xs font-extrabold text-[#2C3531]">
                Bekleyen Tekliflerin
              </div>
              {outgoingOffers.map((o) => (
                <div
                  key={o.id}
                  className="text-xs text-[#5E6A64] flex items-center justify-between p-2 rounded-xl bg-[#FAF7F2]"
                >
                  <span>
                    {o.type === 'secret_sale'
                      ? '🗡️ '
                      : o.type === 'full_sale'
                      ? '🏷️ '
                      : o.type === 'buy_request'
                      ? '💰 '
                      : '🤝 '}
                    {getTileName(o.tileId)} (%{o.offeredShare}) → {getPlayerName(o.toPlayerId)}
                  </span>
                  <span className="font-bold text-[#D4A359]">{o.price}M</span>
                </div>
              ))}
            </div>
          )}

          {activeLoans.length > 0 && (
            <div className="bg-white rounded-2xl p-3.5 border border-[#E8E1D5] space-y-2">
              <div className="text-xs font-extrabold text-[#2C3531] flex items-center gap-1.5">
                <ScrollText className="w-3.5 h-3.5 text-[#D4A359]" />
                Aktif Senetler (%20 Faizli)
              </div>
              {activeLoans.map((l) => (
                <div
                  key={l.id}
                  className="text-xs p-2.5 rounded-xl bg-[#FAF7F2] flex items-center justify-between"
                >
                  <div>
                    <div className="font-bold text-[#2C3531]">
                      {getPlayerName(l.borrowerId)} → {getPlayerName(l.lenderId)}
                    </div>
                    <div className="text-[10px] text-[#6B7671]">
                      Vade: Tur {l.dueTurn} (Kalan: {Math.max(0, l.dueTurn - room.turnNumber)} tur)
                    </div>
                  </div>
                  <span className="font-extrabold text-[#D96B6B]">
                    {l.repayAmount}M
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: Partnership OR Direct Full Tapu Buy/Sell */}
      {section === 'partner' && (
        <div className="bg-white rounded-2xl p-4 border border-[#E8E1D5] space-y-3">
          {/* 3-way sub-mode pill: Ortaklık | Tapumu Sat | Tapu İste */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#FAF7F2] border border-[#EDE6DA]">
            {(
              [
                { id: 'partner', label: '🤝 Ortaklık' },
                { id: 'full_sale', label: '🏷️ Tapumu Sat' },
                { id: 'buy_request', label: '💰 Tapu İste' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setDealSubMode(m.id);
                  if (m.id === 'full_sale' && myAnyOwnedTiles.length > 0) {
                    const t = myAnyOwnedTiles[0];
                    setSelectedTileId(t.id);
                    setOfferPrice(t.price ? Math.round(t.price * 1.15) : 150);
                  } else if (m.id === 'buy_request' && rivalOwnedTiles.length > 0) {
                    const t = rivalOwnedTiles[0];
                    setSelectedTileId(t.id);
                    setOfferPrice(t.price ? Math.round(t.price * 1.25) : 200);
                  }
                }}
                className={`py-1.5 rounded-lg text-[10.5px] font-extrabold transition-colors ${
                  dealSubMode === m.id
                    ? 'bg-white text-[#2C3531] shadow-xs'
                    : 'text-[#6B7671]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {dealSubMode === 'full_sale' ? (
            myAnyOwnedTiles.length === 0 ? (
              <p className="text-xs text-[#6B7671]">
                Satabileceğin bir tapu veya hissen henüz yok.
              </p>
            ) : (
              (() => {
                const activeTile =
                  myAnyOwnedTiles.find((t) => t.id === selectedTileId) || myAnyOwnedTiles[0];
                const myShare =
                  activeTile.owners.find((o) => o.playerId === room.myPlayerId)?.percentage || 100;
                return (
                  <>
                    <p className="text-[11px] text-[#6B7671]">
                      Tapudaki tüm hisseni (%{myShare}) istediğin fiyattan başka bir oyuncuya tamamen devret.
                    </p>
                    <div>
                      <label className="text-[11px] font-bold text-[#5E6A64]">Satılacak Mülk</label>
                      <select
                        value={activeTile.id}
                        onChange={(e) => {
                          const nextId = Number(e.target.value);
                          setSelectedTileId(nextId);
                          const t = myAnyOwnedTiles.find((x) => x.id === nextId);
                          if (t?.price) setOfferPrice(Math.round(t.price * 1.15));
                        }}
                        className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E3DACB] text-xs font-bold"
                      >
                        {myAnyOwnedTiles.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} (Hissen: %
                            {t.owners.find((o) => o.playerId === room.myPlayerId)?.percentage} • Değer {t.price}M)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-[#5E6A64]">Alıcı Oyuncu</label>
                      <select
                        value={targetId}
                        onChange={(e) => setTargetId(e.target.value)}
                        className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E3DACB] text-xs font-bold"
                      >
                        {others.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.avatar} {p.name} ({p.cash}M)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-[#5E6A64]">
                        İstediğin Fiyat (M)
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={5000}
                        value={offerPrice}
                        onChange={(e) => setOfferPrice(Number(e.target.value))}
                        className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E3DACB] text-xs font-bold"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={!targetId}
                      onClick={() => {
                        onProposeFullSale(targetId, activeTile.id, offerPrice);
                        setSection('offers');
                      }}
                      className="w-full py-2.5 rounded-xl bg-[#5F8575] hover:bg-[#4B6B5E] text-white text-xs font-extrabold"
                    >
                      Tam Satış Teklifi Gönder ({offerPrice}M)
                    </button>
                  </>
                );
              })()
            )
          ) : dealSubMode === 'buy_request' ? (
            rivalOwnedTiles.length === 0 ? (
              <p className="text-xs text-[#6B7671]">
                Diğer oyuncuların sahip olduğu bir tapu henüz yok.
              </p>
            ) : (
              (() => {
                const activeTile =
                  rivalOwnedTiles.find((t) => t.id === selectedTileId) || rivalOwnedTiles[0];
                const ownersOfTile = activeTile.owners
                  .filter((o) => o.playerId !== room.myPlayerId)
                  .map((o) => ({
                    holding: o,
                    player: room.players.find((p) => p.id === o.playerId && !p.bankrupt),
                  }))
                  .filter((x) => Boolean(x.player));
                const chosenSeller = ownersOfTile.some((x) => x.player?.id === targetId)
                  ? targetId
                  : ownersOfTile[0]?.player?.id || '';

                return (
                  <>
                    <p className="text-[11px] text-[#6B7671]">
                      Ortak olmak istemeyen bir rakibin tapusuna doğrudan satın alma teklifi gönder!
                    </p>
                    <div>
                      <label className="text-[11px] font-bold text-[#5E6A64]">İstediğin Mülk</label>
                      <select
                        value={activeTile.id}
                        onChange={(e) => {
                          const nextId = Number(e.target.value);
                          setSelectedTileId(nextId);
                          const t = rivalOwnedTiles.find((x) => x.id === nextId);
                          if (t?.price) setOfferPrice(Math.round(t.price * 1.25));
                        }}
                        className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E3DACB] text-xs font-bold"
                      >
                        {rivalOwnedTiles.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} (Değer {t.price}M)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-[#5E6A64]">Tapu Sahibi</label>
                      <select
                        value={chosenSeller}
                        onChange={(e) => setTargetId(e.target.value)}
                        className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E3DACB] text-xs font-bold"
                      >
                        {ownersOfTile.map((x) => (
                          <option key={x.player!.id} value={x.player!.id}>
                            {x.player!.avatar} {x.player!.name} (%{x.holding.percentage} hisse)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-[#5E6A64]">
                        Teklif Ettiğin Tutar (M)
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={5000}
                        value={offerPrice}
                        onChange={(e) => setOfferPrice(Number(e.target.value))}
                        className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E3DACB] text-xs font-bold"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={
                        !chosenSeller ||
                        (me?.cash || 0) + (room.bankerSecret?.stash || 0) < offerPrice
                      }
                      onClick={() => {
                        onProposeBuyRequest(chosenSeller, activeTile.id, offerPrice);
                        setSection('offers');
                      }}
                      className="w-full py-2.5 rounded-xl bg-[#D4A359] hover:bg-[#B8873D] disabled:opacity-40 text-white text-xs font-extrabold"
                    >
                      Satın Alma Teklifi Gönder ({offerPrice}M)
                    </button>
                  </>
                );
              })()
            )
          ) : (
            <>
              <div className="text-sm font-extrabold text-[#2C3531] flex items-center gap-1.5">
                <Handshake className="w-4 h-4 text-[#D4A359]" />
                Ortaklık Teklif Et
              </div>
              {partnerCandidateTiles.length === 0 ? (
            <p className="text-xs text-[#6B7671]">
              Ortaklık teklif edebilmek için önce bir mülk satın almalı veya sahipsiz bir semtin üzerinde durmalısın.
            </p>
          ) : (
            (() => {
              const activeTile =
                partnerCandidateTiles.find((t) => t.id === selectedTileId) ||
                partnerCandidateTiles[0];
              const isUnowned = activeTile.owners.length === 0;
              const myShare = isUnowned
                ? 100
                : activeTile.owners.find((o) => o.playerId === room.myPlayerId)?.percentage || 100;
              const maxOfferShare = Math.max(10, myShare - 10);
              const effectiveShare = Math.min(sharePct, maxOfferShare);
              const autoTargetCost = activeTile.price
                ? Math.round((activeTile.price * effectiveShare) / 100)
                : 50;

              return (
                <>
                  <div>
                    <label className="text-[11px] font-bold text-[#5E6A64]">Mülk Seç</label>
                    <select
                      value={activeTile.id}
                      onChange={(e) => {
                        const nextId = Number(e.target.value);
                        setSelectedTileId(nextId);
                        const t = partnerCandidateTiles.find((pt) => pt.id === nextId);
                        if (t?.price) {
                          setOfferPrice(Math.round(t.price * 0.5));
                        }
                      }}
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E3DACB] text-xs font-bold"
                    >
                      {partnerCandidateTiles.map((t) => {
                        const h = t.owners.find((o) => o.playerId === room.myPlayerId);
                        return (
                          <option key={t.id} value={t.id}>
                            {t.name}{' '}
                            {t.owners.length === 0
                              ? `(Sahipsiz • Ortak Alım ${t.price}M)`
                              : `(Senin hissen: %${h?.percentage})`}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-[#5E6A64]">Ortak Adayı</label>
                    <select
                      value={targetId}
                      onChange={(e) => setTargetId(e.target.value)}
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E3DACB] text-xs font-bold"
                    >
                      {others.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.avatar} {p.name} ({p.cash}M)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] font-bold">
                      <span>Karşı Tarafın Hissesi: %{effectiveShare}</span>
                      <span>Senin: %{myShare - effectiveShare}</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={maxOfferShare}
                      step={10}
                      value={effectiveShare}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setSharePct(val);
                        if (activeTile.price) {
                          setOfferPrice(Math.round((activeTile.price * val) / 100));
                        }
                      }}
                      className="w-full accent-[#D4A359] mt-1"
                    />
                  </div>
                  {isUnowned ? (
                    <div className="p-2.5 rounded-xl bg-[#FBF3E4] text-[11px] font-bold text-[#8A6120]">
                      Senin ödeyeceğin: {(activeTile.price || 0) - autoTargetCost}M • Ortağının payı: {autoTargetCost}M
                    </div>
                  ) : (
                    <div>
                      <label className="text-[11px] font-bold text-[#5E6A64]">
                        Satış Bedeli (M)
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={2000}
                        value={offerPrice}
                        onChange={(e) => setOfferPrice(Number(e.target.value))}
                        className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E3DACB] text-xs font-bold"
                      />
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={!targetId}
                    onClick={() => {
                      onProposePartnership(
                        targetId,
                        activeTile.id,
                        effectiveShare,
                        isUnowned ? undefined : offerPrice
                      );
                      setSection('offers');
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#D4A359] hover:bg-[#B8873D] text-white text-xs font-extrabold"
                  >
                    Ortaklık Teklifi Gönder
                  </button>
                </>
              );
            })()
          )}
            </>
          )}
        </div>
      )}

      {/* SECTION 3: Secret Share Sale (Betrayal) */}
      {section === 'secret' && (
        <div className="bg-white rounded-2xl p-4 border border-[#F2CACA] space-y-3">
          <div className="text-sm font-extrabold text-[#B54848] flex items-center gap-1.5">
            <EyeOff className="w-4 h-4" />
            Gizli Hisse Satışı (İhanet)
          </div>
          <p className="text-xs text-[#6B7671] leading-relaxed">
            Ortak olduğun bir arsada kendi hisseni ortağının haberi olmadan 3. bir oyuncuya devret! Haber bandında sadece <em>"Bir hissede gizli el değişimi oldu!"</em> yazar.
          </p>
          {myCoOwnedTiles.length === 0 ? (
            <div className="p-3 rounded-xl bg-[#FAF7F2] text-xs text-[#6B7671]">
              Şu an ortaklı bir tapun yok. Önce biriyle ortaklık kurmalısın.
            </div>
          ) : (
            (() => {
              const activeTile =
                myCoOwnedTiles.find((t) => t.id === selectedTileId) || myCoOwnedTiles[0];
              const thirdParties = others.filter(
                (p) => !activeTile.owners.some((o) => o.playerId === p.id)
              );
              const myShare = activeTile.owners.find(
                (o) => o.playerId === room.myPlayerId
              )?.percentage;

              if (thirdParties.length === 0) {
                return (
                  <div className="p-3 rounded-xl bg-[#FAF7F2] text-xs text-[#6B7671]">
                    Bu mülkte dışarıdan 3. bir oyuncu bulunmuyor.
                  </div>
                );
              }

              const chosenTarget = thirdParties.some((p) => p.id === targetId)
                ? targetId
                : thirdParties[0].id;

              return (
                <>
                  <div>
                    <label className="text-[11px] font-bold text-[#5E6A64]">
                      Ortaklı Mülk Seç
                    </label>
                    <select
                      value={activeTile.id}
                      onChange={(e) => setSelectedTileId(Number(e.target.value))}
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E3DACB] text-xs font-bold"
                    >
                      {myCoOwnedTiles.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} (Hissen: %
                          {t.owners.find((o) => o.playerId === room.myPlayerId)?.percentage})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-[#5E6A64]">
                      Gizli Alıcı (3. Oyuncu)
                    </label>
                    <select
                      value={chosenTarget}
                      onChange={(e) => setTargetId(e.target.value)}
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E3DACB] text-xs font-bold"
                    >
                      {thirdParties.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.avatar} {p.name} ({p.cash}M)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-[#5E6A64]">
                      Gizli Satış Fiyatı (%{myShare} hisse için)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={2000}
                      value={offerPrice}
                      onChange={(e) => setOfferPrice(Number(e.target.value))}
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E3DACB] text-xs font-bold"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onProposeSecretSale(chosenTarget, activeTile.id, offerPrice);
                      setSection('offers');
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#D96B6B] hover:bg-[#BD5252] text-white text-xs font-extrabold"
                  >
                    Gizli Teklif Gönder
                  </button>
                </>
              );
            })()
          )}
        </div>
      )}

      {/* SECTION 4: Loan / Promissory Note */}
      {section === 'loan' && (
        <div className="bg-white rounded-2xl p-4 border border-[#E8E1D5] space-y-3">
          <div className="text-sm font-extrabold text-[#2C3531] flex items-center gap-1.5">
            <ScrollText className="w-4 h-4 text-[#5F8575]" />
            Senetle Borç İste (3 Tur • %20 Faiz)
          </div>
          <p className="text-xs text-[#6B7671]">
            Acil nakde ihtiyacın varsa masadaki bir oyuncudan borç isteyebilirsin. 3 tur sonra %20 faizle otomatik kesilir.
          </p>
          <div>
            <label className="text-[11px] font-bold text-[#5E6A64]">
              Kimden İstenecek?
            </label>
            <select
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E3DACB] text-xs font-bold"
            >
              {others.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.avatar} {p.name} ({p.cash}M)
                </option>
              ))}
            </select>
          </div>
          <div>
            <div className="flex justify-between text-[11px] font-bold">
              <span>İstenen Tutar: {loanAmount}M</span>
              <span className="text-[#D96B6B]">
                Geri Ödeme: {Math.round(loanAmount * 1.2)}M
              </span>
            </div>
            <input
              type="range"
              min={20}
              max={800}
              step={20}
              value={loanAmount}
              onChange={(e) => setLoanAmount(Number(e.target.value))}
              className="w-full accent-[#5F8575] mt-1"
            />
          </div>
          <button
            type="button"
            disabled={!targetId}
            onClick={() => {
              onRequestLoan(targetId, loanAmount);
              setSection('offers');
            }}
            className="w-full py-2.5 rounded-xl bg-[#2C3531] text-white text-xs font-extrabold"
          >
            Senet Talebi Gönder
          </button>
        </div>
      )}
    </div>
  );
};
