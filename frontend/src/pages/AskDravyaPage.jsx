import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, Bot, Copy, Plus, RefreshCw, Send, Trash2 } from 'lucide-react';
import { apiRequest, getCsrfToken, buildAuthorizedFileUrl } from '../api/client';
import { MarkdownMessage } from '../components/common/MarkdownMessage';
import { DofeResultList } from '../components/ai/DofeResultList';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';

const SAMPLE_QUESTIONS = {
  en: [
    'What is my monthly salary?',
    'Why is my contract salary different?',
    'Is accommodation mentioned?',
    'What information is missing from my offer?',
    'How do I check a DOFE lot number?',
  ],
  ne: [
    'मेरो मासिक तलब कति छ?',
    'अफर लेटर र करारपत्रमा तलब किन फरक छ?',
    'मेरो कागजातमा आवासको व्यवस्था उल्लेख छ?',
    'मेरो अफरमा के जानकारी छुटेको छ?',
    'DOFE लट नम्बर कसरी जाँच गर्ने?',
  ],
};

export function AskDravyaPage() {
  const { lang } = useI18n();
  const { user, setUser } = useAuth();
  const [searchParams] = useSearchParams();
  const [aiStatus, setAiStatus] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [activeConv, setActiveConv] = useState(null);
  const [cases, setCases] = useState([]);
  const [mode, setMode] = useState('help');
  const [selectedCaseId, setSelectedCaseId] = useState(searchParams.get('caseId') || '');
  const [input, setInput] = useState(searchParams.get('q') || '');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const messagesRef = useRef(null);
  const activeConversationId = useRef(null);
  const conversationLoadSequence = useRef(0);
  const [archiveData, setArchiveData] = useState(null);
  const [archiveError, setArchiveError] = useState('');
  const [archiveRetry, setArchiveRetry] = useState(0);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const archiveMode = searchParams.get('archive') === 'expired';
  const archivePage = Math.max(1, Number(searchParams.get('page') || 1));

  useEffect(() => {
    if (!archiveMode) {
      setArchiveData(null);
      setArchiveError('');
      return undefined;
    }
    const controller = new AbortController();
    const params = new URLSearchParams();
    for (const key of ['lot_no', 'country', 'company', 'skill', 'currency', 'agency']) {
      const value = searchParams.get(key);
      if (value) params.set(key, value);
    }
    params.set('page', String(archivePage));
    params.set('page_size', searchParams.get('page_size') === '5' ? '5' : '12');
    setArchiveLoading(true);
    apiRequest(`/ai/dofe-archive?${params.toString()}`, { signal: controller.signal })
      .then((response) => {
        const actions = [];
        const totalPages = Math.ceil(response.total / response.page_size);
        const currentParams = new URLSearchParams(params);
        if (archivePage > 1) {
          currentParams.set('page', String(archivePage - 1));
          actions.push({
            label: lang === 'ne' ? 'अघिल्लो' : 'Previous',
            href: `/ai?${new URLSearchParams({ ...Object.fromEntries(currentParams), archive: 'expired' }).toString()}`,
          });
        }
        if (archivePage < totalPages) {
          currentParams.set('page', String(archivePage + 1));
          actions.push({
            label: lang === 'ne' ? 'अर्को' : 'Next',
            href: `/ai?${new URLSearchParams({ ...Object.fromEntries(currentParams), archive: 'expired' }).toString()}`,
          });
        }
        setArchiveData({ ...response, type: 'dofe_search', search_type: 'expired', actions });
        setArchiveError('');
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setArchiveData(null);
          setArchiveError(err.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setArchiveLoading(false);
      });
    return () => controller.abort();
  }, [archiveMode, archivePage, searchParams, archiveRetry, lang]);

  const loadInitial = async () => {
    const sequence = ++conversationLoadSequence.current;
    const [st, convs, myCases] = await Promise.all([
      apiRequest('/ai/status'),
      apiRequest('/ai/conversations'),
      apiRequest('/cases'),
    ]);
    setAiStatus(st);
    setConversations(convs);
    setCases(myCases);
    if (convs.length > 0 && sequence === conversationLoadSequence.current) {
      const detail = await apiRequest(`/ai/conversations/${convs[0].id}`);
      if (sequence !== conversationLoadSequence.current) return;
      setActiveConv(detail);
      activeConversationId.current = detail.id;
      setMode(detail.mode);
      setSelectedCaseId(detail.case_id ? String(detail.case_id) : '');
    }
  };

  useEffect(() => {
    loadInitial();
  }, []);

  useEffect(() => {
    const pane = messagesRef.current;
    if (pane) pane.scrollTop = archiveMode || !activeConv?.messages?.length ? 0 : pane.scrollHeight;
  }, [activeConv?.id, activeConv?.messages?.length, sending, archiveMode, archivePage]);

  const openConversation = async (id) => {
    const sequence = ++conversationLoadSequence.current;
    activeConversationId.current = id;
    const detail = await apiRequest(`/ai/conversations/${id}`);
    if (sequence !== conversationLoadSequence.current) return;
    activeConversationId.current = detail.id;
    setInput('');
    setActiveConv(detail);
    setMode(detail.mode);
    setSelectedCaseId(detail.case_id ? String(detail.case_id) : '');
  };

  const createNewConversation = async () => {
    const sequence = ++conversationLoadSequence.current;
    const conv = await apiRequest('/ai/conversations', {
      method: 'POST',
      body: JSON.stringify({
        title: 'New conversation',
        mode: mode === 'case' && selectedCaseId ? 'case' : mode === 'dofe' ? 'dofe' : 'help',
        case_id: mode === 'case' && selectedCaseId ? Number(selectedCaseId) : null,
        language: lang,
      }),
    });
    const detail = await apiRequest(`/ai/conversations/${conv.id}`);
    if (sequence !== conversationLoadSequence.current) return null;
    activeConversationId.current = detail.id;
    setActiveConv(detail);
    const list = await apiRequest('/ai/conversations');
    setConversations(list);
    return detail;
  };

  const handleDeleteConv = async (id) => {
    conversationLoadSequence.current += 1;
    await apiRequest(`/ai/conversations/${id}`, { method: 'DELETE' });
    const list = await apiRequest('/ai/conversations');
    setConversations(list);
    if (activeConv?.id === id) {
      const next = list.length > 0 ? await apiRequest(`/ai/conversations/${list[0].id}`) : null;
      activeConversationId.current = next?.id || null;
      setMode(next?.mode || 'help');
      setSelectedCaseId(next?.case_id ? String(next.case_id) : '');
      setInput('');
      setActiveConv(next);
    }
  };

  const handleSend = async (promptOverride) => {
    const text = (promptOverride ?? input).trim();
    if (!text || sending) return;
    setError('');
    setSending(true);
    let targetConversationId = null;
    try {
      let conv = activeConv;
      if (!conv) {
        conv = await createNewConversation();
      }
      if (!conv || activeConversationId.current !== conv.id) return;
      targetConversationId = conv.id;
      activeConversationId.current = conv.id;
      if (!promptOverride) setInput('');

      // Optimistically show user message + live streaming assistant bubble
      const tempUser = { id: `tmp-u-${Date.now()}`, role: 'user', content: text };
      const tempBotId = `tmp-a-${Date.now()}`;
      if (activeConversationId.current === conv.id) {
        setActiveConv((prev) => ({
          ...(prev || conv),
          messages: [...(prev?.messages || []), tempUser, { id: tempBotId, role: 'assistant', content: '', citations: [] }],
        }));
      }

      const csrfToken = await getCsrfToken();
      const resp = await fetch(buildAuthorizedFileUrl(`/ai/conversations/${conv.id}/messages/stream`), {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrfToken,
        },
        body: JSON.stringify({ content: text, language: lang }),
      });

      if (!resp.ok || !resp.body) {
        throw new Error(lang === 'ne' ? 'उत्तर प्राप्त गर्न सकिएन।' : 'Streaming request failed');
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';
        for (const ev of events) {
          const line = ev.split('\n').find((l) => l.startsWith('data: '));
          if (!line) continue;
          const payload = JSON.parse(line.slice(6));
          if (payload.type === 'chunk' && activeConversationId.current === conv.id) {
            setActiveConv((prev) => ({
              ...(prev?.id === conv.id ? prev : conv),
              messages: (prev?.id === conv.id ? prev.messages : conv.messages || []).map((m) =>
                m.id === tempBotId ? { ...m, content: m.content + payload.text } : m
              ),
            }));
          } else if (payload.type === 'error' && activeConversationId.current === conv.id) {
            setError(payload.message);
          }
        }
      }

      const [updated, list] = await Promise.all([
        apiRequest(`/ai/conversations/${conv.id}`),
        apiRequest('/ai/conversations'),
      ]);
      if (activeConversationId.current === conv.id) setActiveConv(updated);
      setConversations(list);
    } catch (err) {
      if (!targetConversationId || activeConversationId.current === targetConversationId) setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const handleRetryLast = async () => {
    if (!activeConv?.id || sending) return;
    const conversationId = activeConv.id;
    setError('');
    setSending(true);
    try {
      const res = await apiRequest(`/ai/conversations/${conversationId}/retry?language=${lang}`, {
        method: 'POST',
      });
      const updated = await apiRequest(`/ai/conversations/${conversationId}`);
      if (activeConversationId.current === conversationId) setActiveConv(updated);
      if (res.assistant_message?.status === 'error') {
        if (activeConversationId.current === conversationId) setError(res.assistant_message.content);
      }
    } catch (err) {
      if (activeConversationId.current === conversationId) setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const handleAcceptConsent = async () => {
    const updated = await apiRequest('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify({ accept_ai_consent: true }),
    });
    setUser((current) => current?.id === updated.id ? updated : current);
  };

  const handleCopy = (msg) => {
    navigator.clipboard.writeText(msg.content);
    setCopiedId(msg.id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="grid grid-cols-1 grid-rows-[auto_minmax(0,1fr)] lg:grid-cols-12 lg:grid-rows-1 gap-3 lg:gap-5 h-full min-h-0">
      {/* Sidebar */}
      <div className="min-h-0 min-w-0 max-lg:max-h-[28dvh] overflow-y-auto lg:col-span-3 bg-white rounded-2xl border border-[#E1E8ED] p-4 flex flex-col gap-3 shadow-sm">
        <button
          type="button"
          onClick={createNewConversation}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold"
        >
          <Plus className="w-4 h-4" />
          <span>{lang === 'ne' ? 'नयाँ संवाद' : 'New Conversation'}</span>
        </button>

        <div className="space-y-2 pt-2 border-t border-[#E1E8ED]">
          <label className="block text-xs font-semibold text-[#64748B]">
            {lang === 'ne' ? 'सहायता प्रकार' : 'Help topic'}
          </label>
          <select
            value={mode}
            onChange={(e) => {
              const nextMode = e.target.value;
              conversationLoadSequence.current += 1;
              setInput('');
              setSelectedCaseId('');
              setMode(nextMode);
              activeConversationId.current = null;
              setActiveConv(null);
            }}
            className="w-full px-3 py-2 rounded-lg border border-[#E1E8ED] bg-white text-xs font-medium"
          >
            <option value="help">{lang === 'ne' ? 'वेबसाइट सहायता' : 'Website help'}</option>
            <option value="dofe">{lang === 'ne' ? 'DOFE अभिलेख खोज' : 'DOFE search'}</option>
            <option value="case">{lang === 'ne' ? 'मेरो प्रमाणीकरण केस' : 'My case'}</option>
          </select>
          {mode === 'case' && (
            <select
              value={selectedCaseId}
              onChange={(e) => {
                conversationLoadSequence.current += 1;
                activeConversationId.current = null;
                setInput('');
                setSelectedCaseId(e.target.value);
                setActiveConv(null);
              }}
              className="w-full px-3 py-2 rounded-lg border border-[#E1E8ED] bg-white text-xs"
            >
              <option value="">{lang === 'ne' ? 'केस छान्नुहोस्...' : 'Select a case...'}</option>
              {cases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="lg:flex-1 lg:overflow-y-auto space-y-1 pt-2 border-t border-[#E1E8ED]">
          {conversations.map((c) => (
            <div
              key={c.id}
              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs cursor-pointer ${
                activeConv?.id === c.id ? 'bg-[#EAF7F4] text-[#086467] font-semibold' : 'hover:bg-[#F7F9FB] text-[#182532]'
              }`}
            >
              <button
                type="button"
                onClick={() => openConversation(c.id)}
                className="flex-1 text-left truncate"
              >
                {c.title}
              </button>
              <button
                type="button"
                onClick={() => handleDeleteConv(c.id)}
                className="text-[#64748B] hover:text-[#C44848]"
                aria-label={lang === 'ne' ? 'संवाद मेटाउनुहोस्' : 'Delete conversation'}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Chat Workspace */}
      <div className="min-h-0 min-w-0 lg:col-span-9 bg-white rounded-2xl border border-[#E1E8ED] flex flex-col shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E1E8ED] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EAF7F4] text-[#087F83] flex items-center justify-center">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <h1 className="font-bold text-[#10263A] text-sm">Ask Dravya AI</h1>
              <p className="text-[11px] text-[#64748B]">
                {lang === 'ne'
                  ? 'जानकारीमूलक निर्णय सहयोग मात्र — कानुनी सल्लाह होइन।'
                  : 'Informational decision support only — not legal advice.'}
              </p>
            </div>
          </div>
          {aiStatus && !aiStatus.configured && (
            <span className="px-3 py-1 rounded-full bg-[#FFF7ED] text-[#B76A18] text-xs font-semibold border border-[#B76A18]/30">
              {lang === 'ne' ? 'स्थानीय उत्तर' : 'Local answers'}
            </span>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden" ref={messagesRef}>
          {aiStatus && !aiStatus.configured && (
            <div className="m-4 p-4 rounded-xl bg-[#FFF7ED] border border-[#B76A18]/30 text-sm text-[#B76A18] flex items-start gap-3">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>
                {lang === 'ne'
                  ? 'केस र DOFE का विवरण स्थानीय रूपमा उपलब्ध छन्।'
                  : 'Case evidence and DOFE searches work locally. Other answers require a configured AI provider.'}
              </span>
            </div>
          )}

          {aiStatus?.configured && user && !user.ai_consent_accepted_at && (
            <div className="mx-4 mt-4 p-3.5 rounded-xl bg-[#F7F9FB] border border-[#E1E8ED] flex flex-wrap items-center justify-between gap-3 text-xs text-[#182532]">
              <span>
                {lang === 'ne'
                  ? `सूचना: Ask Dravya AI प्रयोग गर्दा तपाईंले समीक्षा गरेका केसका आवश्यक अंशहरू कन्फिगर गरिएको AI सेवा (${aiStatus?.provider || 'Gemini'}) मा पठाइन्छ।`
                  : `Notice: Using Ask Dravya AI sends relevant excerpts from your reviewed case fields to the configured AI provider (${aiStatus?.provider || 'Gemini'}).`}
              </span>
              <button
                type="button"
                onClick={handleAcceptConsent}
                className="px-3 py-1.5 rounded-lg bg-[#087F83] text-white font-semibold"
              >
                {lang === 'ne' ? 'बुझें' : 'Acknowledge'}
              </button>
            </div>
          )}

          {archiveMode && (
            <section className="mx-4 mt-4 rounded-xl border border-[#E1E8ED] bg-[#F7F9FB] p-4" aria-label={lang === 'ne' ? 'म्याद सकिएका DOFE लट' : 'Expired DOFE archive'}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-bold text-[#10263A]">
                  {lang === 'ne' ? 'म्याद सकिएका DOFE लट' : 'Expired DOFE lots'}
                  {archiveData ? ` · ${archiveData.total}` : ''}
                </h2>
              </div>
              {archiveLoading && <p className="mt-2 text-xs text-[#64748B]">{lang === 'ne' ? 'लोड हुँदैछ...' : 'Loading archive...'}</p>}
              {archiveError && (
                <div role="alert" className="mt-2 flex items-center gap-3 text-sm text-[#9A5A12]">
                  <span>{archiveError}</span>
                  <button type="button" className="font-semibold underline" onClick={() => setArchiveRetry((value) => value + 1)}>
                    {lang === 'ne' ? 'फेरि प्रयास गर्नुहोस्' : 'Try again'}
                  </button>
                </div>
              )}
              {archiveData && !archiveLoading && (
                <>
                  <p className="mt-2 text-xs text-[#64748B]">
                    {lang === 'ne'
                      ? `${archiveData.total} लटमा पुष्टि भएका म्याद सकिएका छन्। अज्ञात वा स्रोतसँग नमिलेका म्याद समावेश छैनन्।`
                      : `${archiveData.total} lots have confirmed expired deadlines. Unknown or conflicting dates are excluded.`}
                  </p>
                  <DofeResultList search={archiveData} lang={lang} />
                </>
              )}
            </section>
          )}

          <div className="p-5 space-y-4">
            {!activeConv?.messages?.length ? (
              <div className="max-w-xl mx-auto py-8 text-center space-y-4">
                <p className="text-sm text-[#64748B]">
                  {lang === 'ne'
                    ? 'आफ्नो अफर लेटर, करारपत्र, वा DOFE सन्दर्भबारे प्रश्न सोध्नुहोस्:'
                    : 'Ask any question about your offer letter, contract, DOFE lot, or how to use Dravya:'}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {(SAMPLE_QUESTIONS[lang] || SAMPLE_QUESTIONS.en).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleSend(q)}
                      className="px-3 py-1.5 rounded-full bg-[#F7F9FB] hover:bg-[#EAF7F4] border border-[#E1E8ED] text-xs text-[#10263A]"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              activeConv.messages.map((m) => (
                <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-2xl rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-[#10263A] text-white'
                        : 'bg-[#F7F9FB] border border-[#E1E8ED] text-[#182532]'
                    }`}
                  >
                    {m.role === 'assistant' ? (
                      <>
                        {m.origin && <div className="mb-2 text-xs font-semibold text-teal">
                          {m.origin === 'provider' ? (lang === 'ne' ? 'एआई सेवा' : 'AI provider') : (lang === 'ne' ? 'स्थानीय उत्तर' : 'Local answer')}
                        </div>}
                        <MarkdownMessage content={m.content} />
                      </>
                    ) : (
                      <div className="whitespace-pre-wrap">{m.content}</div>
                    )}
                    {m.role === 'assistant' && (
                      <div className="mt-2 pt-2 border-t border-[#E1E8ED]/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                        <div className="flex flex-wrap gap-1.5">
                          {m.citations?.filter((citation) => !['dofe_search', 'dofe_actions'].includes(citation.type)).map((c, i) => (
                            <span key={i} className="px-2 py-0.5 rounded bg-white border border-[#E1E8ED]">
                              {lang === 'ne' ? 'स्रोत:' : 'Source:'} {c.label}
                            </span>
                          ))}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopy(m)}
                            className="inline-flex items-center gap-1 hover:text-[#10263A]"
                          >
                            <Copy className="w-3 h-3" /> {copiedId === m.id ? (lang === 'ne' ? 'प्रतिलिपि भयो' : 'Copied') : (lang === 'ne' ? 'प्रतिलिपि' : 'Copy')}
                          </button>
                          <button
                            type="button"
                            onClick={handleRetryLast}
                            className="inline-flex items-center gap-1 hover:text-[#10263A]"
                          >
                            <RefreshCw className="w-3 h-3" /> {lang === 'ne' ? 'फेरि प्रयास गर्नुहोस्' : 'Retry'}
                          </button>
                        </div>
                      </div>
                    )}
                    {m.role === 'assistant' && m.citations?.map((citation, index) => (
                      <DofeResultList key={`${m.id}-dofe-${index}`} search={citation} lang={lang} />
                    ))}
                  </div>
                </div>
              ))
            )}
            {sending && (
              <div className="text-xs text-[#64748B] italic">
                {lang === 'ne' ? 'Ask Dravya AI ले उत्तर तयार गर्दैछ...' : 'Ask Dravya AI is thinking...'}
              </div>
            )}
            {error && (
              <div className="p-3 rounded-xl bg-[#FEF2F2] text-[#C44848] text-xs">{error}</div>
            )}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-4 border-t border-[#E1E8ED] flex gap-2"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              lang === 'ne'
                ? 'यहाँ आफ्नो प्रश्न लेख्नुहोस्...'
                : 'Ask a question about your documents or Dravya...'
            }
            className="flex-1 px-4 py-2.5 rounded-xl border border-[#E1E8ED] text-sm"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white text-sm font-semibold disabled:opacity-50"
            aria-label={lang === 'ne' ? 'सन्देश पठाउनुहोस्' : 'Send message'}
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">{lang === 'ne' ? 'पठाउनुहोस्' : 'Send'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
