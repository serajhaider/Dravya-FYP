import React from 'react';
import { useI18n } from '../context/I18nContext';

export function FeeReview({ risks }) {
  const { lang, t } = useI18n();
  const ne = lang === 'ne';
  const labels = ne
    ? { within: 'थप शुल्क छैन', clarify: 'थप शुल्कबारे सोध्नुहोस्', review: 'रकम वा मुद्रा जाँच्नुहोस्', unsupported: 'प्रमाण अपुग' }
    : { within: 'No extra charge', clarify: 'Clarify additional charge', review: 'Review amount or currency', unsupported: 'Missing evidence' };
  if (!risks?.length) return null;
  return <section className="space-y-3 [overflow-wrap:anywhere]">
    <h2 className="font-bold text-lg text-navy">{ne ? 'भुक्तानी समीक्षा' : 'Payment review'}</h2>
    {risks.map(item => <article key={item.purpose + item.currency}
      className={'space-y-1 rounded-xl border p-4 text-sm ' + (item.status === 'within' ? 'bg-teal-50 border-teal-200' : 'bg-amber-50 border-amber-200')}>
      <h3 className="font-bold">{labels[item.status]} · {t.paymentCategories?.[item.purpose] || item.purpose.replaceAll('_', ' ')}</h3>
      {ne ? <>
        <p>{item.currency} {item.paid} · {item.stated?.replace(/\bOffer /g, 'अफर ').replace(/\bContract /g, 'करार ') || 'लिखित शुल्क उल्लेख छैन।'}</p>
        <p>{item.status === 'unsupported' ? 'लिखित शुल्क विवरण माग्नुहोस्।' : item.status === 'review' ? 'मुद्रा वा रकम नमिलेकाले घटाइएको छैन।' : item.status === 'clarify' ? item.currency + ' ' + item.extra + ' अतिरिक्त रकमको विवरण माग्नुहोस्।' : 'रसिद सुरक्षित राख्नुहोस्।'}</p>
        {!!item.missing_receipts?.length && <p>रसिद माग्नुहोस् · #{item.missing_receipts.join(', #')}</p>}
      </> : <><p>{item.evidence}</p><p>{item.reason}</p>
      <p className="font-medium">{item.action}</p></>}
    </article>)}
  </section>;
}
