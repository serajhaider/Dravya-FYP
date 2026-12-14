import React, { useEffect, useState } from 'react';
import { Bot } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { AiChatWindow } from './AiChatWindow';
import { AiWelcomeMessage } from './AiWelcomeMessage';

const WELCOME_STORAGE_KEY = 'dravya_ai_welcome_dismissed';

export function FloatingAiAssistant({ open, onOpenChange }) {
  const { lang } = useI18n();
  const [showWelcome, setShowWelcome] = useState(false);

  useEffect(() => {
    try {
      if (!sessionStorage.getItem(WELCOME_STORAGE_KEY)) {
        const timer = setTimeout(() => setShowWelcome(true), 700);
        return () => clearTimeout(timer);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const dismissWelcome = () => {
    setShowWelcome(false);
    try {
      sessionStorage.setItem(WELCOME_STORAGE_KEY, '1');
    } catch {
      // ignore
    }
  };

  const handleOpen = () => {
    dismissWelcome();
    onOpenChange(true);
  };

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end">
      {open ? (
        <AiChatWindow
          onClose={() => onOpenChange(false)}
          onMinimize={() => onOpenChange(false)}
        />
      ) : (
        <>
          <AiWelcomeMessage
            visible={showWelcome}
            onOpen={handleOpen}
            onDismiss={dismissWelcome}
          />
          <div className="group relative flex items-center">
            <span className="pointer-events-none hidden sm:inline-block mr-3 px-3 py-1.5 rounded-xl bg-[#10263A] text-white text-xs font-semibold shadow-lg opacity-0 translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200 whitespace-nowrap">
              {lang === 'ne' ? 'मद्दत चाहियो? Ask Dravya AI' : 'Need help? Ask Dravya AI'}
            </span>
            <button
              type="button"
              onClick={handleOpen}
              aria-label="Open Ask Dravya AI"
              className="animate-ai-breathe btn-interactive w-14 h-14 rounded-full bg-gradient-to-br from-[#087F83] to-[#10263A] text-white flex items-center justify-center shadow-xl border-2 border-white/80"
            >
              <Bot className="w-6 h-6" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
