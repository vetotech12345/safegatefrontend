import { expect, test } from '@playwright/test';

// SOS monitor against the real backend. Skipped until the backend ships GET /emergency-alerts plus the admin
// acknowledge / resolve additions (docs/ADMIN_MISSING_BACKEND_APIS.md, S1–S3). When it does, delete the skip and
// make sure the dev seed has at least one RAISED alert (raise one from the resident app if not).
test.describe('SOS monitor (live API)', { tag: '@live' }, () => {
  test.skip(true, 'Backend has no /emergency-alerts endpoint yet (ADMIN_MISSING_BACKEND_APIS.md S1–S3)');

  test('an admin sees open alerts, acknowledges one and resolves it with a note', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Mobile number').fill('9876500100');
    await page.getByRole('button', { name: 'Send code' }).click();
    await page.getByLabel('6-digit code').fill('123456');
    await page.getByRole('button', { name: 'Verify and sign in' }).click();

    await page.getByRole('link', { name: 'SOS alerts' }).click();
    await expect(page.getByRole('heading', { name: 'SOS alerts' })).toBeVisible();
    await expect(page.getByText(/^Last updated/)).toBeVisible();

    const raised = page.getByRole('row').filter({ has: page.getByRole('button', { name: 'Acknowledge' }) }).first();
    await raised.getByRole('button', { name: 'Acknowledge' }).click();
    await expect(raised.getByText('Acknowledged')).toBeVisible();

    await raised.getByRole('button', { name: 'Resolve' }).click();
    await page.getByLabel('Resolution note').fill('Checked by the e2e test');
    await page.getByRole('button', { name: 'Resolve alert' }).click();
    await expect(page.getByText(/^SOS from .+ resolved$/)).toBeVisible();
  });
});
