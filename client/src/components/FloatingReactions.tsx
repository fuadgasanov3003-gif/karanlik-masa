import React from 'react';
import { FloatingReactionEvent, ReactionType } from '@shared/types';

const REACTION_EMOJI: Record<ReactionType, string> = {
  clap: '👏',
  tomato: '🍅',
  money: '💸',
  spy: '🕵️',
};

interface FloatingReactionsProps {
  items: (FloatingReactionEvent & { leftPct: number })[];
}

export const FloatingReactions: React.FC<FloatingReactionsProps> = ({ items }) => {
  if (items.length === 0) return null;

  return (
    <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden max-w-md mx-auto">
      {items.map((item) => (
        <div
          key={item.id}
          style={{ left: `${item.leftPct}%` }}
          className="absolute bottom-24 -translate-x-1/2 flex flex-col items-center animate-float-up"
        >
          <span className="text-3xl drop-shadow-sm">
            {REACTION_EMOJI[item.reaction]}
          </span>
          <span className="text-[10px] font-extrabold bg-white/90 text-[#2C3531] px-2 py-0.5 rounded-full shadow-xs border border-[#E8E1D5] whitespace-nowrap">
            {item.playerName}
          </span>
        </div>
      ))}
    </div>
  );
};
