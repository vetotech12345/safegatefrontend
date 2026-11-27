import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommunityPage } from './CommunityPage';
import { http } from '../api/client';
import { ApiError } from '../api/errors';
import { RequireCapability } from '../components/RequireCapability';
import { signInAs, userWithRole } from '../test/fakeAuth';
import { pageOf, pending, renderPage, serverError, spyGet } from '../test/render';

vi.mock('../auth/AuthContext', () => import('../test/fakeAuth'));

const EV_POLL = 'Should we install EV chargers in the basement parking?';
const AGM = 'Annual general meeting';

/** The page as App.tsx mounts it: behind the community.view capability. */
const route = (path = '/polls-events') =>
  renderPage(<RequireCapability capability="community.view"><CommunityPage /></RequireCapability>, path);

function rowOf(title: string) {
  const row = screen.getByText(title).closest('tr');
  if (!row) throw new Error(`No row for ${title}`);
  return row;
}

describe('CommunityPage', () => {
  beforeEach(() => signInAs(userWithRole('SOCIETY_ADMIN')));

  it('shows a spinner while polls and events load', () => {
    spyGet().mockReturnValue(pending());
    route();
    expect(screen.getByText('Loading…')).toBeInTheDocument();
  });

  it('lists polls with vote counts per option and events with RSVP counts', async () => {
    route();
    await screen.findByText(EV_POLL);

    const poll = rowOf(EV_POLL);
    expect(within(poll).getByText('28 votes')).toBeInTheDocument();
    expect(within(poll).getByText('Yes 18 · No 6 · Need more information 4')).toBeInTheDocument();
    expect(within(poll).getByText('Active')).toBeInTheDocument();
    expect(within(poll).getByRole('button', { name: 'Close early' })).toBeInTheDocument();

    const agm = rowOf(AGM);
    expect(within(agm).getByText('38 going')).toBeInTheDocument();
    expect(within(agm).getByText('Upcoming')).toBeInTheDocument();
    expect(within(rowOf('Cricket match: Tower A vs Tower C')).getByText('Cancelled')).toBeInTheDocument();
    expect(within(rowOf('Composting workshop')).getByText('Past')).toBeInTheDocument();
  });

  it('filters to closed polls only', async () => {
    const user = userEvent.setup();
    route();
    await screen.findByText(EV_POLL);

    await user.click(screen.getByRole('tab', { name: 'Closed polls' }));
    await waitFor(() => expect(screen.queryByText(EV_POLL)).not.toBeInTheDocument());
    expect(within(rowOf('Allow pets on the clubhouse lawn?')).getByText(/\(early\)$/)).toBeInTheDocument();
    expect(screen.getByText('Diwali celebration budget per flat?')).toBeInTheDocument();
    expect(screen.queryByText(AGM)).not.toBeInTheDocument();
  });

  it('shows the empty state when there are no polls or events', async () => {
    spyGet().mockResolvedValue(pageOf([]));
    route();
    expect(await screen.findByText('Nothing here')).toBeInTheDocument();
  });

  it('shows the error with a retry button when the list cannot be loaded', async () => {
    spyGet().mockRejectedValue(serverError);
    route();
    expect(await screen.findByText("Couldn't load this")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('denies a user without community.view and never calls the API', () => {
    signInAs(userWithRole('GUARD', 'Ramesh Yadav', '9876500001'));
    const get = spyGet();
    route();
    expect(screen.getByText("You don't have access to this page")).toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();
  });

  it('closes a poll early after confirmation, optimistically', async () => {
    const user = userEvent.setup();
    route();
    await screen.findByText(EV_POLL);
    const post = vi.spyOn(http, 'post').mockReturnValue(pending());

    await user.click(within(rowOf(EV_POLL)).getByRole('button', { name: 'Close early' }));
    const dialog = screen.getByRole('dialog', { name: 'Close this poll now?' });
    expect(post).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Close poll' }));

    expect(within(rowOf(EV_POLL)).getByText('Closed')).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith(expect.stringMatching(/^\/polls\/[^/]+\/close$/));
  });

  it('rolls the poll back to active when the server refuses to close it', async () => {
    const user = userEvent.setup();
    route();
    await screen.findByText(EV_POLL);
    vi.spyOn(http, 'post').mockRejectedValue(new ApiError(409, { code: 'POLL_CLOSED', message: 'This poll is already closed.' }));

    await user.click(within(rowOf(EV_POLL)).getByRole('button', { name: 'Close early' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close poll' }));

    expect(await screen.findByText('This poll is already closed.')).toBeInTheDocument();
    expect(within(rowOf(EV_POLL)).getByText('Active')).toBeInTheDocument();
  });

  it('requires a reason to cancel an event, then marks it cancelled', async () => {
    const user = userEvent.setup();
    route();
    await screen.findByText(AGM);
    const post = vi.spyOn(http, 'post');

    await user.click(within(rowOf(AGM)).getByRole('button', { name: 'Cancel' }));
    const dialog = screen.getByRole('dialog', { name: `Cancel “${AGM}”?` });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel event' }));
    expect(within(dialog).getByText('Tell residents why the event is cancelled')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText('Reason'), 'Clubhouse hall flooded');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel event' }));

    expect(await screen.findByText(`Event cancelled: “${AGM}”`)).toBeInTheDocument();
    expect(within(rowOf(AGM)).getByText('Cancelled')).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith(expect.stringMatching(/\/cancel$/), { reason: 'Clubhouse hall flooded' });
  });

  it('opens a read-only drawer with per-option results', async () => {
    const user = userEvent.setup();
    route();
    await user.click(await screen.findByText(EV_POLL));

    const drawer = screen.getByRole('dialog');
    expect(within(drawer).getByRole('heading', { name: 'Results' })).toBeInTheDocument();
    expect(within(drawer).getByText('18 · 64%')).toBeInTheDocument();
    expect(within(drawer).queryByRole('button', { name: /close early|cancel/i })).not.toBeInTheDocument();
  });
});
