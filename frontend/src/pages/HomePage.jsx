import React from 'react';
import { HeroSection } from '../components/home/HeroSection';
import { TrustValueSection } from '../components/home/TrustValueSection';
import { HowItWorksSection } from '../components/home/HowItWorksSection';
import { FeatureCards } from '../components/home/FeatureCards';
import { SampleDiscrepancySection } from '../components/home/SampleDiscrepancySection';
import { AudienceSection } from '../components/home/AudienceSection';
import { AiAssistantPreviewSection } from '../components/home/AiAssistantPreviewSection';
import { DofeSearchPreviewSection } from '../components/home/DofeSearchPreviewSection';
import { TrustStatementSection } from '../components/home/TrustStatementSection';
import { FaqSection } from '../components/home/FaqSection';

export function HomePage() {
  return (
    <div>
      <HeroSection />
      <TrustValueSection />
      <HowItWorksSection />
      <FeatureCards />
      <SampleDiscrepancySection />
      <AudienceSection />
      <AiAssistantPreviewSection />
      <DofeSearchPreviewSection />
      <TrustStatementSection />
      <FaqSection />
    </div>
  );
}
