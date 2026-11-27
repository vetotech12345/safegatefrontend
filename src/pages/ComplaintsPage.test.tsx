import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { ComplaintsPage } from './ComplaintsPage';
import { accessDenied, pageOf, pending, renderPage, serverError, signInAsAdmin, spyGet } from '../test/render';

describe('ComplaintsPage', () => {
  beforeEach(signInAsAdmin);

  it('shows a spinner while complaints load', () => {
    spyGet().mockReturnValue(pending());
    renderPage(<ComplaintsPage />);
    expect(screen.getByText('Loading…')).toBeInTheDocument();
  });

  it('lists complaints, filters by status and opens one', async () => {
    const user = userEvent.setup();
    renderPage(<ComplaintsPage />);

    expect(await screen.findByText('Lift stuck on floor 12')).toBeInTheDocument();
    expect(screen.getByText('Water leakage in bathroom ceiling')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Resolved' }));
    await waitFor(() => expect(screen.queryByText('Lift stuck on floor 12')).not.toBeInTheDocument());
    expect(screen.getByText('Unknown car in my parking slot')).toBeInTheDocument();

    await user.click(screen.getByText('Unknown car in my parking slot'));
    const drawer = await screen.findByRole('dialog');
    expect(await within(drawer).findByText('A white sedan has been parked in slot A-802 for two days.')).toBeInTheDocument();
  });

  it('shows the empty state when there are no complaints', async () => {
    spyGet().mockResolvedValue(pageOf([]));
    renderPage(<ComplaintsPage />);
    expect(await screen.findByText('No complaints here')).toBeInTheDocument();
  });

  it('shows the error with a retry button after the app retries a server error twice', async () => {
    const get = spyGet().mockRejectedValue(serverError);
    renderPage(<ComplaintsPage />);
    expect(await screen.findByText("Couldn't load this")).toBeInTheDocument();
    expect(screen.getByText('The server had a problem.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(get).toHaveBeenCalledTimes(3);
  });

  it('shows the access-denied message and does not retry a 403', async () => {
    const get = spyGet().mockRejectedValue(accessDenied);
    renderPage(<ComplaintsPage />);
    expect(await screen.findByText('You do not have permission to do this.')).toBeInTheDocument();
    expect(get).toHaveBeenCalledTimes(1);
  });
});
