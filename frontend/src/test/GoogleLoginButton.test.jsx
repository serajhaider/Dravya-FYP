import React from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GoogleLoginButton } from '../components/auth/GoogleLoginButton';
import { I18nProvider } from '../context/I18nContext';

vi.mock('../api/client', () => ({
  apiRequest: async () => ({ enabled: true, client_id: 'test' }),
}));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({}) }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function mountGoogle({ inlineHeight = 40, frameHeight = 0 } = {}) {
  let measure;
  vi.stubGlobal('devicePixelRatio', 3);
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback) {
      measure = (width, pixels) => act(() => callback([{
        contentRect: { width },
        devicePixelContentBoxSize: pixels === undefined ? undefined : [{ inlineSize: pixels }],
      }]));
    }
    observe() {}
    disconnect() {}
  });
  const renderButton = vi.fn(host => {
    const button = document.createElement('div');
    button.role = 'button';
    button.tabIndex = 0;
    Object.defineProperty(button, 'offsetWidth', { value: 374 });
    Object.defineProperty(button, 'offsetHeight', { value: inlineHeight });
    const frame = document.createElement('iframe');
    frame.src = 'https://accounts.google.com/gsi/button';
    Object.defineProperty(frame, 'offsetHeight', { value: frameHeight });
    const wrapper = document.createElement('div');
    const overlay = document.createElement('div');
    overlay.tabIndex = 0;
    wrapper.append(frame, overlay);
    host.append(button, wrapper);
  });
  vi.stubGlobal('google', { accounts: { id: { initialize: vi.fn(), renderButton } } });
  await act(async () => {
    render(<I18nProvider><MemoryRouter><GoogleLoginButton /></MemoryRouter></I18nProvider>);
  });
  const host = document.querySelector('.auth-google-host');
  return { host, measure, renderButton };
}

describe('Responsive Google sign-in', () => {
  it('keeps the usable Google button when device emulation crops the frame', async () => {
    const { host, measure, renderButton } = await mountGoogle();
    measure(0, 0);
    expect(renderButton).not.toHaveBeenCalled();
    measure(374, 374);
    expect(host.querySelector('[role="button"]')).toBeInTheDocument();
    expect(host.querySelector('iframe')).toBeNull();
    expect(host.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
    expect(renderButton.mock.calls[0][1].width).toBe(374);
    measure(374, 374);
    expect(renderButton).toHaveBeenCalledTimes(1);
    measure(374, 1122);
    expect(host.querySelector('iframe')).toBeInTheDocument();
    measure(490, 1470);
    expect(renderButton.mock.calls.at(-1)[1].width).toBe(400);
    measure(254, 762);
    expect(renderButton.mock.calls.at(-1)[1].width).toBe(254);
    expect(host.querySelectorAll('iframe')).toHaveLength(1);
  });

  it.each([
    ['missing physical pixel measurement', undefined, {}],
    ['normal subpixel rounding', 1121, {}],
    ['no visible inline button', 374, { inlineHeight: 0 }],
    ['already visible frame', 374, { frameHeight: 44 }],
  ])('preserves the Google frame with %s', async (_, pixels, options) => {
    const { host, measure } = await mountGoogle(options);
    measure(374, pixels);
    expect(host.querySelector('iframe')).toBeInTheDocument();
  });
});
