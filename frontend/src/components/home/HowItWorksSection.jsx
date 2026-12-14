import React from 'react';
import { FileCheck2, GitCompare, Upload } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { Reveal } from '../common/MotionPrimitives';

export function HowItWorksSection() {
  const { lang } = useI18n();

  const steps =
    lang === 'ne'
      ? [
          {
            num: '1',
            title: 'कागजात अपलोड गर्नुहोस्',
            desc: 'आफ्नो अफर लेटर र रोजगार करारपत्र (PDF वा फोटो) सुरक्षित निजी केसमा अपलोड गर्नुहोस्।',
            Icon: Upload,
          },
          {
            num: '2',
            title: 'सर्तहरू तुलना गर्नुहोस्',
            desc: 'तलब, पद, कार्यघण्टा, खाना, आवास र उपलब्ध DOFE अभिलेखबीच स्पष्ट तुलना गर्नुहोस्।',
            Icon: GitCompare,
          },
          {
            num: '3',
            title: 'निष्कर्ष समीक्षा गर्नुहोस्',
            desc: 'मिलेको, फरक परेको वा छुटेको विवरण स्रोत पृष्ठसहित हेर्नुहोस् र प्रश्न सोध्नुहोस्।',
            Icon: FileCheck2,
          },
        ]
      : [
          {
            num: '1',
            title: 'Upload documents',
            desc: 'Upload your offer letter and employment contract (PDF or photo) into your private verification case.',
            Icon: Upload,
          },
          {
            num: '2',
            title: 'Compare conditions',
            desc: 'Review extracted salary, job title, hours, food, accommodation, and available DOFE records side by side.',
            Icon: GitCompare,
          },
          {
            num: '3',
            title: 'Review findings',
            desc: 'Inspect clear matches, differences, and missing fields with source page citations before deciding.',
            Icon: FileCheck2,
          },
        ];

  return (
    <section id="how-it-works" className="bg-[#F7F9FB] bg-dot-grid border-b border-[#E1E8ED] py-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="mb-8 space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#087F83]">
              {lang === 'ne' ? 'प्रमाणीकरण प्रक्रिया' : 'Verification Process'}
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#10263A]">
              {lang === 'ne' ? 'तीन सरल चरणमा जाँच गर्नुहोस्' : 'Three Simple Steps'}
            </h2>
          </div>
        </Reveal>

        <div className="grid md:grid-cols-3 gap-5">
          {steps.map(({ num, title, desc, Icon }, idx) => (
            <Reveal key={title} delay={idx * 90}>
              <div className="card-interactive relative bg-white rounded-2xl border border-[#E1E8ED] p-6 space-y-3 h-full">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-[#EAF7F4] text-[#087F83] flex items-center justify-center shadow-inner">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="w-7 h-7 rounded-full bg-[#10263A] text-white text-xs font-bold flex items-center justify-center">
                    {num}
                  </span>
                </div>
                <h3 className="text-base font-bold text-[#10263A]">{title}</h3>
                <p className="text-sm text-[#64748B] leading-relaxed">{desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
