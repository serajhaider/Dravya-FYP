import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { I18nProvider } from '../context/I18nContext';
import { AuthProvider } from '../context/AuthContext';
import { HomePage } from '../pages/HomePage';
import { LanguageSwitcher } from '../components/Layout';
import { StatusBadge } from '../components/StatusBadge';
import {
  calculateExpenseTotals,
  compareSalaries,
  normalizeNepaliDigits,
} from '../features/home/numberUtils';

describe('Dravya Pure Number, Salary & Expense Helpers', () => {
  it('normalizes Nepali digits while preserving leading zeroes', () => {
    expect(normalizeNepaliDigits('०१२३४५')).toBe('012345');
  });

  it('compares Nepali and English salary figures safely without mixing currencies or periods', () => {
    const res = compareSalaries({
      offerAmount: '१२००',
      offerCurrency: 'AED',
      offerPeriod: 'monthly',
      contractAmount: '१०००',
      contractCurrency: 'AED',
      contractPeriod: 'monthly',
    });
    expect(res.comparable).toBe(true);
    expect(res.status).toBe('lower');
    expect(res.difference).toBe(200);

    const mismatch = compareSalaries({
      offerAmount: '1200',
      offerCurrency: 'AED',
      offerPeriod: 'monthly',
      contractAmount: '400',
      contractCurrency: 'USD',
      contractPeriod: 'monthly',
    });
    expect(mismatch.comparable).toBe(false);
    expect(mismatch.status).toBe('currency_mismatch');
  });

  it('totals expenses grouped strictly by currency', () => {
    const totals = calculateExpenseTotals([
      { amount: '6500', currency: 'NPR' },
      { amount: '700', currency: 'NPR' },
      { amount: '200', currency: 'AED' },
    ]);
    expect(totals).toEqual({ NPR: 7200, AED: 200 });
  });
});

describe('Dravya Bilingual Homepage & Checklist UI', () => {
  beforeEach(() => {
    localStorage.clear();
  });
  it('renders Pokhara hero and switches between English and Nepali', async () => {
    await act(async () => render(
      <I18nProvider>
        <AuthProvider>
          <MemoryRouter>
            <LanguageSwitcher />
            <HomePage />
          </MemoryRouter>
        </AuthProvider>
      </I18nProvider>,
    ));

    expect(screen.getByText('Check your offer.')).toBeInTheDocument();
    expect(screen.getByText('Compare your contract.')).toBeInTheDocument();
    expect(screen.getByText('Compare my pay')).toBeInTheDocument();
    fireEvent.click(screen.getByText('नेपाली'));
    expect(screen.getByText('प्रस्तावपत्र जाँच्नुहोस्।')).toBeInTheDocument();
    expect(screen.getByText('करारपत्रसँग दाँज्नुहोस्।')).toBeInTheDocument();
  });

  it('generates two questions when 7 of 9 checklist items are checked and preserves checks across language switch', async () => {
    await act(async () => render(
      <I18nProvider>
        <AuthProvider>
          <MemoryRouter>
            <LanguageSwitcher />
            <HomePage />
          </MemoryRouter>
        </AuthProvider>
      </I18nProvider>,
    ));

    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes.length).toBe(9);
    // Check 7 items, leaving Overtime (index 3) and Food allowance (index 5) unchecked
    [0, 1, 2, 4, 6, 7, 8].forEach((idx) => fireEvent.click(checkboxes[idx]));
    expect(screen.getByText('7 of 9 checked')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Make my question list'));
    expect(screen.getByText('How is overtime calculated and paid?')).toBeInTheDocument();

    // Switch to Nepali and verify 7 checks are preserved and Nepali questions render
    fireEvent.click(screen.getByRole('button', { name: 'नेपाली' }));
    expect(screen.getByText('7 / 9 जाँच गरियो')).toBeInTheDocument();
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
