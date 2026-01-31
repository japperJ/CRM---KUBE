import { chromium } from 'playwright';

(async () => {
  console.log('🚀 Starting Playwright test...');
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  try {
    console.log('📍 Navigating to http://localhost:8080/activities');
    await page.goto('http://localhost:8080/activities', { 
      waitUntil: 'networkidle', 
      timeout: 15000 
    });

    // Wait a bit for everything to render
    await page.waitForTimeout(2000);

    console.log('\n=== PAGE INFO ===');
    console.log('URL:', page.url());
    console.log('Title:', await page.title());

    // Take screenshot FIRST
    console.log('\n=== TAKING SCREENSHOT ===');
    await page.screenshot({ 
      path: '/tmp/activities-actual.png', 
      fullPage: true 
    });
    console.log('✓ Screenshot saved to /tmp/activities-actual.png');

    // Check for buttons
    console.log('\n=== BUTTON COUNT ===');
    const allButtons = await page.locator('button').all();
    console.log(`Total <button> elements found: ${allButtons.length}`);

    // List each button
    console.log('\n=== BUTTON DETAILS ===');
    for (let i = 0; i < allButtons.length; i++) {
      const btn = allButtons[i];
      const text = await btn.textContent();
      const visible = await btn.isVisible();
      const box = await btn.boundingBox();
      
      console.log(`\nButton ${i + 1}:`);
      console.log(`  Text: "${text?.trim()}"`);
      console.log(`  Visible: ${visible}`);
      if (box) {
        console.log(`  Position: (${Math.round(box.x)}, ${Math.round(box.y)})`);
        console.log(`  Size: ${Math.round(box.width)}x${Math.round(box.height)}`);
      } else {
        console.log(`  Position: No bounding box (not rendered)`);
      }
    }

    // Check page content
    console.log('\n=== PAGE CONTENT CHECK ===');
    const bodyText = await page.textContent('body');
    console.log('Contains "Activities":', bodyText?.includes('Activities'));
    console.log('Contains "Add Activity":', bodyText?.includes('Add Activity'));
    console.log('Contains "Edit":', bodyText?.includes('Edit'));
    console.log('Contains "Delete":', bodyText?.includes('Delete'));
    console.log('Contains "Loading":', bodyText?.includes('Loading'));
    console.log('Contains "Error":', bodyText?.includes('Error'));

    // Check for API errors in console
    console.log('\n=== CONSOLE LOGS ===');
    page.on('console', msg => console.log('Browser console:', msg.text()));
    
    // Check network for API call
    console.log('\n=== CHECKING API CALLS ===');
    const apiResponse = await page.evaluate(async () => {
      try {
        const response = await fetch('/api/v1/activities', {
          headers: {
            'Authorization': 'Bearer ' + localStorage.getItem('token')
          }
        });
        return {
          status: response.status,
          ok: response.ok,
          data: await response.text()
        };
      } catch (e) {
        return { error: e.message };
      }
    });
    console.log('API Response:', JSON.stringify(apiResponse, null, 2));

  } catch (error) {
    console.error('❌ Error during test:', error.message);
    await page.screenshot({ path: '/tmp/activities-error.png' });
    console.log('Error screenshot saved to /tmp/activities-error.png');
  } finally {
    await browser.close();
    console.log('\n✅ Test complete');
  }
})();
