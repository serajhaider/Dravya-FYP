import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { CaseAccess } from '../components/CaseAccess';
import { apiRequest } from '../api/client';

vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 1 } }) }));
vi.mock('../context/I18nContext', () => ({ useI18n: () => ({ lang: 'en' }) }));
vi.mock('../api/client', () => ({ apiRequest: vi.fn() }));

const open = () => render(
  <MemoryRouter initialEntries={['/cases/2/documents']}>
    <Routes>
      <Route element={<CaseAccess />}>
        <Route path="/cases/:caseId/documents" element={<button>Upload private file</button>} />
      </Route>
    </Routes>
  </MemoryRouter>,
);

describe('Private routes', () => {
  it.each([403, 404])('hides forms before and after a %s', async status => {
    apiRequest.mockRejectedValueOnce({ status });
    open();
    expect(screen.queryByRole('button')).toBeNull();
    expect(await screen.findByText('Case unavailable')).toBeVisible();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/cases');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('waits for successful retry before mounting the document form', async () => {
    apiRequest.mockRejectedValueOnce({ status: 503 }).mockResolvedValueOnce({ id: 2 });
    open();
    fireEvent.click(await screen.findByText('Retry'));
    expect(await screen.findByText('Upload private file')).toBeVisible();
  });
});
