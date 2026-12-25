import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DofeResultList } from '../components/ai/DofeResultList';

function renderList(search) {
  return render(
    <MemoryRouter>
      <DofeResultList search={search} lang="en" />
    </MemoryRouter>,
  );
}

describe('Ask Dravya DOFE result cards', () => {
  it('renders safe readable lot fields and filtered navigation actions', () => {
    renderList({
      type: 'dofe_search',
      search_type: 'valid',
      total: 1,
      items: [{
        lot_no: '351724',
        country_name: 'Oman',
        company_name: 'HIGH TOWER &amp;amp; INVESTMENT',
        deadline_status: 'valid',
        deadline_at: new Date(Date.now() + 60000).toISOString(),
        jobs: [{ deadline_status: 'valid', deadline_at: new Date(Date.now() + 60000).toISOString(), skill_name: 'Electrician', salary_text: '1200', currency: 'OMR' }],
      }],
      actions: [{ label: 'View all results', href: '/references?quick_filter=valid&country=Oman&skill=electrician' }],
      status_note: 'Current official recruitment status is not verified.',
    });

    expect(screen.getByText('HIGH TOWER & INVESTMENT')).toBeInTheDocument();
    expect(screen.getByText(/Lot #351724/)).toBeInTheDocument();
    expect(screen.getByText(/1200 OMR/)).toBeInTheDocument();
    expect(screen.getByText('Current official recruitment status is not verified.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View all results' })).toHaveAttribute(
      'href',
      '/references?quick_filter=valid&country=Oman&skill=electrician',
    );
  });

  it('keeps expired lot detail inside the authenticated archive', () => {
    renderList({
      type: 'dofe_search',
      search_type: 'expired',
      total: 1,
      items: [{
        lot_no: '12345',
        country_name: 'Qatar',
        company_name: 'Example employer',
        deadline_at: '2026-12-19T23:59:59+05:45',
        jobs: [{ skill_name: 'Helper' }],
      }],
      actions: [],
    });

    expect(screen.getByText('Expired')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View Details' })).toHaveAttribute(
      'href',
      '/ai?archive=expired&lot_no=12345',
    );
  });
});
