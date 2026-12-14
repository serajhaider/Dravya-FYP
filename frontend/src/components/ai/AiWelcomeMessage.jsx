import React from 'react';
import { X } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';

export function AiWelcomeMessage({ visible, onOpen, onDismiss }) {
  const { lang } = useI18n();
  if (!visible) return null;

  return (
    <div className="animate-hero-rise mb-3 max-w-[270px] bg-white text-[#10263A] rounded-2xl border border-[#E1E8ED] shadow-xl p-3.5 pr-8 relative">
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss welcome message"
        className="absolute top-2 right-2 p-1 rounded-lg text-[#64748B] hover:text-[#10263A] hover:bg-[#F7F9FB]"
      >
        <X className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={onOpen}
        className="text-left text-xs font-medium leading-relaxed text-[#182532] hover:text-[#087F83] transition-colors"
      >
        {lang === 'ne'
          ? 'नमस्ते! म द्रव्य AI हुँ। म तपाईंलाई कसरी मद्दत गर्न सक्छु?'
          : "Namaste! I'm Dravya AI. How can I help you?"}
      </button>
    </div>
  );
}
