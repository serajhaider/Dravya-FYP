import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
  const deadline = new Date(Date.now() + 60000).toISOString();
  return {
    deadline_status: 'valid',
    lot_no: String(number),
    country_name: 'Qatar',
    company_name: `Employer ${number}`,
    recruitment_agency: null,
    job_count: 1,
    jobs: [
      {
        deadline_status: 'valid',
        deadline_at: deadline,
        job_key: `job-${number}`,
        skill_name: 'Waiter',
        salary_text: '1400',
        currency: 'QAR',
      },
    ],
    deadline_at: deadline,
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
  vi.useRealTimers();
  apiRequestMock.mockReset();
  localStorage.clear();
});

describe('DOFE reference pagination', () => {
  it('uses numeric page values, keeps page size, and requests page two once', async () => {
    apiRequestMock.mockImplementation((path) => {
      if (path.startsWith('/references/options')) {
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
      if (path.startsWith('/references/options')) {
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

describe('current DOFE search', () => {
  it('keeps interview schedules separate from available jobs and hides passed times', async () => {
    vi.useFakeTimers();
    const cutoff = Date.now() + 20000;
    const job = { skill_name: 'Clock test', country_name: 'Qatar', company_name: 'Test employer',
      recruitment_agency: 'Test agency', interviews: [{ starts_at: new Date(cutoff).toISOString(), venue: 'Office' }] };
    apiRequestMock.mockImplementation(async path => {
      if (path.startsWith('/references/options')) {
        return { countries: [], roles: [], families: [], interviews_available: true };
      }
      const visible = Date.now() < cutoff && path.includes('quick_filter=interviews');
      return { search_type: 'interviews', page_size: 12, total: Number(visible),
        refresh_at: visible ? new Date(cutoff).toISOString() : null,
        items: visible ? [{ lot_no: '1001', first_seen_at: new Date().toISOString(), jobs: [job] }] : [] };
    });
    await act(async () => { renderReferences(); });
    expect(screen.getByText('Test employer')).toBeInTheDocument();
    expect(screen.getByText(/Application availability unconfirmed/)).toBeInTheDocument();
    expect(screen.queryByText(/View Lot Details/)).toBeNull();
    expect(apiRequestMock.mock.calls.some(([url]) => url === '/references/options?quick_filter=interviews')).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(20000); });
    expect(screen.queryByText('Test employer')).toBeNull();
    expect(screen.getByText(/No upcoming interviews/)).toBeInTheDocument();
  });

  it('distinguishes a filtered miss and clears search terms and dates together', async () => {
    apiRequestMock.mockImplementation(async path => path.startsWith('/references/options')
      ? { countries: [], roles: [], families: [] }
      : { total: 0, page_size: 12, items: [] });
    renderReferences('/references?country=Qatar&quick_filter=closing_today');
    await screen.findByText(/match your filters/);
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await screen.findByText(/Dravya could not confirm/);
    expect(screen.getByLabelText('Country')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'All Valid Lots' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('refreshes an empty page and its suggestions when new evidence arrives', async () => {
    vi.useFakeTimers();
    let available = false;
    apiRequestMock.mockImplementation(async path => path.startsWith('/references/options')
      ? { countries: available ? ['Qatar'] : [], roles: [], families: [] }
      : { total: Number(available), page_size: 12, items: available ? [lot(51)] : [] });
    await act(async () => { renderReferences('/references?quick_filter=valid'); });
    expect(screen.queryByText('Employer 51')).toBeNull();
    available = true;
    await act(async () => { await vi.advanceTimersByTimeAsync(120000); });
    expect(screen.getByText('Employer 51')).toBeInTheDocument();
    fireEvent.focus(screen.getByLabelText('Country'));
    expect(screen.getByRole('option', { name: 'Qatar' })).toBeInTheDocument();
  });

  it('clears expired results, counts and suggestions without a click, then rechecks on focus', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-25T23:59:00+05:45'));
    const midnight = new Date(Date.now() + 60000);
    let calls = 0;
    apiRequestMock.mockImplementation(async (path) => {
      const open = Date.now() < midnight.getTime();
      const refresh_at = open ? midnight.toISOString() : null;
      if (path === '/references/options') {
        return { countries: open ? ['Qatar'] : [], roles: open ? ['Waiter'] : [], families: [], refresh_at };
      }
      calls += 1;
      return { total: open ? 1 : 0, page: 1, page_size: 12, items: open ? [lot(1)] : [], refresh_at,
        recent_fallback: { items: [lot(99)], total: 1 } };
    });
    await act(async () => { renderReferences('/references?quick_filter=valid'); });
    expect(screen.getByRole('button', { name: 'All Valid Lots' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Employer 1')).toBeInTheDocument();
    expect(screen.getByText('1 matching lot')).toBeInTheDocument();
    fireEvent.focus(screen.getByLabelText('Country'));
    expect(screen.getByRole('option', { name: 'Qatar' })).toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
    expect(screen.queryByText('Employer 1')).not.toBeInTheDocument();
    expect(screen.queryByText('Employer 99')).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Qatar' })).not.toBeInTheDocument();
    expect(screen.queryByText('1 matching lot')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Official DOFE portal' })).toHaveAttribute('href', 'https://foreignjob.dofe.gov.np/');
    expect(calls).toBe(2);
    await act(async () => { window.dispatchEvent(new Event('focus')); });
    expect(calls).toBe(3);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Refresh' })); });
    expect(calls).toBe(4);
  });

  it('keeps a quick filter on an exact lot search and normalizes Nepali digits', async () => {
    apiRequestMock.mockImplementation(async (path) => path.endsWith('/options')
      ? { countries: [], roles: [], families: [] } : { items: [], total: 0, page_size: 12 });
    renderReferences('/references?quick_filter=latest');
    await screen.findByText('Refresh');
    fireEvent.change(screen.getByPlaceholderText('Lot Number'), { target: { value: '१२३४' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(apiRequestMock.mock.calls.some(([path]) =>
      path.includes('lot_no=1234') && path.includes('quick_filter=latest'))).toBe(true));
  });
});
