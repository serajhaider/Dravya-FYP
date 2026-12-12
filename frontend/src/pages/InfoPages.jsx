import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Mail, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useI18n } from '../context/I18nContext';

function PageShell({ title, subtitle, children }) {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="bg-white rounded-2xl border border-[#E1E8ED] p-6 sm:p-10 shadow-sm space-y-6">
        <div className="border-b border-[#E1E8ED] pb-5">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#10263A]">{title}</h1>
          {subtitle && <p className="text-[#64748B] mt-2 leading-relaxed">{subtitle}</p>}
        </div>
        {children}
      </div>
    </div>
  );
}

export function AboutPage() {
  const { lang } = useI18n();
  return (
    <PageShell
      title={lang === 'ne' ? 'द्रव्यको बारेमा' : 'About Dravya'}
      subtitle={
        lang === 'ne'
          ? 'नेपाली आप्रवासी श्रमिकहरूका लागि स्पष्ट, प्रमाण-आधारित कागजात तुलना र जोखिम जानकारी प्लेटफर्म।'
          : 'An explainable foreign employment document verification and recruitment-risk decision-support platform for Nepali migrant workers.'
      }
    >
      <div className="space-y-5 text-sm sm:text-base text-[#182532] leading-relaxed">
        <p>
          Many Nepali workers receive job offer letters and employment contracts with mismatched salaries, unclear working hours, missing food or accommodation terms, or incomplete explanations of recruitment charges.
        </p>
        <h2 className="text-lg font-bold text-[#10263A]">Why Document Comparison & Expense Tracking Matter</h2>
        <p>
          Comparing your offer letter against your employment contract and available Department of Foreign Employment (DOFE) reference records helps identify differences early—before signing final paperwork or making payments. Recording every recruitment expense with receipts creates a transparent personal record.
        </p>
        <h2 className="text-lg font-bold text-[#10263A]">Source Transparency & Limitations</h2>
        <p>
          Dravya is an independent decision-support tool. Automated extraction and comparison findings highlight potential discrepancies and missing clauses with direct page citations, but automated tools can misread scanned documents. Always review extracted fields manually and verify official permissions directly with DOFE.
        </p>
        <div className="p-4 rounded-xl bg-[#EAF7F4] border border-[#087F83]/25 text-sm text-[#086467] flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
          <span>
            Dravya is not an official government portal, recruitment agency, or legal-advice provider.
          </span>
        </div>
      </div>
    </PageShell>
  );
}

export function HowItWorksPage() {
  const { t } = useI18n();
  return (
    <PageShell title={t.howItWorks.title} subtitle={t.hero.subtext}>
      <div className="space-y-4">
        {t.howItWorks.steps.map((s, idx) => (
          <div key={idx} className="p-5 rounded-xl bg-[#F7F9FB] border border-[#E1E8ED] flex gap-4">
            <span className="w-8 h-8 rounded-full bg-[#087F83] text-white font-bold flex items-center justify-center shrink-0">
              {idx + 1}
            </span>
            <div>
              <h2 className="font-semibold text-[#10263A]">{s.title}</h2>
              <p className="text-sm text-[#64748B] mt-1">{s.desc}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="pt-4">
        <Link
          to="/register"
          className="inline-flex px-5 py-3 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white font-semibold"
        >
          {t.hero.primaryCta}
        </Link>
      </div>
    </PageShell>
  );
}

export function FeaturesPage() {
  const { t } = useI18n();
  return (
    <PageShell title={t.features.title} subtitle={t.features.subtitle}>
      <div className="grid sm:grid-cols-2 gap-4">
        {t.features.list.map((f) => (
          <div key={f.key} className="p-4 rounded-xl bg-[#F7F9FB] border border-[#E1E8ED]">
            <h2 className="font-semibold text-[#10263A]">{f.title}</h2>
            <p className="text-sm text-[#64748B] mt-1.5">{f.desc}</p>
          </div>
        ))}
      </div>
    </PageShell>
  );
}

export function HelpPage() {
  const { t } = useI18n();
  return (
    <PageShell title={t.footer.help} subtitle="Step-by-step guidance for workers using Dravya.">
      <div className="space-y-4">
        {t.faq.items.map((item, i) => (
          <div key={i} className="p-4 rounded-xl bg-[#F7F9FB] border border-[#E1E8ED]">
            <h2 className="font-semibold text-[#10263A]">{item.q}</h2>
            <p className="text-sm text-[#64748B] mt-1.5 leading-relaxed">{item.a}</p>
          </div>
        ))}
      </div>
    </PageShell>
  );
}

export function PrivacyPage() {
  const { t } = useI18n();
  return (
    <PageShell title={t.footer.privacy} subtitle="How Dravya protects your uploaded employment documents and AI requests.">
      <div className="space-y-4 text-sm text-[#182532] leading-relaxed">
        <p><strong>Private Document Storage:</strong> Uploaded offer letters, employment contracts, and payment receipts are stored outside the public web directory and are accessible only through authenticated routes restricted to your account.</p>
        <p><strong>AI Processing Disclosure:</strong> When you ask a question in Ask Dravya AI or request an AI document summary, relevant excerpts from your reviewed case fields and documents may be sent to the configured language-model provider (such as Google Gemini). You control whether to use AI features and can delete your conversations at any time.</p>
        <p><strong>No Unnecessary Sharing:</strong> Dravya never exposes your personal files publicly or shares them across other worker accounts.</p>
      </div>
    </PageShell>
  );
}

export function TermsPage() {
  const { t } = useI18n();
  return (
    <PageShell title={t.footer.terms} subtitle="Terms, scope, and decision-support limitations.">
      <div className="space-y-4 text-sm text-[#182532] leading-relaxed">
        <p><strong>Independent Decision Support:</strong> Dravya provides informational comparisons and checklists. It does not issue government labour approvals, legal opinions, or fraud determinations.</p>
        <p><strong>Official Verification:</strong> DOFE reference snapshots reflect records retrieved at the displayed timestamp. Always verify current status directly on <a href="https://foreignjob.dofe.gov.np/" target="_blank" rel="noreferrer" className="text-[#087F83] underline">foreignjob.dofe.gov.np</a>.</p>
        <p><strong>User Responsibility:</strong> Review extracted fields against your physical documents before relying on any comparison summary.</p>
      </div>
    </PageShell>
  );
}

export function ContactPage() {
  const { t } = useI18n();
  const [form, setForm] = useState({ name: '', email: '', category: 'general', subject: '', message: '' });
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await apiRequest('/contact', { method: 'POST', body: JSON.stringify(form) });
      setSent(true);
      setForm({ name: '', email: '', category: 'general', subject: '', message: '' });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageShell title={t.footer.contact} subtitle="Questions, feedback, or technical support for Dravya.">
      {sent ? (
        <div className="p-5 rounded-xl bg-[#EAF7F4] border border-[#23836B]/30 flex items-center gap-3 text-[#23836B]">
          <CheckCircle2 className="w-6 h-6 shrink-0" />
          <span>Thank you! Your message has been stored and our team will review it.</span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] text-[#C44848] text-sm border border-[#C44848]/30">
              {error}
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#10263A] mb-1">Full Name</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#10263A] mb-1">Email</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED]"
              />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#10263A] mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED] bg-white"
              >
                <option value="general">General Question</option>
                <option value="bug">Technical Issue</option>
                <option value="dofe_data">DOFE Reference Question</option>
                <option value="suggestion">Feature Suggestion</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#10263A] mb-1">Subject</label>
              <input
                required
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED]"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-[#10263A] mb-1">Message</label>
            <textarea
              required
              rows={4}
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E1E8ED]"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#087F83] hover:bg-[#086467] text-white font-semibold disabled:opacity-60"
          >
            <Mail className="w-4 h-4" />
            <span>{submitting ? 'Sending...' : 'Send Message'}</span>
          </button>
        </form>
      )}
    </PageShell>
  );
}
