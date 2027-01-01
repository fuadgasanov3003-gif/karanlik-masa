import React, { useState } from 'react';
import { X, ScrollText } from 'lucide-react';
import { NewsItem } from '@shared/types';

interface NewsArchiveModalProps {
  open: boolean;
  news: NewsItem[];
  onClose: () => void;
}

type FilterKind = 'all' | 'trade' | 'cards' | 'secret';

const CATEGORY_BORDER: Record<NewsItem['category'], string> = {
  info: 'border-l-[#5F8575]',
  trade: 'border-l-[#D4A359]',
  card: 'border-l-[#4F8A6E]',
  crisis: 'border-l-[#D96B6B]',
  audit: 'border-l-[#B54848]',
  secret: 'border-l-[#7C5D6F]',
  bankrupt: 'border-l-[#2C3531]',
};

export const NewsArchiveModal: React.FC<NewsArchiveModalProps> = ({
  open,
  news,
  onClose,
}) => {
  const [filter, setFilter] = useState<FilterKind>('all');

  if (!open) return null;

  const filtered = news.filter((item) => {
    if (filter === 'all') return true;
    if (filter === 'trade') return item.category === 'trade';
    if (filter === 'cards') return item.category === 'card' || item.category === 'crisis';
    return (
      item.category === 'audit' ||
      item.category === 'secret' ||
      item.category === 'bankrupt'
    );
  });

  return (
    <div
      className="fixed inset-0 z-50 bg-[#2C3531]/45 backdrop-blur-xs flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-[#E5DDD0] overflow-hidden max-h-[84vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#2C3531] text-white px-4 py-3 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <ScrollText className="w-4 h-4 text-[#D4A359]" />
            <div>
              <h3 className="text-sm font-extrabold tracking-tight">
                Canlı Haber Bandı Arşivi
              </h3>
              <p className="text-[10px] text-[#C8D0CC]">
                Masadaki tüm olayların eksiksiz tam metin kaydı ({news.length} kayıt)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-white/10 hover:bg-white/20"
            aria-label="Arşivi kapat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category Filters */}
        <div className="px-3.5 py-2.5 bg-[#FAF7F2] border-b border-[#E8E1D5] flex gap-1.5 flex-wrap shrink-0">
          {(
            [
              { id: 'all' as FilterKind, label: `Tümü (${news.length})` },
              { id: 'trade' as FilterKind, label: 'Ticaret & Kira' },
              { id: 'cards' as FilterKind, label: 'Kart & Kriz' },
              { id: 'secret' as FilterKind, label: 'Denetim & Gizli' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                filter === f.id
                  ? 'bg-[#5F8575] text-white shadow-xs'
                  : 'bg-white text-[#5E6A64] border border-[#E3DACB] hover:bg-[#EFE9DF]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Scrollable Full-Text Archive List */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-2 bg-[#FAF7F2]/60">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#6B7671] bg-white rounded-xl border border-[#E8E1D5]">
              Bu kategoride henüz kayıt bulunmuyor.
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className={`bg-white rounded-xl px-3 py-2 border border-[#EAE2D6] border-l-4 ${
                  CATEGORY_BORDER[item.category] || 'border-l-[#5F8575]'
                } shadow-2xs`}
              >
                <div className="flex items-center justify-between gap-2 mb-0.5">
                  <span className="text-[10px] font-extrabold text-[#8C9590]">
                    TUR {item.turn}
                  </span>
                  <span className="text-[10px] text-[#9C9488]">
                    {new Date(item.timestamp).toLocaleTimeString('tr-TR', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                </div>
                <p className="text-xs text-[#2C3531] font-medium leading-relaxed break-words">
                  {item.text}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
