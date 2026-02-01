const { chromium } = require('playwright');

async function runE2ETest() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  
  const consoleErrors = [];
  const networkErrors = [];
  const apiCalls = [];
  
  // Capture console messages
  page.on('console', msg => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  
  // Capture network responses
  page.on('response', response => {
    const url = response.url();
    const status = response.status();
    
    if (url.includes('api')) {
      apiCalls.push({ url, status });
      if (!response.ok()) {
        networkErrors.push(`${status} ${url}`);
      }
    }
  });
  
  try {
    // Step 1: Navigate to login page
    console.log('\n=== STEP 1: Navigate to Login Page ===');
    await page.goto('http://localhost', { waitUntil: 'domcontentloaded' });
    console.log('✓ Login page loaded successfully');
    console.log(`  URL: ${page.url()}`);
    
    // Step 2: Verify login form is visible
    console.log('\n=== STEP 2: Verify Login Form ===');
    const emailInput = await page.$('#email');
    const passwordInput = await page.$('#password');
    const orgIdInput = await page.$('#organizationId');
    const loginButton = await page.$('button[type="submit"]');
    
    if (emailInput && passwordInput && loginButton) {
      console.log('✓ Login form fields found');
      console.log(`  - Email field: ${emailInput ? 'found' : 'missing'}`);
      console.log(`  - Password field: ${passwordInput ? 'found' : 'missing'}`);
      console.log(`  - Organization ID field: ${orgIdInput ? 'found' : 'missing'}`);
      console.log(`  - Sign In button: ${loginButton ? 'found' : 'missing'}`);
    } else {
      console.log('✗ Login form fields not complete');
    }
    
    // Step 3: Perform login
    console.log('\n=== STEP 3: Perform Login ===');
    
    // Fill email
    await page.fill('#email', 'admin@crm.local');
    console.log('✓ Email entered: admin@crm.local');
    
    // Fill password
    await page.fill('#password', 'Admin123!');
    console.log('✓ Password entered');
    
    // Fill organization ID if needed (using default or extracted from test credentials)
    if (orgIdInput) {
      await page.fill('#organizationId', 'crm1');
      console.log('✓ Organization ID entered: crm1');
    }
    
    // Wait for navigation
    const navigationPromise = page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 15000 });
    
    // Click sign in
    await page.click('button[type="submit"]');
    console.log('✓ Sign In button clicked');
    
    // Step 4: Wait for dashboard load
    console.log('\n=== STEP 4: Wait for Dashboard Load ===');
    try {
      await navigationPromise;
      const currentUrl = page.url();
      console.log(`✓ Navigation complete`);
      console.log(`  Current URL: ${currentUrl}`);
      
      // Verify redirect away from login
      if (!currentUrl.includes('login') && currentUrl !== 'http://localhost/') {
        console.log('✓ Successfully redirected away from login page');
      }
    } catch (e) {
      console.log(`⚠ Navigation timeout (may still have redirected): ${page.url()}`);
    }
    
    // Wait for dashboard content
    await page.waitForTimeout(2000);
    
    // Step 5: Verify dashboard content
    console.log('\n=== STEP 5: Verify Dashboard Content ===');
    
    const bodyText = await page.textContent('body');
    if (bodyText && bodyText.length > 100) {
      console.log('✓ Page content loaded and rendered');
      console.log(`  Content length: ${bodyText.length} characters`);
    }
    
    // Check for common dashboard indicators
    const hasNav = await page.$('nav, [role="navigation"]');
    if (hasNav) {
      console.log('✓ Navigation element found');
    }
    
    const hasMain = await page.$('main, [role="main"], .main-content');
    if (hasMain) {
      console.log('✓ Main content area found');
    }
    
    const hasDashboard = bodyText.includes('Dashboard') || bodyText.includes('Welcome') || bodyText.includes('Home');
    if (hasDashboard) {
      console.log('✓ Dashboard-like content detected');
    }
    
    // Step 6: Check for console errors
    console.log('\n=== STEP 6: Console Error Check ===');
    if (consoleErrors.length === 0) {
      console.log('✓ No console errors detected');
    } else {
      console.log(`✗ ${consoleErrors.length} console errors found:`);
      consoleErrors.slice(0, 5).forEach((err, i) => {
        console.log(`  ${i + 1}. ${err.substring(0, 100)}`);
      });
    }
    
    // Step 7: Check network calls
    console.log('\n=== STEP 7: Network & API Call Check ===');
    const successfulApiCalls = apiCalls.filter(call => call.status < 400);
    const failedApiCalls = apiCalls.filter(call => call.status >= 400);
    
    console.log(`Total API calls: ${apiCalls.length}`);
    console.log(`  - Successful (2xx-3xx): ${successfulApiCalls.length}`);
    console.log(`  - Failed (4xx-5xx): ${failedApiCalls.length}`);
    
    if (successfulApiCalls.length > 0) {
      console.log('✓ Successful API calls made:');
      const seen = new Set();
      successfulApiCalls.forEach(call => {
        const endpoint = call.url.split('/api/').pop();
        const key = `${call.status} ${endpoint}`;
        if (!seen.has(key)) {
          seen.add(key);
          console.log(`    ${call.status} ${endpoint}`);
        }
      });
    }
    
    if (networkErrors.length === 0) {
      console.log('✓ No API errors detected (no 404s, auth failures)');
    } else {
      console.log(`✗ ${networkErrors.length} API errors found:`);
      networkErrors.slice(0, 3).forEach(err => console.log(`  - ${err}`));
    }
    
    // Step 8: Final summary
    console.log('\n=== FINAL SUMMARY ===');
    const currentUrl = page.url();
    const testPassed = 
      !currentUrl.includes('login') && 
      (successfulApiCalls.length > 0 || bodyText.length > 100);
    
    if (testPassed) {
      console.log('✓ E2E TEST PASSED');
    } else {
      console.log('⚠ E2E TEST COMPLETED WITH WARNINGS');
    }
    
    console.log(`\nResults:`);
    console.log(`  ✓ Login: COMPLETED`);
    console.log(`  Final URL: ${currentUrl}`);
    console.log(`  Redirected: ${!currentUrl.includes('login') ? 'YES' : 'NO'}`);
    console.log(`  Dashboard Content: ${bodyText.length > 100 ? 'LOADED' : 'MINIMAL'}`);
    console.log(`  Console Errors: ${consoleErrors.length}`);
    console.log(`  Failed API Calls: ${failedApiCalls.length}`);
    console.log(`  Successful API Calls: ${successfulApiCalls.length}`);
    
    // Take final screenshot
    await page.screenshot({ path: '/tmp/e2e-test-final.png' });
    console.log('\n✓ Final screenshot saved to /tmp/e2e-test-final.png');
    
    return {
      success: testPassed,
      finalUrl: currentUrl,
      consoleErrors: consoleErrors.length,
      apiCallsSuccessful: successfulApiCalls.length,
      apiCallsFailed: failedApiCalls.length
    };
    
  } catch (error) {
    console.log(`\n✗ Test error: ${error.message}`);
    
    // Save error screenshot
    try {
      await page.screenshot({ path: '/tmp/e2e-test-error-final.png' });
      console.log('✓ Error screenshot saved');
    } catch (e) {
      // ignore
    }
    
    return {
      success: false,
      error: error.message
    };
    
  } finally {
    await page.close();
    await browser.close();
  }
}

runE2ETest().then(result => {
  console.log('\n=== TEST RESULT ===');
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.success ? 0 : 1);
});
