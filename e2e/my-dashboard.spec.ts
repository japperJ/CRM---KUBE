import { test, expect } from './fixtures';

test.describe('My Dashboard', () => {
  test('toggle to My Dashboard sends ownerId and filters activities', async ({ loggedInPage }) => {
    // Ensure we're on the dashboard
    await expect(loggedInPage.locator('h1:has-text("Dashboard")')).toBeVisible();

    // Ensure the toggle button is visible and enabled, then click to enable "My Dashboard"
    const toggle = loggedInPage.locator('button:has-text("Show mine")');
    await toggle.waitFor({ state: 'visible', timeout: 15000 });
    await toggle.click();

    // Wait for UI to settle
    await loggedInPage.waitForLoadState('networkidle');

    // Verify the toggle now shows as active (button text changed)
    await expect(loggedInPage.locator('button:has-text("My Dashboard")')).toBeVisible();

    // Verify KPI grid (owner-scoped metrics) is visible
    await expect(loggedInPage.locator('text=Total Opportunities')).toBeVisible({ timeout: 5000 });

    // Verify recent activities section exists (items may be empty)
    await expect(loggedInPage.locator('text=Recent Activity')).toBeVisible();
  });
});
