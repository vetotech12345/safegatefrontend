import { expect, test, type Page } from '@playwright/test';

// End to end in demo mode (in-browser API, fresh data on every page load): an admin works the booking queue and the
// amenity catalogue. Sign-in uses the demo admin from the README.
async function signIn(page: Page) {
  await page.goto('/');
  await page.getByLabel('Mobile number').fill('9876500100');
  await page.getByRole('button', { name: 'Send code' }).click();
  await page.getByLabel('6-digit code').fill('123456');
  await page.getByRole('button', { name: 'Verify and sign in' }).click();
  await page.getByRole('link', { name: 'Amenities' }).click();
  await expect(page.getByRole('heading', { name: 'Amenities', level: 1 })).toBeVisible();
}

const row = (page: Page, ...texts: string[]) => {
  let rows = page.getByRole('row');
  for (const t of texts) rows = rows.filter({ hasText: t });
  return rows;
};

test.describe('Amenity admin (demo)', () => {
  test('approves a request, sees the twin request blocked, rejects with a reason', async ({ page }) => {
    await signIn(page);

    await expect(row(page, 'Kitty party').getByRole('button', { name: 'Approve' })).toBeDisabled();
    await expect(row(page, 'Kitty party')).toContainText('Slot already booked');

    await row(page, 'Tennis court', 'Rohan Gupta').getByRole('button', { name: 'Approve' }).click();
    await expect(page.getByText('Tennis court booked for C-304')).toBeVisible();
    await expect(row(page, 'Tennis court', 'Kavya Rao').getByRole('button', { name: 'Approve' })).toBeDisabled();

    await row(page, 'Tennis court', 'Kavya Rao').getByRole('button', { name: 'Reject' }).click();
    await page.getByRole('dialog').getByLabel('Reason').fill('Slot given to another flat');
    await page.getByRole('button', { name: 'Reject booking' }).click();
    await expect(page.getByText('Booking for A-802 rejected')).toBeVisible();
    await expect(row(page, 'Tennis court', 'Kavya Rao')).toHaveCount(0);
  });

  test('adds, previews, deletes an unbooked amenity and deactivates a booked one', async ({ page }) => {
    await signIn(page);
    await page.getByRole('tab', { name: 'Amenities' }).click();

    await page.getByRole('button', { name: 'New amenity' }).click();
    const form = page.getByRole('dialog', { name: 'New amenity' });
    await form.getByLabel('Name').fill('Squash court');
    await form.getByLabel('Opens at').fill('06:00');
    await form.getByLabel('Closes at').fill('08:00');
    await form.getByLabel('Slot length').fill('45');
    await expect(form.getByRole('list', { name: 'Booking slots' }).getByRole('listitem')).toHaveText(['06:00–06:45', '06:45–07:30']);
    await form.getByLabel('Charge per slot').fill('150');
    await form.getByRole('button', { name: 'Add amenity' }).click();
    await expect(row(page, 'Squash court')).toContainText('₹150.00 / slot');

    await row(page, 'Squash court').getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('dialog', { name: 'Delete Squash court?' }).getByRole('button', { name: 'Delete' }).click();
    await expect(row(page, 'Squash court')).toHaveCount(0);

    await expect(row(page, 'Clubhouse hall').getByRole('button', { name: 'Delete' })).toHaveCount(0);
    await row(page, 'Clubhouse hall').getByRole('button', { name: 'Deactivate' }).click();
    await page.getByRole('dialog', { name: 'Deactivate Clubhouse hall?' }).getByRole('button', { name: 'Deactivate' }).click();
    await expect(row(page, 'Clubhouse hall')).toContainText('Inactive');
  });
});
