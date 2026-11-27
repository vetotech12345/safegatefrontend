import { expect, test, type Page } from '@playwright/test';

// End to end in demo mode: generate a month (idempotently), take a part payment, export the defaulters CSV.
const pad = (n: number) => String(n).padStart(2, '0');
const now = new Date();
const thisMonth = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
const today = `${thisMonth}-${pad(now.getDate())}`;
const monthName = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(now);

async function openBilling(page: Page) {
  await page.goto('/');
  await page.getByLabel('Mobile number').fill('9876500100');
  await page.getByRole('button', { name: 'Send code' }).click();
  await page.getByLabel('6-digit code').fill('123456');
  await page.getByRole('button', { name: 'Verify and sign in' }).click();
  await page.getByRole('link', { name: 'Maintenance billing' }).click();
  await expect(page.getByRole('heading', { name: 'Maintenance billing' })).toBeVisible();
}

test.describe('Maintenance billing (demo)', () => {
  test('generates a month once, takes a part payment, and exports defaulters', async ({ page }) => {
    await openBilling(page);

    // Generate this month; running it again creates nothing.
    await page.getByRole('tab', { name: 'Generate' }).click();
    await expect(page.getByText(/168 flats/)).toBeVisible();
    await page.getByRole('button', { name: 'Generate 168 bills' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Generate bills' }).click();
    await expect(page.getByText(`Generated 168 bills for ${monthName}`)).toBeVisible();
    await expect(page.getByText(`Every flat already has a bill for ${monthName}. Generating again creates nothing.`)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Generate 0 bills' })).toBeDisabled();

    // Part payment on this month's bill for A-101.
    await page.getByRole('tab', { name: 'Bills' }).click();
    const bill = page.getByRole('row').filter({ hasText: `MB-${thisMonth}-A-101` });
    await bill.getByRole('button', { name: 'Record payment' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Amount').fill('1875');
    await dialog.getByLabel('Reference').fill('UTR445566');
    await dialog.getByRole('button', { name: 'Record payment' }).click();
    await expect(page.getByText(`Payment recorded against MB-${thisMonth}-A-101 · ₹4,000.00 outstanding`)).toBeVisible();
    await expect(bill).toContainText('Partly paid');

    // Defaulters CSV: capture what the page hands to the download, and the file name the browser gets.
    await page.getByRole('tab', { name: 'Defaulters' }).click();
    await expect(page.getByText('Total overdue')).toBeVisible();
    await page.evaluate(() => {
      const original = URL.createObjectURL.bind(URL);
      URL.createObjectURL = (obj: Blob | MediaSource) => {
        // Raw bytes: Blob.text() would silently drop the UTF-8 BOM we want to check.
        if (obj instanceof Blob) void obj.arrayBuffer().then((b) => Reflect.set(window, '__lastCsv', Array.from(new Uint8Array(b))));
        return original(obj);
      };
    });
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV' }).click()]);
    expect(download.suggestedFilename()).toBe(`maintenance-defaulters-${today}.csv`);
    await page.waitForFunction(() => Reflect.has(window, '__lastCsv'));
    const bytes = await page.evaluate(() => {
      const b: unknown = Reflect.get(window, '__lastCsv');
      return Array.isArray(b) ? b.filter((x): x is number => typeof x === 'number') : [];
    });
    expect(bytes.slice(0, 3)).toEqual([0xef, 0xbb, 0xbf]); // UTF-8 BOM so Excel reads ₹ and names correctly
    const lines = new TextDecoder().decode(new Uint8Array(bytes)).split('\r\n');
    expect(lines[0]).toBe('Flat,Overdue bills,Oldest due date,Days overdue,1–30 days,31–60 days,61–90 days,Over 90 days,Outstanding,Currency');
    expect(lines.length).toBeGreaterThan(20);
    expect(lines[1]).toMatch(/^[A-C]-\d+,\d+,\d{4}-\d{2}-\d{2},\d+,(\d+\.\d{2},){5}INR$/);
  });
});
