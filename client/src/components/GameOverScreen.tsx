import React from 'react';
import { Trophy, RotateCcw } from 'lucide-react';
import { RoomPublicState } from '@shared/types';

interface GameOverScreenProps {
  room: RoomPublicState;
  onLeaveRoom: () => void;
}

export const GameOverScreen: React.FC<GameOverScreenProps> = ({
  room,
  onLeaveRoom,
}) => {
  const winner = room.endGameAwards[0];

  return (
    <div className="min-h-screen bg-[#FAF7F2] p-4 max-w-md mx-auto flex flex-col justify-between space-y-4">
      <div className="space-y-4">
        <div className="bg-white rounded-3xl p-5 border border-[#E8E1D5] shadow-sm text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FBF3E4] flex items-center justify-center text-[#D4A359]">
            <Trophy className="w-8 h-8" />
          </div>
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#5F8575]">
            Oyun Tamamlandı •{' '}
            {room.maxTurns === 0
              ? `Tur ${room.turnNumber} (Sınırsız)`
              : `Tur ${Math.min(room.turnNumber, room.maxTurns)}/${room.maxTurns}`}
          </span>
          <h1 className="text-2xl font-extrabold text-[#2C3531]">
            {winner ? `${winner.avatar} ${winner.playerName} Kazandı!` : 'Oyun Bitti'}
          </h1>
          {winner && (
            <p className="text-xs font-bold text-[#5F8575]">
              Toplam Varlık: {winner.netWorth}M
            </p>
          )}
        </div>

        {/* Awards & Leaderboard */}
        <div className="space-y-2.5">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#6B7671] px-1">
            Masa Unvanları & Sıralama
          </h2>
          {room.endGameAwards.map((award) => (
            <div
              key={award.playerId}
              className={`bg-white rounded-2xl p-3.5 border shadow-xs flex items-center justify-between gap-3 ${
                award.rank === 1
                  ? 'border-[#D4A359] ring-2 ring-[#D4A359]/25'
                  : 'border-[#E8E1D5]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-full bg-[#FAF7F2] border border-[#E3DACB] flex items-center justify-center text-sm font-extrabold text-[#2C3531] shrink-0">
                  #{award.rank}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-[#2C3531] truncate">
                    {award.avatar} {award.playerName}
                  </div>
                  <div className="text-xs font-bold text-[#D4A359]">
                    {award.title}
                  </div>
                  <div className="text-[11px] text-[#6B7671]">
                    {award.description}
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-sm font-extrabold text-[#5F8575]">
                  {award.netWorth}M
                </div>
                <div className="text-[10px] text-[#6B7671]">Varlık</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={onLeaveRoom}
        className="w-full py-3.5 rounded-2xl bg-[#5F8575] hover:bg-[#4B6B5E] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm"
      >
        <RotateCcw className="w-4 h-4" />
        Yeni Masa Kur / Lobiye Dön
      </button>
    </div>
  );
};
