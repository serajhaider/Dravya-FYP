import React from 'react';
import { HeroSection } from '../components/home/HeroSection';
import { HowItWorksSection } from '../components/home/HowItWorksSection';
import { PrivacySafetySection } from '../components/home/PrivacySafetySection';
import { ChecklistPreviewSection } from '../components/home/ChecklistPreviewSection';
import { FaqSection } from '../components/home/FaqSection';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function HomePage() {
  useDocumentTitle('Home');

  return (
    <div>
      <HeroSection />
      <HowItWorksSection />
      <PrivacySafetySection />
      <ChecklistPreviewSection />
      <FaqSection />
    </div>
  );
}
