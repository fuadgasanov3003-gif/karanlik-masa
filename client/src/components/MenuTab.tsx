import React, { useState } from 'react';
import { Volume2, VolumeX, LogOut, Shield, BookOpen, Wifi, Globe, Share2, Check } from 'lucide-react';
import { ROLE_INFO, RoleType, RoomPublicState } from '@shared/types';

interface MenuTabProps {
  room: RoomPublicState;
  muted: boolean;
  lanIps: string[];
  publicUrl: string | null;
  onToggleMute: () => void;
  onLeaveRoom: () => void;
}

export const MenuTab: React.FC<MenuTabProps> = ({
  room,
  muted,
  lanIps,
  publicUrl,
  onToggleMute,
  onLeaveRoom,
}) => {
  const me = room.players.find((p) => p.id === room.myPlayerId);
  const myRole = me?.role ? ROLE_INFO[me.role] : null;
  const [copied, setCopied] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const shareBase = publicUrl || (currentOrigin.startsWith('https://') ? currentOrigin : null);
  const activePort = typeof window !== 'undefined' && window.location.port ? window.location.port : '3001';
  const wifiBase = lanIps.length > 0 ? `http://${lanIps[0]}:${activePort}` : null;

  const copyLink = () => {
    const url = `${shareBase || wifiBase || currentOrigin}/?room=${room.roomCode}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-3 pb-4">
      {/* My Role Card */}
      {myRole && (
        <div className="bg-white rounded-2xl p-4 border-2 border-[#5F8575] shadow-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#5F8575]">
              Senin Rolün
            </span>
            <span className="text-xl">{myRole.badge}</span>
          </div>
          <h3 className="text-base font-extrabold text-[#2C3531]">{myRole.name}</h3>
          <p className="text-xs text-[#5E6A64] leading-relaxed">{myRole.detail}</p>
        </div>
      )}

      {/* Sound & Room Controls */}
      <div className="bg-white rounded-2xl p-3.5 border border-[#E8E1D5] space-y-2.5">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-extrabold text-[#2C3531]">Ses Efektleri</div>
            <div className="text-[11px] text-[#6B7671]">
              Web Audio sentetik zar, para ve alarm sesleri
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleMute}
            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
              muted
                ? 'bg-[#FCECEC] text-[#D96B6B]'
                : 'bg-[#EBF2EE] text-[#5F8575]'
            }`}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            {muted ? 'Sessiz' : 'Açık'}
          </button>
        </div>

        {(shareBase || wifiBase) && (
          <div className="p-2.5 rounded-xl bg-[#FAF7F2] border border-[#E8E1D5] space-y-1.5 text-[11px] text-[#4B6B5E]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold flex items-center gap-1.5">
                {shareBase ? <Globe className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
                Masa: #{room.roomCode}
              </span>
              <button
                type="button"
                onClick={copyLink}
                className="px-2 py-1 rounded-lg bg-[#5F8575] text-white text-[10px] font-bold flex items-center gap-1"
              >
                {copied ? <Check className="w-3 h-3" /> : <Share2 className="w-3 h-3" />}
                {copied ? 'Kopyalandı' : 'Davet Linki'}
              </button>
            </div>
            {shareBase && (
              <div className="font-mono text-[10px] break-all text-[#2C3531]">
                {shareBase}/?room={room.roomCode}
              </div>
            )}
            {wifiBase && (
              <div>
                Wi-Fi: <span className="font-mono">{wifiBase}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* All Roles Reference */}
      <div className="bg-white rounded-2xl p-4 border border-[#E8E1D5] space-y-2.5">
        <h3 className="text-xs font-extrabold text-[#2C3531] flex items-center gap-1.5">
          <BookOpen className="w-4 h-4 text-[#D4A359]" />
          Roller & Denetim Kuralları
        </h3>
        <div className="space-y-2">
          {(Object.keys(ROLE_INFO) as RoleType[]).map((key) => {
            const r = ROLE_INFO[key];
            return (
              <div
                key={key}
                className="p-2.5 rounded-xl bg-[#FAF7F2] border border-[#EDE6DA]"
              >
                <div className="text-xs font-extrabold text-[#2C3531]">
                  {r.badge} {r.name} —{' '}
                  <span className="text-[#5F8575]">{r.shortDesc}</span>
                </div>
                <p className="text-[11px] text-[#6B7671] mt-0.5">{r.detail}</p>
              </div>
            );
          })}
        </div>
        <div className="p-2.5 rounded-xl bg-[#FCECEC]/70 border border-[#F2CACA] text-[11px] text-[#8E3C3C] flex items-start gap-2">
          <Shield className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            <strong>Bankacıyı Denetle:</strong> Bankacı son 3 turda para çaldıysa 2 katı ceza öder ve yetkisi suçlayana geçer. Temizse suçlayan 150M iftira tazminatı öder ve 1 tur hapse girer!
          </span>
        </div>
      </div>

      {/* Recent News Archive */}
      <div className="bg-white rounded-2xl p-4 border border-[#E8E1D5] space-y-2">
        <h3 className="text-xs font-extrabold text-[#2C3531]">Son Masa Kayıtları</h3>
        <div className="space-y-1.5 max-h-40 overflow-y-auto">
          {room.news.slice(0, 15).map((n) => (
            <div
              key={n.id}
              className="text-[11px] text-[#5E6A64] py-1 border-b border-[#F3EEE5] last:border-0"
            >
              <span className="font-bold text-[#9C9488] mr-1">[T{n.turn}]</span>
              {n.text}
            </div>
          ))}
        </div>
      </div>

      {/* Leave Room (2-step confirm so nobody quits accidentally mid-game!) */}
      {!confirmLeave ? (
        <button
          type="button"
          onClick={() => setConfirmLeave(true)}
          className="w-full py-3 rounded-2xl bg-[#FCECEC] hover:bg-[#F7DCDC] text-[#D96B6B] text-xs font-extrabold flex items-center justify-center gap-2"
        >
          <LogOut className="w-4 h-4" />
          Masadan Ayrıl
        </button>
      ) : (
        <div className="p-3 rounded-2xl bg-[#FCECEC] border border-[#F2CACA] space-y-2">
          <p className="text-xs font-bold text-[#8E3232] text-center">
            Aktif oyundan çıkmak istediğine emin misin?
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setConfirmLeave(false)}
              className="py-2 rounded-xl bg-white text-[#2C3531] text-xs font-bold"
            >
              Vazgeç
            </button>
            <button
              type="button"
              onClick={onLeaveRoom}
              className="py-2 rounded-xl bg-[#D96B6B] text-white text-xs font-extrabold"
            >
              Evet, Ayrıl
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
