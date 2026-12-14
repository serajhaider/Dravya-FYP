import React from 'react';
import { Bot } from 'lucide-react';

export function AiTypingIndicator() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="w-7 h-7 rounded-lg bg-[#10263A] text-white flex items-center justify-center shrink-0">
        <Bot className="w-4 h-4" />
      </div>
      <div className="px-3.5 py-2.5 rounded-2xl bg-[#F7F9FB] border border-[#E1E8ED] inline-flex items-center gap-1.5">
        <span className="w-1.5 h-1.5 rounded-full bg-[#087F83] animate-typing-dot" style={{ animationDelay: '0ms' }} />
        <span className="w-1.5 h-1.5 rounded-full bg-[#087F83] animate-typing-dot" style={{ animationDelay: '160ms' }} />
        <span className="w-1.5 h-1.5 rounded-full bg-[#087F83] animate-typing-dot" style={{ animationDelay: '320ms' }} />
      </div>
    </div>
  );
}
