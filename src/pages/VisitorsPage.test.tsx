import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { VisitorsPage } from './VisitorsPage';
import { accessDenied, pageOf, pending, renderPage, serverError, signInAsAdmin, spyGet } from '../test/render';

const bodyRows = () => screen.getAllByRole('row').slice(1);

describe('VisitorsPage', () => {
  beforeEach(signInAsAdmin);

  it('shows a spinner while the gate log loads', () => {
    spyGet().mockReturnValue(pending());
    renderPage(<VisitorsPage />);
    expect(screen.getByText('Loading…')).toBeInTheDocument();
  });

  it('pages the gate log, narrows it to visitors inside and opens one', async () => {
    const user = userEvent.setup();
    renderPage(<VisitorsPage />);

    expect(await screen.findByText(/^1–20 of \d+$/)).toBeInTheDocument();
    expect(bodyRows()).toHaveLength(20);

    await user.click(screen.getByRole('tab', { name: 'Inside now' }));
    await waitFor(() => expect(bodyRows().length).toBeLessThan(20));
    for (const row of bodyRows()) expect(within(row).getByText('Inside')).toBeInTheDocument();

    await user.click(bodyRows()[0]);
    const drawer = screen.getByRole('dialog');
    expect(within(drawer).getByText('Pass code')).toBeInTheDocument();
    expect(within(drawer).getByRole('heading', { name: 'History' })).toBeInTheDocument();
  });

  it('shows the empty state when no visitors match', async () => {
    spyGet().mockResolvedValue(pageOf([]));
    renderPage(<VisitorsPage />);
    expect(await screen.findByText('No visitors here')).toBeInTheDocument();
  });

  it('shows the error with a retry button after the app retries a server error twice', async () => {
    const get = spyGet().mockRejectedValue(serverError);
    renderPage(<VisitorsPage />);
    expect(await screen.findByText("Couldn't load this")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(get).toHaveBeenCalledTimes(3);
  });

  it('shows the access-denied message and does not retry a 403', async () => {
    const get = spyGet().mockRejectedValue(accessDenied);
    renderPage(<VisitorsPage />);
    expect(await screen.findByText('You do not have permission to do this.')).toBeInTheDocument();
    expect(get).toHaveBeenCalledTimes(1);
  });
});
