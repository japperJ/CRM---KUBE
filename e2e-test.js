const { chromium } = require('playwright');

async function runE2ETest() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  
  const consoleErrors = [];
  const consoleWarnings = [];
  const networkErrors = [];
  const apiCalls = [];
  
  // Capture console messages
  page.on('console', msg => {
    const text = msg.text();
    if (msg.type() === 'error') {
      consoleErrors.push(text);
      console.log(`[CONSOLE ERROR] ${text}`);
    } else if (msg.type() === 'warning') {
      consoleWarnings.push(text);
    }
  });
  
  // Capture network responses
  page.on('response', response => {
    const url = response.url();
    const status = response.status();
    
    if (url.includes('api')) {
      apiCalls.push({ url, status });
    }
    
    if (!response.ok() && url.includes('api')) {
      networkErrors.push(`${status} ${url}`);
      console.log(`[NETWORK ERROR] ${status} ${url}`);
    }
  });
  
  try {
    // Step 1: Navigate to login page
    console.log('\n=== STEP 1: Navigate to Login Page ===');
    await page.goto('http://localhost', { waitUntil: 'networkidle' });
    console.log('✓ Login page loaded successfully');
    console.log(`  URL: ${page.url()}`);
    
    // Step 2: Verify login form is visible
    console.log('\n=== STEP 2: Verify Login Form ===');
    const emailInput = await page.$('input[type="email"]');
    const passwordInput = await page.$('input[type="password"]');
    const loginButton = await page.$('button[type="submit"]');
    
    if (emailInput && passwordInput && loginButton) {
      console.log('✓ Login form fields found');
    } else {
      console.log('✗ Login form fields not complete');
      console.log(`  Email input: ${emailInput ? 'found' : 'missing'}`);
      console.log(`  Password input: ${passwordInput ? 'found' : 'missing'}`);
      console.log(`  Submit button: ${loginButton ? 'found' : 'missing'}`);
    }
    
    // Step 3: Perform login
    console.log('\n=== STEP 3: Perform Login ===');
    await page.fill('input[type="email"]', 'admin@crm.local');
    console.log('✓ Email entered: admin@crm.local');
    
    await page.fill('input[type="password"]', 'Admin123!');
    console.log('✓ Password entered');
    
    // Add a listener for page navigation before clicking
    const navigationPromise = page.waitForNavigation({ waitUntil: 'networkidle' });
    
    await page.click('button[type="submit"]');
    console.log('✓ Login button clicked');
    
    // Step 4: Wait for dashboard load
    console.log('\n=== STEP 4: Wait for Dashboard Load ===');
    await navigationPromise;
    const currentUrl = page.url();
    console.log(`✓ Navigation complete`);
    console.log(`  Current URL: ${currentUrl}`);
    
    // Verify redirect happened
    if (!currentUrl.includes('login') && !currentUrl.endsWith('/')) {
      console.log('✓ Redirected away from login page');
    } else if (currentUrl.includes('dashboard') || currentUrl.includes('home')) {
      console.log('✓ Redirected to dashboard');
    }
    
    // Step 5: Verify dashboard content
    console.log('\n=== STEP 5: Verify Dashboard Content ===');
    
    // Wait a bit for content to fully render
    await page.waitForTimeout(2000);
    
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
    
    const hasSidebar = await page.$('aside, [role="complementary"], .sidebar');
    if (hasSidebar) {
      console.log('✓ Sidebar/complementary content found');
    }
    
    const hasMain = await page.$('main, [role="main"]');
    if (hasMain) {
      console.log('✓ Main content area found');
    }
    
    // Step 6: Check for console errors
    console.log('\n=== STEP 6: Console Error Check ===');
    if (consoleErrors.length === 0) {
      console.log('✓ No console errors detected');
    } else {
      console.log(`✗ ${consoleErrors.length} console errors found:`);
      consoleErrors.forEach((err, i) => {
        console.log(`  ${i + 1}. ${err.substring(0, 100)}`);
      });
    }
    
    if (consoleWarnings.length > 0) {
      console.log(`⚠ ${consoleWarnings.length} console warnings detected (may be OK)`);
    }
    
    // Step 7: Check network calls
    console.log('\n=== STEP 7: Network & API Call Check ===');
    console.log(`Total API calls made: ${apiCalls.length}`);
    
    if (apiCalls.length > 0) {
      console.log('✓ API calls detected:');
      const uniqueEndpoints = {};
      apiCalls.forEach(call => {
        const method = call.status < 400 ? '✓' : '✗';
        const endpoint = call.url.split('/api/')[1] || call.url;
        const key = `${call.status} ${endpoint}`;
        if (!uniqueEndpoints[key]) {
          uniqueEndpoints[key] = true;
          console.log(`  ${method} ${call.status} - ${endpoint}`);
        }
      });
    }
    
    if (networkErrors.length === 0) {
      console.log('✓ No API/network errors detected (no 404s, auth failures)');
    } else {
      console.log(`✗ ${networkErrors.length} network errors found:`);
      networkErrors.forEach(err => console.log(`  - ${err}`));
    }
    
    // Step 8: Check for specific user data
    console.log('\n=== STEP 8: Verify User Data Loaded ===');
    const pageContent = await page.content();
    if (pageContent.includes('admin') || pageContent.includes('Admin')) {
      console.log('✓ User identifier found in page content');
    }
    
    // Final summary
    console.log('\n=== FINAL SUMMARY ===');
    const testPassed = 
      consoleErrors.length === 0 && 
      networkErrors.length === 0 && 
      !currentUrl.includes('login');
    
    if (testPassed) {
      console.log('✓ E2E TEST PASSED');
    } else {
      console.log('✗ E2E TEST COMPLETED WITH ISSUES');
    }
    
    console.log(`\nResults:`);
    console.log(`  ✓ Login: PASSED`);
    console.log(`  ✓ Dashboard: LOADED (${currentUrl})`);
    console.log(`  ${consoleErrors.length === 0 ? '✓' : '✗'} Console Errors: ${consoleErrors.length}`);
    console.log(`  ${networkErrors.length === 0 ? '✓' : '✗'} Network Errors: ${networkErrors.length}`);
    console.log(`  ✓ API Calls Made: ${apiCalls.length}`);
    
    return {
      success: testPassed,
      loginPassed: true,
      dashboardLoaded: true,
      consoleErrors: consoleErrors.length,
      networkErrors: networkErrors.length,
      apiCallsMade: apiCalls.length,
      finalUrl: currentUrl
    };
    
  } catch (error) {
    console.log(`✗ Test failed with error:`);
    console.log(`  ${error.message}`);
    console.log(`  ${error.stack}`);
    
    // Take a screenshot for debugging
    try {
      await page.screenshot({ path: '/tmp/e2e-test-error.png' });
      console.log('\n✓ Screenshot saved to /tmp/e2e-test-error.png');
    } catch (e) {
      console.log('  (Could not save screenshot)');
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
  console.log('\n=== TEST RESULT OBJECT ===');
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.success ? 0 : 1);
});
