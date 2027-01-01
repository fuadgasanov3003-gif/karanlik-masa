import React, { useState } from 'react';
import {
  Bot,
  Copy,
  Check,
  MapPin,
  Play,
  Plus,
  Trash2,
  Users,
  Wifi,
  Globe,
  Share2,
  Sparkles,
  LogOut,
} from 'lucide-react';
import { AVATARS, RoomPublicState } from '@shared/types';

interface LobbyProps {
  room: RoomPublicState | null;
  connected: boolean;
  defaultName: string;
  defaultAvatar: string;
  initialJoinCode?: string;
  lanIps: string[];
  publicUrl: string | null;
  onCreateRoom: (name: string, avatar: string, customCode: string) => void;
  onJoinRoom: (roomCode: string, name: string, avatar: string) => void;
  onAddBot: () => void;
  onRemoveBot: (botId: string) => void;
  onChangeAvatar: (avatar: string) => void;
  onUpdateDistricts: (names: Record<number, string>) => void;
  onUpdateSettings: (maxTurns: number) => void;
  onStartGame: () => void;
  onLeaveRoom: () => void;
}

export const Lobby: React.FC<LobbyProps> = ({
  room,
  connected,
  defaultName,
  defaultAvatar,
  initialJoinCode = '',
  lanIps,
  publicUrl,
  onCreateRoom,
  onJoinRoom,
  onAddBot,
  onRemoveBot,
  onChangeAvatar,
  onUpdateDistricts,
  onUpdateSettings,
  onStartGame,
  onLeaveRoom,
}) => {
  const [name, setName] = useState(defaultName || '');
  const [avatar, setAvatar] = useState(defaultAvatar || AVATARS[0]);
  const [mode, setMode] = useState<'create' | 'join'>(initialJoinCode ? 'join' : 'create');
  const [roomInput, setRoomInput] = useState(initialJoinCode || '');
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [editingDistricts, setEditingDistricts] = useState(false);
  const [draftNames, setDraftNames] = useState<Record<number, string>>({});

  const me = room?.players.find((p) => p.id === room.myPlayerId);
  const isHost = Boolean(me?.isHost);

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const isAlreadyPublic = currentOrigin.startsWith('https://');
  const shareBaseUrl = publicUrl || (isAlreadyPublic ? currentOrigin : null);
  const activePort = typeof window !== 'undefined' && window.location.port ? window.location.port : '3001';
  const wifiUrl = lanIps.length > 0 ? `http://${lanIps[0]}:${activePort}` : null;

  const handleCopyCode = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.roomCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleCopyInviteLink = () => {
    if (!room) return;
    const base = shareBaseUrl || wifiUrl || currentOrigin;
    const inviteLink = `${base}/?room=${room.roomCode}`;
    navigator.clipboard?.writeText(inviteLink).catch(() => {});
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2000);
  };

  const openDistrictEditor = () => {
    if (!room) return;
    const init: Record<number, string> = {};
    room.tiles
      .filter((t) => t.type === 'district')
      .forEach((t) => {
        init[t.id] = t.name;
      });
    setDraftNames(init);
    setEditingDistricts(true);
  };

  const saveDistricts = () => {
    onUpdateDistricts(draftNames);
    setEditingDistricts(false);
  };

  // Pre-room landing view
  if (!room) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex flex-col justify-between p-5 max-w-md lg:max-w-3xl mx-auto">
        <div className="space-y-5">
          {/* Header */}
          <div className="text-center pt-4 space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EBF2EE] text-[#5F8575] text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              Sosyal Çıkarımlı & Ortaklıklı Kutu Oyunu
            </div>
            <h1 className="text-3xl lg:text-4xl font-extrabold tracking-tight text-[#2C3531]">
              Karanlık Masa
            </h1>
            <p className="text-xs lg:text-sm text-[#6B7671] max-w-xs lg:max-w-md mx-auto leading-relaxed">
              İstanbul semtlerini ortaklaşa satın al, gizlice fısıldaş, hileli Bankacıyı suçüstü yakala!
            </p>
          </div>

          {/* Connection status */}
          <div className="flex items-center justify-center gap-2 text-xs">
            <span
              className={`w-2 h-2 rounded-full ${
                connected ? 'bg-[#5F8575]' : 'bg-[#D96B6B] animate-pulse'
              }`}
            />
            <span className="text-[#6B7671]">
              {connected ? 'Sunucu bağlantısı aktif' : 'Sunucuya bağlanılıyor...'}
            </span>
          </div>

          <div className="space-y-5 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-5 lg:items-start">
          {/* Profile Card */}
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-[#E8E1D5] space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#5E6A64] mb-1.5">
                Takma Adın
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={18}
                placeholder="Örn: Mert, Selin..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#E3DACB] text-sm font-medium text-[#2C3531] focus:outline-none focus:ring-2 focus:ring-[#5F8575]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5E6A64] mb-1.5">
                Avatarını Seç
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {AVATARS.map((av) => (
                  <button
                    key={av}
                    type="button"
                    onClick={() => setAvatar(av)}
                    className={`h-10 rounded-xl flex items-center justify-center text-lg transition-all ${
                      avatar === av
                        ? 'bg-[#5F8575] scale-105 shadow-sm ring-2 ring-[#5F8575]/30'
                        : 'bg-[#FAF7F2] hover:bg-[#EFE9DF]'
                    }`}
                  >
                    {av}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Mode Toggle & Action */}
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-[#E8E1D5] space-y-3.5">
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#FAF7F2]">
              <button
                type="button"
                onClick={() => setMode('create')}
                className={`py-2 rounded-lg text-xs font-bold transition-all ${
                  mode === 'create'
                    ? 'bg-white text-[#2C3531] shadow-sm'
                    : 'text-[#6B7671]'
                }`}
              >
                Yeni Masa Kur
              </button>
              <button
                type="button"
                onClick={() => setMode('join')}
                className={`py-2 rounded-lg text-xs font-bold transition-all ${
                  mode === 'join'
                    ? 'bg-white text-[#2C3531] shadow-sm'
                    : 'text-[#6B7671]'
                }`}
              >
                Kodla Katıl
              </button>
            </div>

            {mode === 'create' ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5E6A64] mb-1">
                    Oda Kodu (İsteğe Bağlı)
                  </label>
                  <input
                    type="text"
                    value={roomInput}
                    onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                    maxLength={12}
                    placeholder="Boş bırakırsan otomatik (#KAVACIK)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#E3DACB] text-sm font-semibold uppercase tracking-wide text-[#2C3531] focus:outline-none focus:ring-2 focus:ring-[#5F8575]"
                  />
                </div>
                <button
                  type="button"
                  disabled={!connected || !name.trim()}
                  onClick={() => onCreateRoom(name.trim(), avatar, roomInput.trim())}
                  className="w-full py-3 rounded-xl bg-[#5F8575] hover:bg-[#4B6B5E] disabled:opacity-45 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Masa Kur
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5E6A64] mb-1">
                    Masa Kodu
                  </label>
                  <input
                    type="text"
                    value={roomInput}
                    onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                    maxLength={12}
                    placeholder="Örn: KAVACIK"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#E3DACB] text-sm font-semibold uppercase tracking-wide text-[#2C3531] focus:outline-none focus:ring-2 focus:ring-[#D4A359]"
                  />
                </div>
                <button
                  type="button"
                  disabled={!connected || !name.trim() || !roomInput.trim()}
                  onClick={() => onJoinRoom(roomInput.trim(), name.trim(), avatar)}
                  className="w-full py-3 rounded-xl bg-[#D4A359] hover:bg-[#B8873D] disabled:opacity-45 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <Users className="w-4 h-4" />
                  Masaya Katıl
                </button>
              </div>
            )}
          </div>
          </div>
        </div>

        {/* Shareable Online / LAN footer */}
        {(shareBaseUrl || wifiUrl) && (
          <div className="mt-5 p-3 rounded-xl bg-[#EBF2EE]/80 border border-[#5F8575]/20 space-y-1 text-xs text-[#4B6B5E]">
            {shareBaseUrl && (
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 shrink-0" />
                <div className="truncate">
                  <span className="font-bold">İnternet Linki:</span>{' '}
                  <span className="font-mono text-[11px]">{shareBaseUrl}</span>
                </div>
              </div>
            )}
            {wifiUrl && (
              <div className="flex items-center gap-2">
                <Wifi className="w-4 h-4 shrink-0" />
                <div>
                  <span className="font-bold">Aynı Wi-Fi:</span>{' '}
                  <span className="font-mono text-[11px]">{wifiUrl}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // Inside Room Lobby
  return (
    <div className="min-h-screen bg-[#FAF7F2] flex flex-col p-4 lg:p-6 max-w-md lg:max-w-4xl mx-auto space-y-4">
      {/* Room Code Banner */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-[#E8E1D5] flex items-center justify-between">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7671]">
            Masa Kodu
          </span>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="text-2xl font-extrabold text-[#2C3531] tracking-tight">
              #{room.roomCode}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              className="p-1.5 rounded-lg bg-[#FAF7F2] hover:bg-[#EFE9DF] text-[#5F8575]"
              title="Kodu Kopyala"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={onLeaveRoom}
          className="px-3 py-1.5 rounded-xl bg-[#FCECEC] text-[#D96B6B] text-xs font-bold flex items-center gap-1"
        >
          <LogOut className="w-3.5 h-3.5" />
          Çık
        </button>
      </div>

      {/* Responsive 2-column Lobby Body on Desktop */}
      <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-5 lg:items-start">
      <div className="space-y-4">
      {/* Players List */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-[#E8E1D5] space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#2C3531] flex items-center gap-1.5">
            <Users className="w-4 h-4 text-[#5F8575]" />
            Masadaki Oyuncular ({room.players.length}/6)
          </h2>
          {isHost && room.players.length < 6 && (
            <button
              type="button"
              onClick={onAddBot}
              className="px-3 py-1.5 rounded-xl bg-[#FBF3E4] hover:bg-[#F5E6C8] text-[#9E722C] text-xs font-bold flex items-center gap-1 transition-colors"
            >
              <Bot className="w-3.5 h-3.5" />
              Bot Ekle
            </button>
          )}
        </div>

        <div className="space-y-2">
          {room.news[0] && (
            <div className="px-2.5 py-1.5 rounded-xl bg-[#FBF3E4]/80 border border-[#EEDAB8] text-[11px] font-semibold text-[#7A5922]">
              {room.news[0].text}
            </div>
          )}
          {room.players.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between p-2.5 rounded-xl bg-[#FAF7F2] border border-[#EDE6DA]"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className="w-9 h-9 rounded-full flex items-center justify-center text-lg bg-white shadow-sm border-2"
                  style={{ borderColor: p.color }}
                >
                  {p.avatar}
                </span>
                <div>
                  <div className="text-sm font-bold text-[#2C3531] flex items-center gap-1.5">
                    {p.name}
                    {p.isHost && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#EBF2EE] text-[#5F8575] font-bold">
                        Kurucu
                      </span>
                    )}
                    {p.id === room.myPlayerId && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#FBF3E4] text-[#B8873D] font-bold">
                        Sen
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#6B7671]">
                    {p.isBot ? 'Otomatik Yapay Zeka' : p.connected ? 'Hazır' : 'Bağlantı koptu'}
                  </div>
                </div>
              </div>
              {isHost && p.isBot && (
                <button
                  type="button"
                  onClick={() => onRemoveBot(p.id)}
                  className="p-1.5 rounded-lg text-[#D96B6B] hover:bg-[#FCECEC]"
                  title="Botu Kaldır"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* My Unique Avatar Picker inside Lobby (prevents duplicate faces!) */}
      <div className="bg-white rounded-2xl p-3.5 shadow-sm border border-[#E8E1D5] space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#2C3531]">
            Avatarın (Her Oyuncu Farklı Yüz Alır)
          </span>
          <span className="text-[10px] font-semibold text-[#6B7671]">
            Dolu olanlar kilitli
          </span>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {AVATARS.map((av) => {
            const owner = room.players.find((p) => p.avatar === av);
            const isMine = owner?.id === room.myPlayerId;
            const takenByOther = Boolean(owner && !isMine);
            return (
              <button
                key={av}
                type="button"
                disabled={takenByOther}
                onClick={() => onChangeAvatar(av)}
                title={
                  takenByOther
                    ? `${owner?.name} seçti`
                    : isMine
                    ? 'Senin avatarın'
                    : 'Bu avatarı seç'
                }
                className={`h-9 rounded-xl flex items-center justify-center text-lg relative transition-all ${
                  isMine
                    ? 'bg-[#5F8575] ring-2 ring-[#5F8575]/40 scale-105'
                    : takenByOther
                    ? 'bg-[#F2EDE4] opacity-40 cursor-not-allowed grayscale'
                    : 'bg-[#FAF7F2] hover:bg-[#EFE9DF]'
                }`}
              >
                {av}
                {takenByOther && (
                  <span className="absolute -bottom-0.5 right-0.5 text-[7px] font-extrabold bg-[#2C3531] text-white px-1 rounded">
                    Dolu
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      </div>

      <div className="space-y-4">
      {/* Host Settings: Turn Length & District Customization */}
      {isHost && (
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-[#E8E1D5] space-y-3.5">
          <div>
            <div className="text-xs font-bold text-[#2C3531] mb-1.5">
              Oyun Uzunluğu (11×11 • 40 Karelik Geniş Harita)
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { turns: 30, label: '30 Tur (Hızlı)' },
                { turns: 50, label: '50 Tur (İdeal)' },
                { turns: 70, label: '70 Tur (Uzun)' },
                { turns: 0, label: '∞ Sınırsız (Son Kişi)' },
              ].map((opt) => (
                <button
                  key={opt.turns}
                  type="button"
                  onClick={() => onUpdateSettings(opt.turns)}
                  className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-colors ${
                    room.maxTurns === opt.turns
                      ? 'bg-[#5F8575] text-white border-[#5F8575]'
                      : 'bg-[#FAF7F2] text-[#5E6A64] border-[#E3DACB]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[#F2ECE2]">
            <div>
              <h3 className="text-sm font-bold text-[#2C3531] flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#D4A359]" />
                Semt İsimlerini Özelleştir
              </h3>
              <p className="text-[11px] text-[#6B7671]">
                24 İstanbul semtini arkadaş grubunuza göre adlandırabilirsin.
              </p>
            </div>
            <button
              type="button"
              onClick={openDistrictEditor}
              className="px-3 py-1.5 rounded-xl bg-[#FAF7F2] hover:bg-[#EFE9DF] border border-[#E3DACB] text-xs font-bold text-[#2C3531]"
            >
              Düzenle
            </button>
          </div>
        </div>
      )}

      {/* Start Button */}
      <div className="pt-1">
        {isHost ? (
          <button
            type="button"
            disabled={room.players.length < 2}
            onClick={onStartGame}
            className="w-full py-3.5 rounded-2xl bg-[#5F8575] hover:bg-[#4B6B5E] disabled:opacity-45 text-white font-extrabold text-sm shadow-md flex items-center justify-center gap-2 transition-colors"
          >
            <Play className="w-4 h-4 fill-current" />
            {room.players.length < 2
              ? 'En az 2 oyuncu veya 1 bot ekle'
              : room.maxTurns === 0
              ? 'Oyunu Başlat (∞ Sınırsız)'
              : `Oyunu Başlat (${room.maxTurns} Tur)`}
          </button>
        ) : (
          <div className="p-3.5 rounded-2xl bg-white border border-[#E8E1D5] text-center text-xs font-semibold text-[#6B7671]">
            Oda kurucusunun oyunu başlatması bekleniyor...
          </div>
        )}
      </div>

      {/* Invite Friends Card (Works across cities via HTTPS tunnel AND on same Wi-Fi!) */}
      <div className="p-3.5 rounded-2xl bg-[#EBF2EE] border border-[#5F8575]/25 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-extrabold text-[#3B5B4E] flex items-center gap-1.5">
            {shareBaseUrl ? <Globe className="w-4 h-4" /> : <Wifi className="w-4 h-4" />}
            {shareBaseUrl ? 'Arkadaşlarını Davet Et (Her Şehirden!)' : 'Aynı Wi-Fi Bağlantısı'}
          </div>
          <button
            type="button"
            onClick={handleCopyInviteLink}
            className="px-2.5 py-1.5 rounded-xl bg-[#5F8575] hover:bg-[#4B6B5E] text-white text-[11px] font-bold flex items-center gap-1 shrink-0"
          >
            {linkCopied ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
            {linkCopied ? 'Kopyalandı!' : 'Linki Kopyala'}
          </button>
        </div>

        {shareBaseUrl && (
          <div className="text-[11px] font-mono bg-white/80 px-2.5 py-1.5 rounded-lg text-[#2C3531] break-all border border-[#CFE0D7]">
            {shareBaseUrl}/?room={room.roomCode}
          </div>
        )}
        {wifiUrl && (
          <div className="text-[11px] text-[#4B6B5E]">
            Aynı Wi-Fi: <strong className="font-mono">{wifiUrl}/?room={room.roomCode}</strong>
          </div>
        )}
      </div>
      </div>
      </div>

      {/* District Name Editor Modal */}
      {editingDistricts && (
        <div className="fixed inset-0 z-50 bg-[#2C3531]/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl p-4 shadow-xl border border-[#E8E1D5] max-h-[82vh] flex flex-col">
            <h3 className="text-base font-extrabold text-[#2C3531] mb-1">
              Harita Semt İsimleri
            </h3>
            <p className="text-xs text-[#6B7671] mb-3">
              İstediğin semti değiştirip kaydedebilirsin.
            </p>
            <div className="overflow-y-auto space-y-2 pr-1 flex-1">
              {room.tiles
                .filter((t) => t.type === 'district')
                .map((t) => (
                  <div key={t.id} className="flex items-center gap-2">
                    <span
                      className="w-3 h-7 rounded-full shrink-0"
                      style={{ backgroundColor: t.colorHex || '#5F8575' }}
                    />
                    <input
                      type="text"
                      maxLength={18}
                      value={draftNames[t.id] ?? t.name}
                      onChange={(e) =>
                        setDraftNames((prev) => ({
                          ...prev,
                          [t.id]: e.target.value,
                        }))
                      }
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#FAF7F2] border border-[#E3DACB] text-xs font-semibold text-[#2C3531]"
                    />
                    <span className="text-[11px] font-bold text-[#6B7671] w-11 text-right">
                      {t.price}M
                    </span>
                  </div>
                ))}
            </div>
            <div className="grid grid-cols-2 gap-2 mt-4">
              <button
                type="button"
                onClick={() => setEditingDistricts(false)}
                className="py-2.5 rounded-xl bg-[#FAF7F2] text-[#6B7671] text-xs font-bold"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={saveDistricts}
                className="py-2.5 rounded-xl bg-[#5F8575] text-white text-xs font-bold"
              >
                Kaydet
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
