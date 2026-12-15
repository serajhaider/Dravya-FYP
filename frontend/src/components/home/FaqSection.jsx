import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronDown, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';

const FAQS = {
  en: [
    {
      q: 'Can I use a phone photo?',
      a: 'Yes. Dravya supports PDF, JPEG, and PNG files (and WebP where enabled). Take clear, full-page photos without glare, and always review and correct extracted text before running a comparison.',
    },
    {
      q: 'Who can see my documents?',
      a: 'Uploaded documents are stored privately in your authenticated case workspace. Other workers cannot view your files, and guests’ homepage entries stay in browser memory only. Keep passport photos off public pages.',
    },
    {
      q: 'Where do records come from?',
      a: 'DOFE reference records are collected periodically from foreignjob.dofe.gov.np by an n8n workflow. Every record displays its exact retrieval timestamp and an external link to the official DOFE portal.',
    },
    {
      q: 'What if my lot is missing or has several roles?',
      a: 'Check the digits carefully, try searching by employer or country, and select your exact job role if a lot lists multiple positions. If unsure, verify directly on foreignjob.dofe.gov.np.',
    },
    {
      q: 'What if the salary is different?',
      a: 'Confirm currency, pay period (monthly vs. hourly), basic pay, and allowances separately, then use the checklist question list above to request written clarification before signing.',
    },
    {
      q: 'Does Dravya give government approval or legal advice?',
      a: 'No. Dravya is an independent decision-support tool. Always confirm final labour approval (Shram Swikriti) through official DOFE channels.',
    },
  ],
  ne: [
    {
      q: 'के म फोनबाट खिचेको फोटो अपलोड गर्न सक्छु?',
      a: 'सकिन्छ। PDF, JPEG र PNG फाइल समर्थन हुन्छ। टल्किने र धुमिल नहुने गरी पूरा पृष्ठको स्पष्ट फोटो लिनुहोस् र तुलना गर्नुअघि निकालिएको विवरण जाँच र सुधार गर्नुहोस्।',
    },
    {
      q: 'मेरा कागजातहरू कसले हेर्न सक्छ?',
      a: 'अपलोड गरिएका कागजातहरू तपाईंको लगइन गरिएको निजी केसमा मात्र रहन्छन्। अतिथि उपकरणका विवरण ब्राउजर स्मृतिमा मात्र रहन्छन्। राहदानी जस्ता कागजात सार्वजनिक पृष्ठमा नराख्नुहोस्।',
    },
    {
      q: 'DOFE अभिलेखहरू कहाँबाट आउँछन्?',
      a: 'DOFE सन्दर्भ अभिलेखहरू n8n मार्फत foreignjob.dofe.gov.np बाट समय-समयमा संकलन गरिन्छन्। प्रत्येक अभिलेखमा संकलन मिति र आधिकारिक पोर्टलको लिङ्क देखाइन्छ।',
    },
    {
      q: 'मेरो लट नम्बर नभेटिएमा वा धेरै पद भएमा के गर्ने?',
      a: 'अंकहरू पुनः जाँच गर्नुहोस्, रोजगारदाता वा देशबाट खोज्नुहोस्, र एउटै लटमा धेरै पद भए आफ्नो यकिन पद छान्नुहोस्। शंका लागेमा foreignjob.dofe.gov.np मा प्रत्यक्ष हेर्नुहोस्।',
    },
    {
      q: 'तलब फरक परेमा के गर्ने?',
      a: 'मुद्रा, भुक्तानी अवधि, आधारभूत तलब र भत्ता अलग-अलग जाँच गरी माथिको प्रश्न सूची प्रयोग गरेर लिखित स्पष्टीकरण माग्नुहोस्।',
    },
    {
      q: 'के द्रव्यले सरकारी स्वीकृति वा कानुनी सल्लाह दिन्छ?',
      a: 'होइन। द्रव्य एक स्वतन्त्र निर्णय-सहायता उपकरण हो। अन्तिम श्रम स्वीकृति आधिकारिक DOFE माध्यमबाटै पुष्टि गर्नुहोस्।',
    },
  ],
};

export function FaqSection() {
  const { lang, setLang } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [openIndex, setOpenIndex] = useState(0);

  const items = FAQS[lang] || FAQS.en;
  const verifyTarget = user ? '/cases/create' : '/register?next=%2Fcases%2Fcreate';

  const handleStartNepali = () => {
    setLang('ne');
    navigate(verifyTarget);
  };

  return (
    <section className="bg-[#F7F9FB] py-12">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 space-y-10">
        {/* Privacy Note + FAQ */}
        <div className="grid lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-4 bg-white rounded-2xl border border-[#E1E8ED] p-6 space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0D7A7A]">
              <Lock className="w-4 h-4" />
              <span>{lang === 'ne' ? 'तपाईंका कागजात र गोपनीयता' : 'Your documents and privacy'}</span>
            </div>
            <p className="text-sm text-[#475569] leading-relaxed">
              {lang === 'ne'
                ? 'गृहपृष्ठका तलब, खर्च र जाँचसूचीका विवरण तपाईंको ब्राउजर स्मृतिमा मात्र रहन्छन् र सर्भर वा एआईमा पठाइँदैनन्। निजी केसका कागजात तपाईंको खातामा मात्र सीमित रहन्छन्।'
                : 'Guest amounts, checklist selections, and questions stay in browser memory only and are never sent to analytics or AI. Saved case documents are private to your authenticated account.'}
            </p>
            <Link to="/privacy" className="inline-block text-xs font-semibold text-[#0D7A7A] hover:underline">
              {lang === 'ne' ? 'गोपनीयता नीति पढ्नुहोस् →' : 'Read Privacy Policy →'}
            </Link>
          </div>

          <div className="lg:col-span-8 space-y-2.5">
            <h2 className="text-xl font-bold text-[#0B252E] mb-3">
              {lang === 'ne' ? 'सामान्य प्रश्नहरू' : 'Common Questions'}
            </h2>
            {items.map((item, idx) => {
              const isOpen = openIndex === idx;
              return (
                <div key={item.q} className="bg-white rounded-xl border border-[#E1E8ED] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                    className="w-full min-h-[44px] px-5 py-3.5 text-left flex items-center justify-between gap-4 font-semibold text-sm text-[#0B252E] hover:bg-[#F7F9FB]"
                    aria-expanded={isOpen}
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#64748B] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-sm text-[#475569] leading-relaxed border-t border-[#E1E8ED]/60 pt-3">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Decision-Support Disclaimer + Closing CTA */}
        <div className="space-y-6">
          <div className="rounded-xl border border-[#CBD5E1] bg-white p-4 text-xs sm:text-sm text-[#475569] leading-relaxed">
            {lang === 'ne'
              ? 'द्रव्य कागजात जाँच्न र सरकारी अभिलेखसँग विवरण तुलना गर्न सघाउने स्वतन्त्र माध्यम हो। यसले कानुनी राय दिँदैन वा म्यानपावर कम्पनीलाई प्रमाणित गर्दैन। शुल्क तिर्नुअघि वैदेशिक रोजगार विभागको आधिकारिक माध्यमबाट अन्तिम श्रम स्वीकृति जाँच गर्नुहोस्।'
              : 'Dravya is an independent decision-support tool designed to help you inspect documents and compare official reference records. It does not provide legal opinions or certify recruitment agencies. Always verify final labor approval (Shram Swikriti) through official DOFE channels before paying fees.'}
          </div>

          <div className="bg-[#0B252E] text-white rounded-2xl p-7 sm:p-9 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <h2 className="text-xl sm:text-2xl font-bold">
                {lang === 'ne'
                  ? 'पैसा तिर्नु वा उड्नु अघि आफ्ना कागजात जाँच गर्नुहोस्'
                  : 'Check your documents before you pay or fly'}
              </h2>
              <a
                href="#pre-departure-checklist"
                className="inline-block text-xs text-slate-300 hover:text-white underline"
              >
                {lang === 'ne' ? 'माथिको जाँचसूची र प्रश्नहरू हेर्नुहोस्' : 'Review the 9-point checklist above'}
              </a>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link
                to={verifyTarget}
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D7A7A] hover:bg-[#0b6868] text-white text-sm font-semibold"
              >
                <span>{lang === 'ne' ? 'प्रमाणीकरण सुरु गर्नुहोस्' : 'Start Verification'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              {lang !== 'ne' && (
                <button
                  type="button"
                  onClick={handleStartNepali}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-white/30 bg-white/10 hover:bg-white/20 text-white text-sm font-semibold"
                >
                  नेपालीमा सुरु गर्नुहोस्
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
