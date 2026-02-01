const { chromium } = require('playwright');

async function runE2ETest() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  
  const consoleErrors = [];
  const networkErrors = [];
  const apiCalls = [];
  const authCalls = [];
  
  page.on('console', msg => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  
  page.on('response', response => {
    const url = response.url();
    const status = response.status();
    
    if (url.includes('api')) {
      apiCalls.push({ url, status });
      if (!response.ok()) {
        networkErrors.push(`${status} ${url}`);
      }
    }
    
    if (url.includes('auth')) {
      authCalls.push({ url, status });
    }
  });
  
  try {
    // Step 1: Load login page
    console.log('\n=== STEP 1: Navigate to Login Page ===');
    await page.goto('http://localhost', { waitUntil: 'domcontentloaded' });
    console.log('✓ Login page loaded');
    console.log(`  URL: ${page.url()}`);
    
    await page.waitForTimeout(1000);
    
    // Step 2: Verify form
    console.log('\n=== STEP 2: Verify Login Form ===');
    const emailInput = await page.$('#email');
    const passwordInput = await page.$('#password');
    const orgInput = await page.$('#organizationId');
    const submitButton = await page.$('button[type="submit"]');
    
    if (emailInput && passwordInput && submitButton) {
      console.log('✓ Login form fields found');
    }
    
    // Step 3: Fill form using Playwright's fill (triggers proper React events)
    console.log('\n=== STEP 3: Submit Login Form ===');
    
    // Get current org ID value to use if needed
    const currentOrgId = await page.inputValue('#organizationId');
    console.log(`  Default Org ID in form: ${currentOrgId}`);
    
    // Use Playwright fill which triggers proper input events for React
    await page.fill('#email', 'admin1@crm1.local');
    console.log('✓ Email entered: admin1@crm1.local');
    
    await page.fill('#password', 'Admin123!');
    console.log('✓ Password entered');
    
    // Keep the organization ID as is (it's already the right one)
    // But update if needed
    if (currentOrgId !== '00000000-0000-0000-0000-000000000003') {
      await page.fill('#organizationId', '00000000-0000-0000-0000-000000000003');
      console.log('✓ Org ID set to: 00000000-0000-0000-0000-000000000003');
    } else {
      console.log('✓ Org ID already correct: 00000000-0000-0000-0000-000000000003');
    }
    
    // Wait for submit button and check if it's enabled
    await page.waitForTimeout(500);
    
    // Submit form with navigation wait
    const navigationPromise = page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => null);
    
    await page.click('button[type="submit"]');
    console.log('✓ Submit button clicked');
    
    await navigationPromise;
    
    // Step 4: Check result
    console.log('\n=== STEP 4: Verify Login Result ===');
    
    const currentUrl = page.url();
    console.log(`  Current URL: ${currentUrl}`);
    
    const redirectedFromLogin = !currentUrl.includes('login');
    console.log(`  Redirected from login: ${redirectedFromLogin ? 'YES ✓' : 'NO ✗'}`);
    
    // Wait for content and API calls
    await page.waitForTimeout(3000);
    
    const bodyText = await page.textContent('body');
    console.log(`  Page content: ${bodyText?.length || 0} characters`);
    
    // Step 5: Check auth calls
    console.log('\n=== STEP 5: Authentication Calls ===');
    const successfulAuthCalls = authCalls.filter(c => c.status < 400);
    const failedAuthCalls = authCalls.filter(c => c.status >= 400);
    
    console.log(`Total auth calls: ${authCalls.length}`);
    console.log(`  ✓ Successful: ${successfulAuthCalls.length}`);
    console.log(`  ✗ Failed: ${failedAuthCalls.length}`);
    
    if (successfulAuthCalls.length > 0) {
      console.log('  Successful auth calls:');
      successfulAuthCalls.forEach(c => {
        const endpoint = c.url.split('/auth/')[1];
        console.log(`    ✓ ${c.status} /auth/${endpoint}`);
      });
    }
    
    if (failedAuthCalls.length > 0) {
      console.log('  Failed auth calls:');
      failedAuthCalls.forEach(c => {
        const endpoint = c.url.split('/auth/')[1];
        console.log(`    ✗ ${c.status} /auth/${endpoint}`);
      });
    }
    
    // Step 6: Check API calls
    console.log('\n=== STEP 6: API Calls ===');
    const successfulApiCalls = apiCalls.filter(c => c.status < 400);
    const failedApiCalls = apiCalls.filter(c => c.status >= 400);
    
    console.log(`Total API calls: ${apiCalls.length}`);
    console.log(`  ✓ Successful: ${successfulApiCalls.length}`);
    console.log(`  ✗ Failed: ${failedApiCalls.length}`);
    
    if (successfulApiCalls.length > 0) {
      console.log('  Successful API calls:');
      const seen = new Set();
      successfulApiCalls.forEach(c => {
        const endpoint = c.url.split('/api/')[1];
        const key = `${c.status} ${endpoint}`;
        if (!seen.has(key)) {
          seen.add(key);
          console.log(`    ✓ ${c.status} /api/${endpoint}`);
        }
      });
    }
    
    if (failedApiCalls.length > 0) {
      console.log('  Failed API calls (may be expected):');
      failedApiCalls.slice(0, 3).forEach(c => {
        const endpoint = c.url.split('/api/')[1];
        console.log(`    ✗ ${c.status} /api/${endpoint}`);
      });
    }
    
    // Step 7: Console errors
    console.log('\n=== STEP 7: Console Errors ===');
    if (consoleErrors.length === 0) {
      console.log('✓ No console errors');
    } else {
      console.log(`✗ ${consoleErrors.length} console errors:`);
      consoleErrors.slice(0, 3).forEach((err, i) => {
        console.log(`  ${i + 1}. ${err.substring(0, 80)}`);
      });
    }
    
    // Step 8: Dashboard content check
    console.log('\n=== STEP 8: Dashboard Content Check ===');
    
    const hasDashboardContent = bodyText && bodyText.length > 200 && !currentUrl.includes('login');
    if (hasDashboardContent) {
      console.log('✓ Dashboard content detected');
    }
    
    const hasNav = await page.$('nav, [role="navigation"]');
    if (hasNav) {
      console.log('✓ Navigation found');
    }
    
    const hasMain = await page.$('main, [role="main"]');
    if (hasMain) {
      console.log('✓ Main content area found');
    }
    
    // Final decision
    console.log('\n=== FINAL SUMMARY ===');
    const authSuccess = successfulAuthCalls.length > 0 && redirectedFromLogin;
    const apiSuccess = successfulApiCalls.length > 0 || hasDashboardContent;
    const overallSuccess = redirectedFromLogin && authSuccess && apiSuccess;
    
    console.log(`✓ Login Page Loads: YES`);
    console.log(`${authSuccess ? '✓' : '✗'} Authentication Successful: ${authSuccess ? 'YES' : 'NO'}`);
    console.log(`${redirectedFromLogin ? '✓' : '✗'} Redirect to Dashboard: ${redirectedFromLogin ? 'YES' : 'NO'}`);
    console.log(`${apiSuccess ? '✓' : '✗'} API Working: ${apiSuccess ? 'YES' : 'NO'}`);
    console.log(`${hasDashboardContent ? '✓' : '✗'} Dashboard Content: ${hasDashboardContent ? 'YES' : 'NO'}`);
    console.log(`${consoleErrors.length === 0 ? '✓' : '✗'} No Console Errors: ${consoleErrors.length === 0 ? 'YES' : `${consoleErrors.length} errors`}`);
    
    if (overallSuccess) {
      console.log('\n🎉 ✓✓✓ E2E TEST PASSED ✓✓✓ 🎉');
    } else {
      console.log('\n❌ ✗✗✗ E2E TEST FAILED ✗✗✗ ❌');
    }
    
    // Screenshot
    await page.screenshot({ path: '/tmp/e2e-final.png', fullPage: true });
    console.log('\n✓ Screenshot saved to /tmp/e2e-final.png');
    
    return {
      success: overallSuccess,
      checks: {
        loginPageLoads: true,
        authSuccessful: authSuccess,
        redirectedFromLogin,
        apiWorking: apiSuccess,
        dashboardContentLoaded: hasDashboardContent,
        noConsoleErrors: consoleErrors.length === 0
      },
      finalUrl: currentUrl,
      authCallsSuccessful: successfulAuthCalls.length,
      apiCallsSuccessful: successfulApiCalls.length,
      apiCallsFailed: failedApiCalls.length,
      consoleErrors: consoleErrors.length
    };
    
  } catch (error) {
    console.log(`\n❌ ERROR: ${error.message}`);
    try {
      await page.screenshot({ path: '/tmp/e2e-error.png' });
    } catch (e) {}
    return { success: false, error: error.message };
  } finally {
    await page.close();
    await browser.close();
  }
}

runE2ETest().then(r => {
  console.log('\n=== TEST RESULT ===');
  console.log(JSON.stringify(r, null, 2));
  process.exit(r.success ? 0 : 1);
});
