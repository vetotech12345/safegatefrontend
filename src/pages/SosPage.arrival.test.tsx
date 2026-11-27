// Fake-timer test of the new-alert path: the mock raises an alert 15 s after the page opens; the 10 s poll at 20 s
// must bring it in, show the red banner and play the alert sound (when sound is on).
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SosPage } from './SosPage';
import { SOS_REFRESH_MS } from '../api/sos';
import { sosScenario } from '../mock/sosData';
import { signInAs, userWithRole } from '../test/fakeAuth';
import { renderPage } from '../test/render';

const sound = vi.hoisted(() => ({ on: true, play: vi.fn(() => true), unlock: vi.fn(), save: vi.fn() }));

vi.mock('../auth/AuthContext', () => import('../test/fakeAuth'));
vi.mock('../components/sos/alertSound', () => ({
  readSoundPref: () => sound.on,
  writeSoundPref: sound.save,
  unlockAlertSound: sound.unlock,
  playAlertSound: sound.play,
}));

/** Moves the clock one poll interval and lets the refetch and its mock latency settle. */
async function nextPoll() {
  await vi.advanceTimersByTimeAsync(SOS_REFRESH_MS);
  await vi.advanceTimersByTimeAsync(500);
}

describe('SosPage new-alert banner', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    signInAs(userWithRole('SOCIETY_ADMIN'));
    sound.on = true;
    sound.play.mockClear();
  });
  afterEach(() => {
    sosScenario.cancel();
    vi.useRealTimers();
  });

  it('stays quiet for alerts already open, then banners and sounds a newly raised one', async () => {
    sosScenario.newAlertAfter(15_000);
    renderPage(<SosPage />);
    await screen.findByText('Aarav Mehta');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await nextPoll(); // ~10 s: nothing new yet
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(sound.play).not.toHaveBeenCalled();

    await nextPoll(); // ~20 s: the alert raised at 15 s arrives
    const banner = await screen.findByRole('alert');
    expect(within(banner).getByText('New SOS alert')).toBeInTheDocument();
    expect(within(banner).getByText(/Security · A-802 · Kavya Rao/)).toBeInTheDocument();
    expect(screen.getByText('Kavya Rao')).toBeInTheDocument(); // and it is in the table
    expect(sound.play).toHaveBeenCalledTimes(1);

    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(within(banner).getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the banner without sound when the admin turned sound off', async () => {
    sound.on = false;
    sosScenario.newAlertAfter(5_000);
    renderPage(<SosPage />);
    await screen.findByText('Aarav Mehta');

    await nextPoll();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(sound.play).not.toHaveBeenCalled();
  });
});
