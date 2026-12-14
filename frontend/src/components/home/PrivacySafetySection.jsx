import React from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { Reveal } from '../common/MotionPrimitives';

export function PrivacySafetySection() {
  const { lang } = useI18n();

  return (
    <section className="bg-white border-b border-[#E1E8ED] py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="bg-[#EAF7F4]/70 bg-topo-lines rounded-2xl border border-[#087F83]/20 p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#087F83]">
                <Lock className="w-4 h-4" />
                <span>{lang === 'ne' ? 'कागजात सुरक्षा र गोपनीयता' : 'Document Safety & Data Privacy'}</span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-[#10263A]">
                {lang === 'ne'
                  ? 'तपाईंका कागजातहरू निजी र सुरक्षित रहन्छन्'
                  : 'Your uploaded documents remain private to your account'}
              </h2>
              <p className="text-sm text-[#475569] leading-relaxed">
                {lang === 'ne'
                  ? 'अपलोड गरिएका अफर लेटर र करारपत्र सार्वजनिक वेब फोल्डर बाहिर सुरक्षित भण्डारण गरिन्छन्। तपाईंको अनुमति र लगइन बिना कसैले पनि तपाईंका कागजात वा केस विवरण हेर्न सक्दैन।'
                  : 'Offer letters and contracts are stored outside the public web root and linked strictly to your authenticated account. No one else can view your uploaded files or case findings.'}
              </p>
            </div>
            <div className="inline-flex items-center gap-2.5 px-4 py-3 rounded-xl bg-white border border-[#E1E8ED] shadow-sm text-xs font-semibold text-[#10263A] shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#087F83]" />
              <span>{lang === 'ne' ? 'व्यक्तिगत पहुँच नियन्त्रण' : 'Role-Protected Private Storage'}</span>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
