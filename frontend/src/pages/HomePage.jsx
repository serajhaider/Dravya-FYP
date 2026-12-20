import React, { useRef, useState } from 'react';
import { HeroSection } from '../components/home/HeroSection';
import { SalaryComparisonSection } from '../components/home/SalaryComparisonSection';
import { DofeSearchSection } from '../components/home/DofeSearchSection';
import { HowItWorksSection } from '../components/home/HowItWorksSection';
import { ExpenseCalculatorSection } from '../components/home/ExpenseCalculatorSection';
import { ChecklistPreviewSection } from '../components/home/ChecklistPreviewSection';
import { FaqSection } from '../components/home/FaqSection';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function HomePage() {
  useDocumentTitle('Home');
  const lotInputRef = useRef(null);
  const [extraQuestions, setExtraQuestions] = useState([]);

  const scrollToAndFocusSearch = () => {
    document.getElementById('dofe-search')?.scrollIntoView({ behavior: 'smooth' });
    setTimeout(() => lotInputRef.current?.focus(), 250);
  };

  const scrollToSection = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleAddSalaryQuestion = (q) => {
    setExtraQuestions((prev) => (prev.includes(q) ? prev : [...prev, q]));
  };

  return (
    <div>
      <HeroSection onCheckDofeClick={scrollToAndFocusSearch} />
      <DofeSearchSection lotInputRef={lotInputRef} />
      <HowItWorksSection
        onFocusSearch={scrollToAndFocusSearch}
        onFocusExpense={() => scrollToSection('expense-calculator')}
        onFocusChecklist={() => scrollToSection('pre-departure-checklist')}
      />
      <SalaryComparisonSection onAddSalaryQuestion={handleAddSalaryQuestion} />
      <ExpenseCalculatorSection />
      <ChecklistPreviewSection
        extraQuestions={extraQuestions}
        onDismissExtra={() => setExtraQuestions([])}
      />
      <FaqSection />
    </div>
  );
}
