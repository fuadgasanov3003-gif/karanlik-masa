import React from 'react';
import { AuditResult } from '@shared/types';

interface AuditResultModalProps {
  result: AuditResult;
  onDismiss: () => void;
}

export const AuditResultModal: React.FC<AuditResultModalProps> = ({
  result,
  onDismiss,
}) => {
  return (
    <div className="fixed inset-0 z-50 bg-[#2C3531]/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-xs rounded-2xl shadow-2xl border border-[#E8E1D5] overflow-hidden text-center">
        <div
          className={`p-5 text-white ${
            result.caught
              ? 'bg-[#5F8575]'
              : result.usedFreeAudit
              ? 'bg-[#D4A359]'
              : 'bg-[#D96B6B]'
          }`}
        >
          <div className="text-4xl mb-1">
            {result.caught ? '🚨' : result.usedFreeAudit ? '🕵️' : '⚖️'}
          </div>
          <h3 className="text-lg font-extrabold">
            {result.caught
              ? 'BANKACI SUÇÜSTÜ YAKALANDI!'
              : result.usedFreeAudit
              ? 'ÜCRETSİZ MÜFETTİŞ DENETİMİ'
              : 'ASILSIZ İHBAR CEZASI!'}
          </h3>
        </div>
        <div className="p-4 space-y-3.5">
          <p className="text-xs text-[#2C3531] font-medium leading-relaxed">
            {result.message}
          </p>
          <button
            type="button"
            onClick={onDismiss}
            className="w-full py-2.5 rounded-xl bg-[#2C3531] text-white text-xs font-extrabold"
          >
            Masaya Dön
          </button>
        </div>
      </div>
    </div>
  );
};
