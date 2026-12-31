import React from 'react';
import { ActiveCardModal } from '@shared/types';

interface CardModalProps {
  activeCard: ActiveCardModal;
  onDismiss: () => void;
}

export const CardModal: React.FC<CardModalProps> = ({ activeCard, onDismiss }) => {
  const isOpp = activeCard.card.deck === 'opportunity';

  return (
    <div className="fixed inset-0 z-50 bg-[#2C3531]/45 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-xs rounded-2xl shadow-2xl border border-[#E8E1D5] overflow-hidden text-center">
        <div
          className={`p-5 text-white ${
            isOpp ? 'bg-[#5F8575]' : 'bg-[#D96B6B]'
          }`}
        >
          <div className="text-3xl mb-1">{isOpp ? '🍀' : '⚡'}</div>
          <div className="text-[10px] font-extrabold uppercase tracking-widest opacity-90">
            {isOpp ? 'FIRSAT KARTI' : 'KRİZ KARTI'} • {activeCard.playerName}
          </div>
          <h3 className="text-lg font-extrabold mt-1">{activeCard.card.title}</h3>
        </div>

        <div className="p-4 space-y-3">
          <p className="text-xs text-[#5E6A64] leading-relaxed">
            {activeCard.card.description}
          </p>
          <div
            className={`p-2.5 rounded-xl text-xs font-extrabold ${
              isOpp
                ? 'bg-[#EBF2EE] text-[#426255]'
                : 'bg-[#FCECEC] text-[#A83E3E]'
            }`}
          >
            {activeCard.effectSummary}
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="w-full py-2.5 rounded-xl bg-[#2C3531] text-white text-xs font-extrabold"
          >
            Tamam
          </button>
        </div>
      </div>
    </div>
  );
};
