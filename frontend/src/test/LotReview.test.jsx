import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LotReview, SourceNote } from '../components/LotReview';
import { apiRequest } from '../api/client';
import en from '../i18n/locales/en.json';

let lang = 'en';
vi.mock('../api/client', () => ({ apiRequest: vi.fn() }));
vi.mock('../context/I18nContext', () => ({ useI18n: () => ({ t: en, lang }) }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  lang = 'en';
});

const role = {
  job_key: 'one',
  lot_no: '123456',
  skill_name: 'Driver',
  conflicts: [],
  retrieved_at: '2023-01-02',
};
const info = {
  status: 'ok',
  lot_no: role.lot_no,
  sources: [{ document_id: 1, hits: [], corrected: null }],
  jobs: [role],
  suggested: 'one',
  preview: [{ field: 'salary', reference: '100', outcome: 'match' }],
};
const panel = (id) => (
  <MemoryRouter>
    <LotReview caseId={id} />
  </MemoryRouter>
);

it('only links a provisional role after confirmation', async () => {
  apiRequest.mockResolvedValue(info);
  render(panel(1));
  await screen.findByText(/Provisional comparison/);
  expect(apiRequest).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText('Confirm DOFE Reference'));
  await waitFor(() => expect(apiRequest).toHaveBeenCalledTimes(3));
  const [path, request] = apiRequest.mock.calls[1];
  expect(path).toBe('/cases/1/reference');
  expect(JSON.parse(request.body)).toEqual({ lot_no: role.lot_no, job_key: 'one', previous_job_key: null });
});

it('requires a choice among plausible roles', async () => {
  apiRequest.mockResolvedValue({
    ...info,
    suggested: null,
    preview: null,
    jobs: [role, { ...role, job_key: 'two', skill_name: 'Painter' }],
  });
  render(panel(2));
  const painter = await screen.findByText(/Painter/);
  expect(screen.queryByText('Confirm DOFE Reference')).toBeNull();
  fireEvent.click(painter);
  expect(screen.getByText('Confirm DOFE Reference')).toBeTruthy();
  expect(apiRequest).toHaveBeenCalledTimes(1);
});

it('ignores stale lookup responses when navigating between cases', async () => {
  let finish;
  apiRequest
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    )
    .mockResolvedValue({ ...info, lot_no: '223344' });
  const view = render(panel(1));
  view.rerender(panel(2));
  await screen.findByText(/#223344/);
  await act(async () => finish(info));
  expect(screen.queryByText(/#123456/)).toBeNull();
  expect(apiRequest.mock.calls[0][1].signal.aborted).toBe(true);
});

it('explains a pending comparison in Nepali', () => {
  lang = 'ne';
  render(<SourceNote data={{ mode: 'offer_only' }} />);
  expect(screen.getByRole('status').textContent).toContain('करारपत्र');
});
