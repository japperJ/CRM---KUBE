import { test, expect } from './fixtures';

test.describe('Dashboard', () => {
  test('should display dashboard with metrics', async ({ loggedInPage }) => {
    // Verify dashboard title
    await expect(loggedInPage.locator('h1:has-text("Dashboard")')).toBeVisible();
    
    // Verify navigation menu items
    await expect(loggedInPage.locator('nav')).toContainText('Dashboard');
    await expect(loggedInPage.locator('nav')).toContainText('Contacts');
    await expect(loggedInPage.locator('nav')).toContainText('Companies');
    await expect(loggedInPage.locator('nav')).toContainText('Deals');
    await expect(loggedInPage.locator('nav')).toContainText('Activities');
    
    // Verify metrics cards are present (if data exists)
    const metricsSection = loggedInPage.locator('[data-testid="dashboard-metrics"]').or(
      loggedInPage.locator('text=Total').first()
    );
    await expect(metricsSection).toBeVisible();
  });

  test('should navigate between sections', async ({ loggedInPage }) => {
    test.setTimeout(60000); // Increase timeout for this test

    // Navigate to Contacts
    await loggedInPage.click('text=Contacts');
    await loggedInPage.waitForURL('/contacts');
    await expect(loggedInPage.locator('h1:has-text("Contacts")')).toBeVisible();
    
    // Navigate to Companies
    await loggedInPage.click('text=Companies');
    await loggedInPage.waitForURL('/companies');
    await expect(loggedInPage.locator('h1:has-text("Companies")')).toBeVisible();
    
    // Navigate back to Dashboard
    await loggedInPage.click('text=Dashboard');
    await loggedInPage.waitForURL('/');
    await loggedInPage.waitForLoadState('networkidle');
    await expect(loggedInPage.locator('h1:has-text("Dashboard")')).toBeVisible();
  });

  test('should support dark mode toggle', async ({ loggedInPage }) => {
    // Click theme toggle button
    await loggedInPage.click('[aria-label="Toggle theme"]');
    
    // Verify dark class is applied to html element
    const htmlClass = await loggedInPage.evaluate(() => document.documentElement.className);
    expect(htmlClass).toContain('dark');
    
    // Toggle back to light
    await loggedInPage.click('[aria-label="Toggle theme"]');
    
    const htmlClassLight = await loggedInPage.evaluate(() => document.documentElement.className);
    expect(htmlClassLight).not.toContain('dark');
  });

  test('should toggle to Last month daily view', async ({ loggedInPage }) => {
    // Click the 'Last month' timeseries mode button and verify the explanatory note appears
    await loggedInPage.click('[data-testid="timeseries-mode-lastmonth"]');
    await expect(loggedInPage.locator('[data-testid="timeseries-lastmonth-note"]')).toBeVisible();

    // determine expected number of days in the previous calendar month
    const expectedDays = await loggedInPage.evaluate(() => {
      const now = new Date();
      const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lastDay = new Date(prev.getFullYear(), prev.getMonth() + 1, 0).getDate();
      return lastDay;
    });

    // Chart renders dots for each daily point; createdCount dots use r=4 in the chart
    await loggedInPage.waitForSelector('svg circle[r="4"]');
    const createdDots = await loggedInPage.locator('svg circle[r="4"]').count();
    expect(createdDots).toBe(expectedDays);
  });
});
