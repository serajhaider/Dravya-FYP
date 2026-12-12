import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../context/I18nContext';
import { AuthProvider } from '../context/AuthContext';
import { HomePage } from '../pages/HomePage';
import { LanguageSwitcher } from '../components/Layout';
import { StatusBadge } from '../components/StatusBadge';

describe('Dravya Bilingual & Accessibility UI', () => {
  it('renders homepage hero and switches between English and Nepali', () => {
    render(
      <I18nProvider>
        <AuthProvider>
          <MemoryRouter>
            <LanguageSwitcher />
            <HomePage />
          </MemoryRouter>
        </AuthProvider>
      </I18nProvider>,
    );

    expect(screen.getByText('Understand Your Offer. Know Your Contract.')).toBeInTheDocument();
    fireEvent.click(screen.getByText('नेपाली'));
    expect(screen.getByText('अफर लेटर बुझ्नुहोस्। करारपत्र जाँच गर्नुहोस्।')).toBeInTheDocument();
  });

  it('renders comparison status badge with explicit text label', () => {
    render(
      <I18nProvider>
        <StatusBadge status="difference" />
      </I18nProvider>,
    );
    expect(screen.getByText(/Difference|फरक देखियो/)).toBeInTheDocument();
  });
});
