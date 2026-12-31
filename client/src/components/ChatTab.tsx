import React, { useEffect, useState } from 'react';
import {
  Send,
  MessageCircle,
  Lock,
  Coins,
  Shield,
  Home,
  Check,
  X,
  Sparkles,
} from 'lucide-react';
import { PactType, ReactionType, RoomPublicState } from '@shared/types';

interface ChatTabProps {
  room: RoomPublicState;
  initialMode?: 'public' | 'whisper';
  onSendChat: (text: string) => void;
  onSendWhisper: (
    toPlayerId: string,
    text: string,
    bribeAmount: number,
    pactType?: PactType
  ) => void;
  onRespondPact: (pactId: string, accept: boolean) => void;
  onSendReaction: (reaction: ReactionType) => void;
}

interface WhisperPreset {
  id: string;
  chip: string;
  text: string;
  pactType?: PactType;
  suggestedBribe?: number;
}

const WHISPER_PRESETS: WhisperPreset[] = [
  {
    id: 'truce',
    chip: '🛡️ Sus Payı (3 Tur Ateşkes)',
    text: 'Beni 3 tur boyunca denetleme, sus payı olarak 40M gönderiyorum!',
    pactType: 'audit_truce',
    suggestedBribe: 40,
  },
  {
    id: 'rent',
    chip: '🏠 1 Kez Kira Muafiyeti',
    text: 'Arsalarına düşersem 1 kez kira alma, 30M anlaşalım!',
    pactType: 'rent_waiver',
    suggestedBribe: 30,
  },
  {
    id: 'suspect',
    chip: '🕵️ Bankacıdan Şüpheleniyorum',
    text: 'Bankacıdan ciddi şüpheleniyorum, kasa maaşına dikkat ettin mi?',
  },
  {
    id: 'partner',
    chip: '🤝 Ortak Olalım',
    text: 'Gelin birlikte güçlü bir semte ortak olalım, kârı paylaşalım!',
  },
  {
    id: 'secret_buy',
    chip: '🗡️ Gizli Hisse Yokla',
    text: 'Ortaklı tapundaki hisseni bana gizlice satmayı düşünür müsün?',
  },
  {
    id: 'help',
    chip: '💰 Nakit Desteği İste',
    text: 'Nakit biraz sıkıştı, uygun faizle senet/destek çıkabilir misin?',
  },
];

export const ChatTab: React.FC<ChatTabProps> = ({
  room,
  initialMode = 'public',
  onSendChat,
  onSendWhisper,
  onRespondPact,
  onSendReaction,
}) => {
  const [mode, setMode] = useState<'public' | 'whisper'>(initialMode);
  const [text, setText] = useState('');
  const others = room.players.filter((p) => !p.bankrupt && p.id !== room.myPlayerId);
  const [whisperTarget, setWhisperTarget] = useState(others[0]?.id || '');
  const [bribeAmount, setBribeAmount] = useState(0);
  const [pactType, setPactType] = useState<PactType | ''>('');

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (others.length > 0 && !others.some((o) => o.id === whisperTarget)) {
      setWhisperTarget(others[0].id);
    }
  }, [others, whisperTarget]);

  const incomingPacts = room.secretPacts.filter(
    (p) => p.status === 'pending' && p.toPlayerId === room.myPlayerId
  );
  const activePacts = room.secretPacts.filter((p) => p.status === 'active');

  const getPlayerLabel = (id: string) => {
    const p = room.players.find((pl) => pl.id === id);
    return p ? `${p.avatar} ${p.name}` : 'Oyuncu';
  };

  const applyPreset = (preset: WhisperPreset) => {
    setText(preset.text);
    if (preset.pactType) {
      setPactType(preset.pactType);
      setBribeAmount(preset.suggestedBribe || 30);
    } else {
      setPactType('');
      setBribeAmount(0);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'public') {
      if (!text.trim()) return;
      onSendChat(text.trim());
      setText('');
    } else {
      const target = others.some((p) => p.id === whisperTarget)
        ? whisperTarget
        : others[0]?.id;
      if (!target || (!text.trim() && bribeAmount <= 0 && !pactType)) return;
      onSendWhisper(
        target,
        text.trim(),
        bribeAmount,
        pactType ? (pactType as PactType) : undefined
      );
      setText('');
      setBribeAmount(0);
      setPactType('');
    }
  };

  return (
    <div className="space-y-3 pb-4">
      {/* Quick Floating Reactions */}
      <div className="bg-white rounded-2xl p-2.5 border border-[#E8E1D5] flex items-center justify-between gap-1.5">
        <span className="text-[10px] font-extrabold text-[#6B7671] pl-1">
          Canlı Tepki:
        </span>
        <div className="flex items-center gap-1.5">
          {[
            { id: 'clap' as ReactionType, label: '👏 Alkış' },
            { id: 'tomato' as ReactionType, label: '🍅 Domates' },
            { id: 'money' as ReactionType, label: '💸 Para' },
            { id: 'spy' as ReactionType, label: '🕵️ Şüphe' },
          ].map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onSendReaction(r.id)}
              className="px-2 py-1 rounded-lg bg-[#FAF7F2] hover:bg-[#EFE9DF] border border-[#E3DACB] text-[11px] font-bold active:scale-95 transition-transform"
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Mode Switch */}
      <div className="grid grid-cols-2 gap-1 bg-white p-1 rounded-xl border border-[#E8E1D5]">
        <button
          type="button"
          onClick={() => setMode('public')}
          className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${
            mode === 'public' ? 'bg-[#5F8575] text-white' : 'text-[#6B7671]'
          }`}
        >
          <MessageCircle className="w-3.5 h-3.5" />
          Masa Sohbeti
        </button>
        <button
          type="button"
          onClick={() => setMode('whisper')}
          className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 relative ${
            mode === 'whisper' ? 'bg-[#D4A359] text-white' : 'text-[#6B7671]'
          }`}
        >
          <Lock className="w-3.5 h-3.5" />
          Fısılda & Gizli Pakt
          {incomingPacts.length > 0 && (
            <span className="px-1.5 rounded-full bg-[#D96B6B] text-white text-[9px]">
              {incomingPacts.length}
            </span>
          )}
        </button>
      </div>

      {/* Whisper Strategy Guide + Pending & Active Secret Pacts */}
      {mode === 'whisper' && (
        <div className="space-y-2">
          <div className="p-2.5 rounded-xl bg-[#FBF3E4]/80 border border-[#EEDAB8] text-[11px] text-[#7A5922] leading-relaxed">
            <strong>Kulis Masası Nasıl Çalışır?</strong> Masadakiler sadece fısıldaştığınızı görür. Karşı tarafa <strong>3 Tur Denetim Ateşkesi (Sus Payı)</strong> veya <strong>1 Kez Kira Muafiyeti</strong> teklif edebilirsin — botlar bile gerçek tepki verip anlaşma yapar!
          </div>

          {incomingPacts.map((pact) => (
            <div
              key={pact.id}
              className="p-3 rounded-xl bg-white border-2 border-[#D4A359] shadow-xs space-y-2"
            >
              <div className="flex items-center justify-between text-xs font-extrabold text-[#2C3531]">
                <span>
                  {pact.type === 'audit_truce'
                    ? '🛡️ Sus Payı Ateşkes Teklifi'
                    : '🏠 Kira Muafiyeti Teklifi'}
                </span>
                <span className="text-[#5F8575]">+{pact.bribeAmount}M</span>
              </div>
              <p className="text-[11px] text-[#5E6A64]">
                <strong>{getPlayerLabel(pact.fromPlayerId)}</strong> sana{' '}
                <strong>{pact.bribeAmount}M</strong> teklif ediyor:{' '}
                {pact.type === 'audit_truce'
                  ? '3 tur boyunca onu denetlemeyeceğine söz ver.'
                  : 'Arsalarından birine düştüğünde 1 kez kira alma.'}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onRespondPact(pact.id, false)}
                  className="py-1.5 rounded-lg bg-[#FAF7F2] text-[#D96B6B] text-xs font-bold flex items-center justify-center gap-1"
                >
                  <X className="w-3.5 h-3.5" /> Reddet
                </button>
                <button
                  type="button"
                  onClick={() => onRespondPact(pact.id, true)}
                  className="py-1.5 rounded-lg bg-[#5F8575] text-white text-xs font-bold flex items-center justify-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" /> Kabul Et
                </button>
              </div>
            </div>
          ))}

          {activePacts.length > 0 && (
            <div className="p-2.5 rounded-xl bg-[#EBF2EE] border border-[#CFE0D7] space-y-1">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#426255]">
                Aktif Gizli Anlaşmaların ({activePacts.length})
              </div>
              {activePacts.map((p) => (
                <div
                  key={p.id}
                  className="text-[11px] font-semibold text-[#2C3531] flex items-center justify-between"
                >
                  <span>
                    {p.type === 'audit_truce' ? '🛡️ Ateşkes:' : '🏠 Kira Muafiyeti:'}{' '}
                    {getPlayerLabel(
                      p.fromPlayerId === room.myPlayerId ? p.toPlayerId : p.fromPlayerId
                    )}
                  </span>
                  <span className="text-[10px] font-bold text-[#5F8575]">
                    {p.type === 'audit_truce'
                      ? `Tur ${p.expiresTurn}'e kadar`
                      : `${p.remainingUses} hak`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Messages List */}
      <div className="bg-white rounded-2xl p-3 border border-[#E8E1D5] h-48 overflow-y-auto space-y-2">
        {mode === 'public' ? (
          room.publicChat.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-[#8C9590]">
              Henüz genel sohbet mesajı yok.
            </div>
          ) : (
            room.publicChat.map((m) => {
              const mine = m.fromPlayerId === room.myPlayerId;
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                >
                  <span className="text-[10px] font-bold text-[#6B7671] px-1">
                    {m.fromName}
                  </span>
                  <div
                    className={`px-3 py-1.5 rounded-2xl text-xs max-w-[82%] ${
                      mine
                        ? 'bg-[#5F8575] text-white rounded-tr-xs'
                        : 'bg-[#FAF7F2] text-[#2C3531] border border-[#E8E1D5] rounded-tl-xs'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              );
            })
          )
        ) : room.privateWhispers.length === 0 ? (
          <div className="h-full flex items-center justify-center text-center text-xs text-[#8C9590] px-4">
            Aşağıdaki hazır kulis mesajlarından birine dokunarak hızlıca gizli anlaşma başlatabilirsin!
          </div>
        ) : (
          room.privateWhispers.map((w) => {
            const mine = w.fromPlayerId === room.myPlayerId;
            return (
              <div
                key={w.id}
                className={`p-2.5 rounded-xl border text-xs ${
                  mine
                    ? 'bg-[#FBF3E4] border-[#EEDAB8] ml-5'
                    : 'bg-[#FAF7F2] border-[#E3DACB] mr-5'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-bold text-[#8A6120] mb-0.5 gap-1">
                  <span className="truncate">
                    🔒 {w.fromName} → {w.toName}
                  </span>
                  {w.bribeAmount && w.bribeAmount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-md bg-[#5F8575] text-white shrink-0">
                      {w.pactType === 'audit_truce'
                        ? `🛡️ ${w.bribeAmount}M`
                        : w.pactType === 'rent_waiver'
                        ? `🏠 ${w.bribeAmount}M`
                        : `+${w.bribeAmount}M`}
                    </span>
                  )}
                </div>
                <p className="text-[#2C3531]">{w.text}</p>
              </div>
            );
          })
        )}
      </div>

      {/* Input Form + Presets */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl p-3 border border-[#E8E1D5] space-y-2.5"
      >
        {mode === 'whisper' && others.length > 0 && (
          <>
            {/* Quick Tactical Presets */}
            <div className="space-y-1">
              <div className="text-[10px] font-extrabold text-[#6B7671] flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#D4A359]" />
                Hazır Kulis Mesajları (Tek Dokunuş):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {WHISPER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="px-2 py-1 rounded-lg bg-[#FAF7F2] hover:bg-[#FBF3E4] border border-[#E3DACB] text-[10.5px] font-bold text-[#2C3531] transition-colors"
                  >
                    {preset.chip}
                  </button>
                ))}
              </div>
            </div>

            {/* Recipient + Bribe */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-bold text-[#6B7671]">Alıcı</label>
                <select
                  value={
                    others.some((p) => p.id === whisperTarget)
                      ? whisperTarget
                      : others[0].id
                  }
                  onChange={(e) => setWhisperTarget(e.target.value)}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg bg-[#FAF7F2] border border-[#E3DACB] text-xs font-bold"
                >
                  {others.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.avatar} {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold text-[#6B7671] flex items-center gap-1">
                  <Coins className="w-3 h-3 text-[#D4A359]" /> Teklif / Rüşvet (M)
                </label>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  step={5}
                  value={bribeAmount}
                  onChange={(e) => setBribeAmount(Math.max(0, Number(e.target.value)))}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg bg-[#FAF7F2] border border-[#E3DACB] text-xs font-bold"
                />
              </div>
            </div>

            {/* Pact Type Selector */}
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => setPactType('')}
                className={`py-1.5 px-1 rounded-lg text-[10px] font-bold border ${
                  pactType === ''
                    ? 'bg-[#2C3531] text-white border-[#2C3531]'
                    : 'bg-[#FAF7F2] text-[#6B7671] border-[#E3DACB]'
                }`}
              >
                Sadece Fısıltı
              </button>
              <button
                type="button"
                onClick={() => {
                  setPactType('audit_truce');
                  if (bribeAmount < 35) setBribeAmount(40);
                }}
                className={`py-1.5 px-1 rounded-lg text-[10px] font-bold border flex items-center justify-center gap-0.5 ${
                  pactType === 'audit_truce'
                    ? 'bg-[#D4A359] text-white border-[#D4A359]'
                    : 'bg-[#FAF7F2] text-[#6B7671] border-[#E3DACB]'
                }`}
              >
                <Shield className="w-3 h-3" /> 3 Tur Ateşkes
              </button>
              <button
                type="button"
                onClick={() => {
                  setPactType('rent_waiver');
                  if (bribeAmount < 25) setBribeAmount(30);
                }}
                className={`py-1.5 px-1 rounded-lg text-[10px] font-bold border flex items-center justify-center gap-0.5 ${
                  pactType === 'rent_waiver'
                    ? 'bg-[#5F8575] text-white border-[#5F8575]'
                    : 'bg-[#FAF7F2] text-[#6B7671] border-[#E3DACB]'
                }`}
              >
                <Home className="w-3 h-3" /> Kira Muafiyeti
              </button>
            </div>
          </>
        )}

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={200}
            placeholder={
              mode === 'public'
                ? 'Masaya mesaj yaz...'
                : 'Gizli fısıltını yaz veya yukarıdan hazır seç...'
            }
            className="flex-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E3DACB] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#5F8575]"
          />
          <button
            type="submit"
            className={`p-2.5 rounded-xl text-white ${
              mode === 'public' ? 'bg-[#5F8575]' : 'bg-[#D4A359]'
            }`}
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
};
