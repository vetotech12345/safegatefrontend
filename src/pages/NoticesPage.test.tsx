import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { NoticesPage } from './NoticesPage';
import { accessDenied, pageOf, pending, renderPage, serverError, signInAsAdmin, spyGet } from '../test/render';

const noticeCard = (title: string) => {
  const card = screen.getByRole('heading', { name: title }).closest('article');
  if (!card) throw new Error(`No notice card for "${title}"`);
  return card;
};

describe('NoticesPage', () => {
  beforeEach(signInAsAdmin);

  it('shows a spinner while notices load', () => {
    spyGet().mockReturnValue(pending());
    renderPage(<NoticesPage />);
    expect(screen.getByText('Loading…')).toBeInTheDocument();
  });

  it('lists published notices and drafts, offers Publish only on drafts, and filters by category', async () => {
    const user = userEvent.setup();
    renderPage(<NoticesPage />);

    expect(await screen.findByRole('heading', { name: 'Water supply interruption on Saturday' })).toBeInTheDocument();
    expect(within(noticeCard('Maintenance charges for Q4')).getByRole('button', { name: 'Publish' })).toBeInTheDocument();
    expect(within(noticeCard('Water supply interruption on Saturday')).queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Event' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Water supply interruption on Saturday' })).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Diwali celebration in the clubhouse' })).toBeInTheDocument();
  });

  it('shows the empty state when there are no notices', async () => {
    spyGet().mockResolvedValue(pageOf([]));
    renderPage(<NoticesPage />);
    expect(await screen.findByText('No notices yet')).toBeInTheDocument();
  });

  it('shows the error after the app retries a server error twice', async () => {
    const get = spyGet().mockRejectedValue(serverError);
    renderPage(<NoticesPage />);
    expect(await screen.findByText("Couldn't load this")).toBeInTheDocument();
    expect(screen.getByText('The server had a problem.')).toBeInTheDocument();
    expect(get).toHaveBeenCalledTimes(3);
  });

  it('shows the access-denied message and does not retry a 403', async () => {
    const get = spyGet().mockRejectedValue(accessDenied);
    renderPage(<NoticesPage />);
    expect(await screen.findByText('You do not have permission to do this.')).toBeInTheDocument();
    expect(get).toHaveBeenCalledTimes(1);
  });
});
