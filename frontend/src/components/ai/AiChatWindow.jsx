import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, Maximize2, Minimize2, Minus, Send, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import {
  askPublicHelp,
  createAiConversation,
  getAiConversation,
  listAiConversations,
  sendAiMessage,
} from '../../features/ai/aiService';
import { MarkdownMessage } from '../common/MarkdownMessage';
import { AiSuggestionQuestions } from './AiSuggestionQuestions';
import { DofeResultList } from './DofeResultList';
import { AiTypingIndicator } from './AiTypingIndicator';

export function AiChatWindow({ onClose, onMinimize }) {
  const { user } = useAuth();
  const { lang } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const [messages, setMessages] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    if (!user) {
      setConversationId(null);
      return;
    }
    listAiConversations()
      .then(async (convs) => {
        if (convs?.length > 0) {
          const detail = await getAiConversation(convs[0].id);
          setConversationId(detail.id);
          setMessages(detail.messages || []);
        }
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const handleSend = async (promptOverride) => {
    const text = (promptOverride ?? input).trim();
    if (!text || sending) return;
    if (!promptOverride) setInput('');

    const userMsg = { id: `u-${Date.now()}`, role: 'user', content: text };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      if (!user) {
        const res = await askPublicHelp(text, lang);
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: res.content,
            citations: res.citations || [],
            requiresLogin: res.requires_login,
          },
        ]);
      } else {
        let convId = conversationId;
        if (!convId) {
          const created = await createAiConversation({
            title: 'Homepage Chat',
            mode: 'case',
            language: lang,
          });
          convId = created.id;
          setConversationId(convId);
        }
        const res = await sendAiMessage(convId, text, lang);
        if (res?.assistant_message) {
          setMessages((prev) => [...prev, res.assistant_message]);
        }
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: err.message || 'Unable to reach Ask Dravya AI right now.',
          citations: [],
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-label="Ask Dravya AI Chat"
      className={`animate-hero-rise bg-white rounded-2xl border border-[#E1E8ED] shadow-2xl flex flex-col overflow-hidden transition-all duration-200 ${
        expanded
          ? 'w-[calc(100vw-2rem)] sm:w-[480px] h-[75vh] max-h-[640px]'
          : 'w-[calc(100vw-2rem)] sm:w-[370px] h-[500px] max-h-[75vh]'
      }`}
    >
      {/* Header */}
      <div className="bg-[#10263A] text-white px-4 py-3 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-[#087F83] flex items-center justify-center">
            <Bot className="w-4 h-4 text-white" />
          </span>
          <div>
            <div className="text-sm font-bold leading-tight">Ask Dravya AI</div>
            <div className="text-[11px] text-slate-300">
              {user
                ? lang === 'ne'
                  ? 'तपाईंका केस र कागजातमा आधारित'
                  : 'Grounded in your cases & guides'
                : lang === 'ne'
                ? 'द्रव्य सहायता सहायक'
                : 'Dravya platform assistant'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onMinimize}
            aria-label="Minimize chat"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            aria-label={expanded ? 'Restore chat size' : 'Expand chat'}
            className="hidden sm:inline-flex p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          >
            {expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-white">
        <div className="rounded-xl bg-[#EAF7F4]/70 border border-[#087F83]/20 p-3 text-xs text-[#182532] leading-relaxed">
          {lang === 'ne'
            ? 'नमस्ते! म द्रव्य AI हुँ। वैदेशिक रोजगार कागजात, DOFE लट नम्बर वा द्रव्य प्रयोगबारे सोध्नुहोस्।'
            : "Namaste! I'm Dravya AI. Ask me about verifying employment documents, checking DOFE lot numbers, or how to use Dravya."}
        </div>

        {messages.length === 0 && (
          <div className="space-y-2 pt-1">
            <div className="text-[11px] font-semibold text-[#64748B]">
              {lang === 'ne' ? 'सुझाव गरिएका प्रश्नहरू:' : 'Try asking:'}
            </div>
            <AiSuggestionQuestions onSelect={handleSend} disabled={sending} />
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`animate-page-enter max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm ${
                m.role === 'user'
                  ? 'bg-[#10263A] text-white'
                  : 'bg-[#F7F9FB] border border-[#E1E8ED] text-[#182532]'
              }`}
            >
              {m.role === 'assistant' ? (
                <MarkdownMessage content={m.content} />
              ) : (
                <div className="whitespace-pre-wrap">{m.content}</div>
              )}

              {m.requiresLogin && (
                <div className="mt-2 pt-2 border-t border-[#E1E8ED]">
                  <Link
                    to="/login"
                    className="inline-flex px-3 py-1.5 rounded-lg bg-[#087F83] text-white text-xs font-semibold"
                  >
                    {lang === 'ne' ? 'साइन इन गर्नुहोस्' : 'Sign In to Continue'}
                  </Link>
                </div>
              )}

              {m.citations?.length > 0 && (
                <div className="mt-2 pt-1.5 border-t border-[#E1E8ED] flex flex-wrap gap-1">
                  {m.citations.map((c, idx) => c.type === 'dofe_search' || c.type === 'dofe_actions' ? (
                    <DofeResultList key={idx} search={c} lang={lang} />
                  ) : (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded bg-white border border-[#E1E8ED] text-[10px] text-[#64748B]"
                    >
                      Source: {c.label}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}

        {sending && <AiTypingIndicator />}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="p-3 border-t border-[#E1E8ED] bg-[#F7F9FB] flex gap-2 shrink-0"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={lang === 'ne' ? 'प्रश्न लेख्नुहोस्...' : 'Ask a question...'}
          aria-label="Ask Dravya AI"
          className="flex-1 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm text-[#10263A] focus:outline-none focus:ring-2 focus:ring-[#087F83]"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          aria-label="Send message"
          className="btn-interactive px-3.5 py-2 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white flex items-center justify-center disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
