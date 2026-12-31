import React from 'react';
import {
  X,
  ShieldAlert,
  Sparkles,
  Coins,
  AlertTriangle,
  Percent,
  Landmark,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { BankerSecretState, PlayerState, SecretPact } from '@shared/types';

interface BankerDrawerProps {
  open: boolean;
  secret: BankerSecretState;
  turnNumber: number;
  vaultDeficit: number;
  currentSalary: number;
  myCash: number;
  players: PlayerState[];
  activeTruces: SecretPact[];
  onClose: () => void;
  onEmbezzle: (mode: 'small' | 'large' | 'skim') => void;
  onLaunderStash: (amount: number) => void;
  onCookBooks: () => void;
  onRefundVault: () => void;
}

export const BankerDrawer: React.FC<BankerDrawerProps> = ({
  open,
  secret,
  turnNumber,
  vaultDeficit,
  currentSalary,
  myCash,
  players,
  activeTruces,
  onClose,
  onEmbezzle,
  onLaunderStash,
  onCookBooks,
  onRefundVault,
}) => {
  if (!open) return null;

  const hasRecentTrace = secret.recentLogs.length > 0;
  const recentTotal = secret.recentLogs.reduce((a, b) => a + b.amount, 0);
  const activeOtherCount = players.filter((p) => !p.bankrupt).length - 1;
  const skimTotal = Math.max(0, activeOtherCount * 30);
  const totalPower = myCash + secret.stash;

  const kindLabels = {
    small: 'Küçük Sızdırma',
    large: 'Büyük Vurgun',
    skim: 'Komisyon Tırtığı',
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#2C3531]/50 backdrop-blur-xs flex items-end justify-center p-3">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border-2 border-[#D4A359] overflow-hidden max-h-[86vh] flex flex-col">
        {/* Header */}
        <div className="bg-[#2C3531] text-white px-4 py-3 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-xl">🏦</span>
            <div>
              <h3 className="text-sm font-extrabold tracking-tight">
                Gizli Bankacı Konsolu
              </h3>
              <p className="text-[10px] text-[#C8D0CC]">
                Sadece sana özel • Tur başına 1 gizli operasyon + 1 makyaj
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-white/10 hover:bg-white/20"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
          {/* Secret Offshore Stash Card — prevents public cash-jump giveaway! */}
          <div className="p-3 rounded-xl bg-[#2C3531] text-white space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#C8D0CC]">
                  🔒 Gizli Kasa (Diğerleri Göremez!)
                </div>
                <div className="text-xl font-extrabold text-[#D4A359]">
                  +{secret.stash}M
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-[#C8D0CC]">Toplam Harcama Gücün</div>
                <div className="text-sm font-extrabold text-white">
                  {totalPower}M <span className="text-[10px] font-normal opacity-80">({myCash}M açık)</span>
                </div>
              </div>
            </div>
            <p className="text-[10.5px] text-[#D7DFDB] leading-snug">
              Arakladığın para açık bakiyende zıplamaz, buraya gizlenir! Arsa/ev alırken buradan otomatik kullanılır. Maaş düşüşü ise anında değil, <strong>tur sonunda</strong> raporlanır.
            </p>
            {secret.stash > 0 && (
              <button
                type="button"
                onClick={() => onLaunderStash(100)}
                className="w-full py-1.5 rounded-lg bg-[#D4A359] hover:bg-[#B8873D] text-[#2C3531] text-[11px] font-extrabold"
              >
                💧 Açık Hesaba Aktar (+{Math.min(100, secret.stash)}M Akla)
              </button>
            )}
          </div>

          {/* Suspicion & Vault Status */}
          <div className="p-3 rounded-xl bg-[#FAF7F2] border border-[#E8E1D5] space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-[#2C3531] flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5 text-[#D96B6B]" />
                Masa Şüphe Düzeyi
              </span>
              <span
                className={
                  secret.suspicion >= 50 ? 'text-[#D96B6B]' : 'text-[#5F8575]'
                }
              >
                %{secret.suspicion}
              </span>
            </div>
            <div className="w-full h-2.5 bg-[#E6DFD3] rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${secret.suspicion}%`,
                  backgroundColor:
                    secret.suspicion >= 60
                      ? '#D96B6B'
                      : secret.suspicion >= 30
                      ? '#D4A359'
                      : '#5F8575',
                }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-[#5E6A64] font-semibold">
              <span>Kasa Açığı: {vaultDeficit}M</span>
              <span>Başlangıç Maaşı: {currentSalary}M</span>
            </div>
          </div>

          {/* 3-Turn Active Trace Timeline */}
          <div
            className={`p-3 rounded-xl border text-xs space-y-2 ${
              hasRecentTrace
                ? 'bg-[#FCECEC] border-[#F2CACA] text-[#8E3232]'
                : 'bg-[#EBF2EE] border-[#CFE0D7] text-[#3F5F52]'
            }`}
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                {hasRecentTrace ? (
                  <>
                    <strong>AKTİF İZ VAR!</strong> Şimdi baskın yersen{' '}
                    <strong>{recentTotal}M</strong> tespit edilir →{' '}
                    <strong>{secret.currentPenaltyPreview}M ceza</strong> + Bankacılık gider.
                  </>
                ) : (
                  <>
                    <strong>Kayıtların tamamen temiz!</strong> Son 3 turda iz yok —
                    şimdi biri denetlerse 300M iftira tazminatı kazanırsın!
                  </>
                )}
              </div>
            </div>

            {hasRecentTrace && (
              <div className="space-y-1 pt-1 border-t border-[#F2CACA]">
                {secret.recentLogs.map((log) => {
                  const turnsLeft = Math.max(0, 4 - (turnNumber - log.turn));
                  return (
                    <div
                      key={log.id}
                      className="flex items-center justify-between text-[11px] bg-white/70 px-2 py-1 rounded-lg"
                    >
                      <span className="font-bold">
                        {kindLabels[log.kind] || 'Sızdırma'} (+{log.amount}M)
                      </span>
                      <span className="flex items-center gap-1 font-extrabold text-[#B54848]">
                        <Clock className="w-3 h-3" /> {turnsLeft} tur izli
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Active Sus Payı Truces */}
          {activeTruces.length > 0 && (
            <div className="p-2.5 rounded-xl bg-[#FBF3E4] border border-[#EEDAB8] space-y-1">
              <div className="text-[11px] font-extrabold text-[#8A6120] flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Aktif Sus Payı Ateşkeslerin
              </div>
              {activeTruces.map((t) => {
                const p = players.find((pl) => pl.id === t.toPlayerId);
                return (
                  <div
                    key={t.id}
                    className="text-[11px] text-[#6E5120] flex justify-between"
                  >
                    <span>
                      {p?.avatar} {p?.name} seni denetleyemez
                    </span>
                    <span className="font-bold">Tur {t.expiresTurn}'e kadar</span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Heist Operations */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#6B7671]">
              Gizli Operasyonlar (Turda 1 Kez)
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={secret.embezzledThisTurn}
                onClick={() => onEmbezzle('small')}
                className="p-2.5 rounded-xl bg-[#FBF3E4] hover:bg-[#F5E6C8] disabled:opacity-45 border border-[#EEDAB8] text-left transition-colors"
              >
                <div className="text-xs font-extrabold text-[#9E722C] flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5" /> +80M Sızdır
                </div>
                <div className="text-[10px] text-[#7D663E] mt-0.5">
                  Düşük risk • Şüphe +%10
                </div>
              </button>

              <button
                type="button"
                disabled={secret.embezzledThisTurn}
                onClick={() => onEmbezzle('large')}
                className="p-2.5 rounded-xl bg-[#FCECEC] hover:bg-[#F8DADA] disabled:opacity-45 border border-[#F2CACA] text-left transition-colors"
              >
                <div className="text-xs font-extrabold text-[#BD4F4F] flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5" /> +200M Vurgun
                </div>
                <div className="text-[10px] text-[#8E4B4B] mt-0.5">
                  Yüksek risk • Şüphe +%28
                </div>
              </button>
            </div>

            <button
              type="button"
              disabled={secret.embezzledThisTurn || activeOtherCount <= 0}
              onClick={() => onEmbezzle('skim')}
              className="w-full p-2.5 rounded-xl bg-[#FAF7F2] hover:bg-[#EFE9DF] disabled:opacity-45 border border-[#E3DACB] text-left flex items-center justify-between transition-colors"
            >
              <div>
                <div className="text-xs font-extrabold text-[#2C3531] flex items-center gap-1">
                  <Percent className="w-3.5 h-3.5 text-[#D4A359]" />
                  Gizli Komisyon Tırtıkla (+{skimTotal}M)
                </div>
                <div className="text-[10px] text-[#6B7671]">
                  Diğer her oyuncudan 30M keser • Kasa açığı sadece +40M
                </div>
              </div>
              <span className="text-[10px] font-bold text-[#D96B6B] shrink-0">
                Şüphe +%18
              </span>
            </button>
          </div>

          {/* Cover-Up & Vault Management */}
          <div className="space-y-1.5 pt-1 border-t border-[#F0EAE0]">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#6B7671]">
              İz Örtme & Kasa Yönetimi
            </div>

            <button
              type="button"
              disabled={totalPower < 60 || secret.cookedThisTurn}
              onClick={onCookBooks}
              className="w-full py-2.5 px-3 rounded-xl bg-[#5F8575] hover:bg-[#4B6B5E] disabled:opacity-45 text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" />
              Kayıtları Makyajla (-60M • Şüphe -%20 & İz -1 Tur)
            </button>

            <button
              type="button"
              disabled={totalPower < 100 || vaultDeficit <= 0}
              onClick={onRefundVault}
              className="w-full py-2.5 px-3 rounded-xl bg-[#2C3531] hover:bg-[#1E2522] disabled:opacity-45 text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
            >
              <Landmark className="w-4 h-4 text-[#D4A359]" />
              Kasaya İade Et (-100M • Kasa Açığını & Maaşı Düzelt)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
