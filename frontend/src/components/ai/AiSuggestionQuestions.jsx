import React from 'react';

const STARTER_QUESTIONS = [
  'What is Dravya?',
  'How do I verify my employment contract?',
  'How can I check a DOFE lot number?',
  'Can you explain my offer letter?',
  'नेपालीमा बुझाइदिनुहोस्।',
];

export function AiSuggestionQuestions({ onSelect, disabled = false }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {STARTER_QUESTIONS.map((q) => (
        <button
          key={q}
          type="button"
          disabled={disabled}
          onClick={() => onSelect(q)}
          className="px-2.5 py-1.5 rounded-full bg-[#F7F9FB] hover:bg-[#EAF7F4] border border-[#E1E8ED] hover:border-[#087F83]/40 text-[11px] font-medium text-[#10263A] transition-colors disabled:opacity-50 text-left"
        >
          {q}
        </button>
      ))}
    </div>
  );
}
