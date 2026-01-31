import { chromium } from 'playwright';

(async () => {
  console.log('🚀 Taking screenshots of the Dashboard with Add Activity button...');
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  try {
    console.log('📍 Navigating to http://localhost:8080/index.html');
    await page.goto('http://localhost:8080/index.html', { 
      waitUntil: 'load', 
      timeout: 15000 
    });

    // Wait a bit for page to render
    await page.waitForTimeout(1000);

    // Inject a mock JWT token into localStorage (format: header.payload.signature)
    console.log('🔐 Injecting mock authentication...');
    await page.evaluate(() => {
      // Mock JWT token with proper format (3 dot-separated parts)
      const mockJWT = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IlRlc3QgVXNlciIsImlhdCI6MTUxNjIzOTAyMn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
      localStorage.setItem('token', mockJWT);
    });
    
    // Reload the page to trigger the auth check with the token
    await page.reload({
      waitUntil: 'load',
      timeout: 15000
    });
    
    await page.waitForTimeout(3000);

    console.log('\n=== TAKING SCREENSHOTS ===');
    
    // Take full page screenshot
    await page.screenshot({ 
      path: '/tmp/dashboard-with-add-activity-button.png', 
      fullPage: true 
    });
    console.log('✓ Full page screenshot saved to /tmp/dashboard-with-add-activity-button.png');

    // Try to find and highlight the Quick Actions section
    const quickActionsCard = await page.locator('text=Quick Actions').first();
    if (await quickActionsCard.count() > 0) {
      // Scroll to Quick Actions section
      await quickActionsCard.scrollIntoViewIfNeeded();
      await page.waitForTimeout(500);
      
      // Take a focused screenshot
      const cardElement = await quickActionsCard.locator('..').locator('..').first();
      await cardElement.screenshot({
        path: '/tmp/quick-actions-section.png'
      });
      console.log('✓ Quick Actions section screenshot saved to /tmp/quick-actions-section.png');
    }

    // Check for the Add Activity button
    const addActivityButton = page.locator('button:has-text("Add Activity")');
    const buttonCount = await addActivityButton.count();
    console.log(`\n=== BUTTON CHECK ===`);
    console.log(`Add Activity buttons found: ${buttonCount}`);
    
    if (buttonCount > 0) {
      const isVisible = await addActivityButton.first().isVisible();
      console.log(`Add Activity button visible: ${isVisible ? 'YES ✓' : 'NO ✗'}`);
      
      if (isVisible) {
        // Highlight and screenshot the button
        await addActivityButton.first().scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
        
        console.log('\n✅ SUCCESS: Add Activity button is present and visible on the Dashboard!');
      }
    } else {
      console.error('❌ ERROR: Add Activity button NOT found!');
    }

    console.log('\n=== SCREENSHOTS SUMMARY ===');
    console.log('1. Full dashboard: /tmp/dashboard-with-add-activity-button.png');
    console.log('2. Quick Actions section: /tmp/quick-actions-section.png');

  } catch (error) {
    console.error('\n❌ Error during screenshot:', error.message);
    await page.screenshot({ path: '/tmp/dashboard-error.png' });
    console.log('Error screenshot saved to /tmp/dashboard-error.png');
  } finally {
    await browser.close();
    console.log('\n🏁 Screenshot capture complete');
  }
})();
