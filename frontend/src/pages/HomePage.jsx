import React, { useState } from 'react';
import { HeroSection } from '../components/home/HeroSection';
import { HomeAiSection } from '../components/home/HomeAiSection';
import { HowItWorksSection } from '../components/home/HowItWorksSection';
import { PrivacySafetySection } from '../components/home/PrivacySafetySection';
import { ChecklistPreviewSection } from '../components/home/ChecklistPreviewSection';
import { FaqSection } from '../components/home/FaqSection';
import { FloatingAiAssistant } from '../components/ai/FloatingAiAssistant';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function HomePage() {
  useDocumentTitle('Home');
  const [aiOpen, setAiOpen] = useState(false);

  return (
    <div>
      <HeroSection />
      <HomeAiSection onOpenAi={() => setAiOpen(true)} />
      <HowItWorksSection />
      <PrivacySafetySection />
      <ChecklistPreviewSection />
      <FaqSection />
      <FloatingAiAssistant open={aiOpen} onOpenChange={setAiOpen} />
    </div>
  );
}
