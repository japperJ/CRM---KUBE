const { chromium } = require('playwright');

async function debugE2E() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  
  try {
    // Step 1: Check if login page loads
    console.log('\n=== STEP 1: Load Login Page ===');
    await page.goto('http://localhost', { waitUntil: 'domcontentloaded' });
    console.log('✓ Page loaded');
    console.log(`  URL: ${page.url()}`);
    
    // Check page source
    const content = await page.content();
    const hasForm = content.includes('login') || content.includes('password');
    console.log(`  Has login form: ${hasForm}`);
    
    // Check what's on the page
    const bodyText = await page.textContent('body');
    if (bodyText) {
      const preview = bodyText.substring(0, 200).trim();
      console.log(`  Page content preview: "${preview}..."`);
    }
    
    // Step 2: Get all form inputs
    console.log('\n=== STEP 2: Inspect Form Inputs ===');
    const inputs = await page.$$('input');
    console.log(`  Found ${inputs.length} input elements`);
    
    for (let i = 0; i < inputs.length; i++) {
      const type = await inputs[i].getAttribute('type');
      const name = await inputs[i].getAttribute('name');
      const id = await inputs[i].getAttribute('id');
      console.log(`    Input ${i}: type="${type}" name="${name}" id="${id}"`);
    }
    
    // Step 3: Get all buttons
    console.log('\n=== STEP 3: Inspect Buttons ===');
    const buttons = await page.$$('button');
    console.log(`  Found ${buttons.length} button elements`);
    
    for (let i = 0; i < buttons.length; i++) {
      const text = await buttons[i].textContent();
      const type = await buttons[i].getAttribute('type');
      console.log(`    Button ${i}: type="${type}" text="${text?.trim()}"`);
    }
    
    // Step 4: Take screenshot
    console.log('\n=== STEP 4: Take Screenshot ===');
    await page.screenshot({ path: '/tmp/login-page-debug.png' });
    console.log('✓ Screenshot saved to /tmp/login-page-debug.png');
    
    // Step 5: Check for JavaScript errors
    console.log('\n=== STEP 5: Check Network Requests ===');
    const requests = [];
    page.on('response', response => {
      requests.push({
        url: response.url(),
        status: response.status()
      });
    });
    
    // Make request to API to see if it's accessible
    console.log('\n=== STEP 6: Test API Accessibility ===');
    const response = await page.evaluate(async () => {
      try {
        const res = await fetch('/api/v1/health');
        return { status: res.status, ok: res.ok };
      } catch (err) {
        return { error: err.message };
      }
    });
    console.log(`  API health check: ${JSON.stringify(response)}`);
    
    // Try login
    console.log('\n=== STEP 7: Attempt Login ===');
    const loginResponse = await page.evaluate(async () => {
      try {
        const res = await fetch('/api/v1/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: 'admin@crm.local',
            password: 'Admin123!'
          })
        });
        const data = await res.json();
        return { status: res.status, ok: res.ok, data };
      } catch (err) {
        return { error: err.message };
      }
    });
    console.log(`  Login API response: ${JSON.stringify(loginResponse, null, 2)}`);
    
  } catch (error) {
    console.log(`✗ Debug failed: ${error.message}`);
  } finally {
    await page.close();
    await browser.close();
  }
}

debugE2E();
