import { test as base, expect, Page } from '@playwright/test';

// Test user credentials (matching the seed data in README)
const TEST_USER = {
  email: 'admin1@crm1.local',
  password: 'Admin123!',
  organizationId: '00000000-0000-0000-0000-000000000003'
};

// Extend basic test with logged-in state
export const test = base.extend<{
  loggedInPage: Page;
}>({
  loggedInPage: async ({ page }, use) => {
    // Perform login via API to avoid flaky UI timing
    const resp = await page.request.post('http://localhost:4001/auth/login', {
      data: {
        email: TEST_USER.email,
        password: TEST_USER.password,
        organizationId: TEST_USER.organizationId
      }
    });
    if (resp.status() !== 200) {
      throw new Error('Login API failed with status ' + resp.status());
    }
    const body = await resp.json();

    // Set cookies in browser context (match server cookie properties)
    const now = Math.floor(Date.now() / 1000);
    const accessExpiry = now + 15 * 60;
    const refreshExpiry = now + 7 * 24 * 60 * 60;
    await page.context().addCookies([
      { name: 'accessToken', value: body.accessToken, domain: 'localhost', path: '/', httpOnly: true, secure: false, sameSite: 'Strict', expires: accessExpiry },
      { name: 'refreshToken', value: body.refreshToken, domain: 'localhost', path: '/', httpOnly: true, secure: false, sameSite: 'Strict', expires: refreshExpiry }
    ]);

    // Navigate to app root as logged-in user for the tenant and verify login took effect.
    let loggedIn = false;
    for (let attempt = 0; attempt < 20; attempt++) { // Further increased retries
      await page.goto('/');
      // Wait for app to finish loading (query params may keep URL from matching '/')
      await page.waitForLoadState('networkidle');
      try {
        await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible({ timeout: 15000 }); // Slightly longer timeout
        loggedIn = true;
        break;
      } catch (err) {
        // Retry: give server a moment and try again
        await new Promise(r => setTimeout(r, 3000)); // Longer delay
      }
    }
    if (!loggedIn) {
      throw new Error('Failed to verify logged-in state after setting cookies. Login response: ' + JSON.stringify(body));
    }
    await use(page);
  },
});

export { expect };
