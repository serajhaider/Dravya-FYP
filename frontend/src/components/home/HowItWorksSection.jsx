import React from 'react';
import { FileCheck2, GitCompare, Upload } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';

export function HowItWorksSection() {
  const { lang } = useI18n();

  const steps =
    lang === 'ne'
      ? [
          {
            title: '१. कागजात अपलोड गर्नुहोस्',
            desc: 'आफ्नो अफर लेटर र रोजगार करारपत्र (PDF वा फोटो) सुरक्षित निजी केसमा अपलोड गर्नुहोस्।',
            Icon: Upload,
          },
          {
            title: '२. सर्तहरू तुलना गर्नुहोस्',
            desc: 'तलब, पद, कार्यघण्टा, खाना, आवास र उपलब्ध DOFE अभिलेखबीच स्पष्ट तुलना गर्नुहोस्।',
            Icon: GitCompare,
          },
          {
            title: '३. निष्कर्ष समीक्षा गर्नुहोस्',
            desc: 'मिलेको, फरक परेको वा छुटेको विवरण स्रोत पृष्ठसहित हेर्नुहोस् र प्रश्न सोध्नुहोस्।',
            Icon: FileCheck2,
          },
        ]
      : [
          {
            title: '1. Upload documents',
            desc: 'Upload your offer letter and employment contract (PDF or photo) into your private verification case.',
            Icon: Upload,
          },
          {
            title: '2. Compare conditions',
            desc: 'Review extracted salary, job title, hours, food, accommodation, and available DOFE records side by side.',
            Icon: GitCompare,
          },
          {
            title: '3. Review findings',
            desc: 'Inspect clear matches, differences, and missing fields with source page citations before deciding.',
            Icon: FileCheck2,
          },
        ];

  return (
    <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-6">
        <h2 className="text-xl sm:text-2xl font-bold text-[#10263A]">
          {lang === 'ne' ? 'तीन सरल चरणमा जाँच गर्नुहोस्' : 'Three Simple Steps'}
        </h2>
      </div>

      <div className="grid md:grid-cols-3 gap-5">
        {steps.map(({ title, desc, Icon }) => (
          <div
            key={title}
            className="bg-white rounded-2xl border border-[#E1E8ED] p-6 space-y-3"
          >
            <div className="w-10 h-10 rounded-xl bg-[#EAF7F4] text-[#087F83] flex items-center justify-center">
              <Icon className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-[#10263A]">{title}</h3>
            <p className="text-sm text-[#475569] leading-relaxed">{desc}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
