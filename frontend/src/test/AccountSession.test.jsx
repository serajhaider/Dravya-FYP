import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppLayout } from '../components/Layout';
import { I18nProvider } from '../context/I18nContext';
import { SettingsPage } from '../pages/SettingsPage';

const { logout } = vi.hoisted(() => ({ logout: vi.fn() }));
vi.mock('../api/client', () => ({ apiRequest: async () => [] }));
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 1, full_name: 'Test', has_google_identity: true },
    logout,
  }),
}));

describe('Account Session', () => {
  it('keeps logout out of navigation and profile forms, cancels and confirms', async () => {
    render(
      <I18nProvider>
        <MemoryRouter initialEntries={['/settings']}>
          <Routes>
            <Route element={<AppLayout />}>
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
            <Route path="/login" element={<h1>Sign in again</h1>} />
          </Routes>
        </MemoryRouter>
      </I18nProvider>,
    );
    const open = await screen.findByRole('button', { name: 'Sign Out' });
    expect(open.closest('form, aside')).toBeNull();
    const dialog = document.querySelector('dialog');
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => dialog.removeAttribute('open');
    fireEvent.click(open);
    expect(screen.getByRole('dialog', { name: 'Sign out of Dravya?' })).toBeVisible();
    fireEvent.click(within(dialog).getByText('Cancel'));
    expect(logout).not.toHaveBeenCalled();
    expect(dialog).not.toHaveAttribute('open');
    fireEvent.click(open);
    logout.mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(within(dialog).getByText('Sign Out'));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Could not safely sign out');
    fireEvent.click(within(dialog).getByText('Sign Out'));
    expect(await screen.findByText('Sign in again')).toBeInTheDocument();
    expect(logout).toHaveBeenCalledTimes(2);
  });
});
