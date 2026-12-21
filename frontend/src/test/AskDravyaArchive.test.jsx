import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AskDravyaPage } from '../pages/AskDravyaPage';

const { apiRequestMock } = vi.hoisted(() => ({ apiRequestMock: vi.fn() }));

vi.mock('../api/client', () => ({
  apiRequest: apiRequestMock,
  getCsrfToken: vi.fn(),
}));
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: null, setUser: vi.fn() }),
}));
vi.mock('../context/I18nContext', () => ({
  useI18n: () => ({ lang: 'en' }),
}));

function renderArchive() {
  return render(
    <MemoryRouter initialEntries={['/ai?archive=expired']}>
      <AskDravyaPage />
    </MemoryRouter>,
  );
}

describe('Ask Dravya expired archive', () => {
  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: vi.fn(),
    });
    apiRequestMock.mockReset();
    apiRequestMock.mockImplementation((path) => {
      if (path.startsWith('/ai/dofe-archive')) {
        return Promise.resolve({ items: [], total: 0, page: 1, page_size: 12 });
      }
      if (path === '/ai/status') return Promise.resolve({ configured: true });
      if (path === '/ai/conversations' || path === '/cases') return Promise.resolve([]);
      return Promise.reject(new Error(`Unexpected request: ${path}`));
    });
  });

  afterEach(() => {
    delete HTMLElement.prototype.scrollIntoView;
  });

  it('shows an empty archive result after a retry succeeds', async () => {
    let attempts = 0;
    apiRequestMock.mockImplementation((path) => {
      if (path.startsWith('/ai/dofe-archive')) {
        attempts += 1;
        return attempts === 1
          ? Promise.reject(new Error('Archive temporarily unavailable'))
          : Promise.resolve({ items: [], total: 0, page: 1, page_size: 12 });
      }
      if (path === '/ai/status') return Promise.resolve({ configured: true });
      if (path === '/ai/conversations' || path === '/cases') return Promise.resolve([]);
      return Promise.reject(new Error(`Unexpected request: ${path}`));
    });

    renderArchive();
    expect(await screen.findByRole('alert')).toHaveTextContent('Archive temporarily unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => {
      expect(screen.getByText('0 lots have confirmed expired deadlines. Unknown or conflicting dates are excluded.')).toBeInTheDocument();
    });
    expect(attempts).toBe(2);
  });
});
