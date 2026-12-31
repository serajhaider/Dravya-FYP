import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { InterviewCard, useInterviewDialog } from '../features/dofe/InterviewCard';

function Results({ lots }) {
  const { open, dialog } = useInterviewDialog(lots, 'en');
  return <>
    {lots.map(lot => <InterviewCard key={lot.lot_no} lot={lot} lang="en" onOpen={open} />)}
    {dialog}
  </>;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('refreshes a selected role in place and shows a notice when its lot leaves the results', () => {
  // jsdom has no top layer. Focus trapping and native Escape are checked in Chrome.
  const proto = HTMLDialogElement.prototype;
  const saved = Object.getOwnPropertyDescriptors(proto);
  proto.showModal = function () { this.open = true; };
  proto.close = function () { this.open = false; };
  vi.stubGlobal('scrollTo', vi.fn());
  try {
    const start = Date.now() + 60000;
    const job = (name, offset, venue) => ({
      skill_name: name, company_name: 'A &amp; B', country_name: 'UAE', recruitment_agency: 'C',
      interviews: [{ starts_at: new Date(start + offset).toISOString(), venue }],
    });
    const lot = { lot_no: '7', first_seen_at: new Date().toISOString(), jobs: [
      job('Cook', 0, 'First'), job('Painter', 5000, '&lt;img src=x&gt;'),
    ] };
    const view = render(<Results lots={[lot]} />);
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByText('First')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show More' }));
    const panel = within(screen.getByRole('dialog'));
    expect(panel.getByText('<img src=x>')).toBeInTheDocument();
    expect(panel.queryByRole('img')).toBeNull();
    const select = panel.getByRole('combobox');
    const choice = panel.getByRole('option', { name: 'Painter' }).value;
    fireEvent.change(select, { target: { value: choice } });
    expect(panel.queryByText('First')).toBeNull();
    view.rerender(<Results lots={[{ ...lot, jobs: [lot.jobs[0], job('Painter', 6000, 'Updated')] }]} />);
    expect(select.value).toBe(choice);
    expect(panel.getByText('Updated')).toBeInTheDocument();
    view.rerender(<Results lots={[]} />);
    expect(panel.getByRole('status')).toHaveTextContent('no longer');
    fireEvent.click(panel.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('');
  } finally {
    for (const name of ['showModal', 'close']) {
      if (saved[name]) Object.defineProperty(proto, name, saved[name]);
      else delete proto[name];
    }
  }
});
