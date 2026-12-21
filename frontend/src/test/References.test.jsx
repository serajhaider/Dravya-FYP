import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useSearchParams } from 'react-router-dom';
import { I18nProvider } from '../context/I18nContext';
import { ReferencesPage } from '../pages/ReferencesPage';

const { apiRequestMock } = vi.hoisted(() => ({ apiRequestMock: vi.fn() }));

vi.mock('../api/client', () => ({ apiRequest: apiRequestMock }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));

function PageParam() {
  const [params] = useSearchParams();
  return <output data-testid="page-param">{params.get('page') || '1'}</output>;
}

function lot(number) {
  return {
    lot_no: String(number),
    country_name: 'Qatar',
    company_name: `Employer ${number}`,
    recruitment_agency: null,
    job_count: 1,
    jobs: [
      {
        job_key: `job-${number}`,
        skill_name: 'Waiter',
        salary_text: '1400',
        currency: 'QAR',
      },
    ],
    deadline_at: '2026-12-21T09:00:00+05:45',
    retrieved_at: null,
  };
}

function renderReferences(initialEntry = '/references') {
  return render(
    <I18nProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route
            path="/references"
            element={
              <>
                <ReferencesPage />
                <PageParam />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </I18nProvider>,
  );
}

afterEach(() => {
  apiRequestMock.mockReset();
  localStorage.clear();
});

describe('DOFE reference pagination', () => {
  it('uses numeric page values, keeps page size, and requests page two once', async () => {
    apiRequestMock.mockImplementation((path) => {
      if (path === '/references/options') {
        return Promise.resolve({ countries: [], roles: [], families: [] });
      }
      const params = new URLSearchParams(path.split('?')[1]);
      const page = Number(params.get('page'));
      return Promise.resolve({
        db_available: true,
        items: Array.from({ length: page === 3 ? 1 : 12 }, (_, index) => lot((page - 1) * 12 + index + 1)),
        total: 25,
        page,
        page_size: 12,
        eligibility: { notice: 'Deadline-based results.' },
      });
    });

    renderReferences('/references?country=Qatar&skill=electrician&quick_filter=closing_tomorrow');
    await screen.findByText('Page 1 of 3');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(screen.getByTestId('page-param')).toHaveTextContent('2'));
    await screen.findByText('Page 2 of 3');

    const searchCalls = apiRequestMock.mock.calls
      .map(([path]) => path)
      .filter((path) => path.startsWith('/references?'));
    const pageTwoCalls = searchCalls.filter((path) => new URLSearchParams(path.split('?')[1]).get('page') === '2');
    expect(pageTwoCalls).toHaveLength(1);
    const pageTwoParams = new URLSearchParams(pageTwoCalls[0].split('?')[1]);
    expect(pageTwoParams.get('page_size')).toBe('12');
    expect(pageTwoParams.get('country')).toBe('Qatar');
    expect(pageTwoParams.get('skill')).toBe('electrician');
    expect(pageTwoParams.get('quick_filter')).toBe('closing_tomorrow');
    expect(apiRequestMock.mock.calls.filter(([path]) => path === '/references/options')).toHaveLength(2);
  });

  it('shows a retryable error instead of also presenting a no-results state', async () => {
    apiRequestMock.mockImplementation((path) => {
      if (path === '/references/options') {
        return Promise.resolve({ countries: [], roles: [], families: [] });
      }
      return Promise.reject(new Error('Reference search failed.'));
    });

    renderReferences();
    expect(await screen.findByText('Reference search failed.')).toBeInTheDocument();
    expect(screen.queryByText('No matching open lots found.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
