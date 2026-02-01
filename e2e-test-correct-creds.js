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
      if (orgInput) console.log('✓ Organization ID field found');
    }
    
    // Step 3: Fill form with actual credentials
    console.log('\n=== STEP 3: Submit Login Form ===');
    
    const correctOrgId = '00000000-0000-0000-0000-000000000001';
    const correctEmail = 'admin@crm.local';
    const correctPassword = 'Admin123!';
    
    // Fill form using Playwright's fill
    await page.fill('#email', correctEmail);
    console.log(`✓ Email entered: ${correctEmail}`);
    
    await page.fill('#password', correctPassword);
    console.log('✓ Password entered');
    
    // Update org ID to the correct one
    await page.fill('#organizationId', correctOrgId);
    console.log(`✓ Organization ID set to: ${correctOrgId}`);
    
    await page.waitForTimeout(500);
    
    // Submit form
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
    console.log(`  Page content length: ${bodyText?.length || 0} characters`);
    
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
      failedAuthCalls.forEach(c => {
        const endpoint = c.url.split('/auth/')[1];
        console.log(`    ✗ ${c.status} /auth/${endpoint}`);
      });
    }
    
    // Step 6: Check API calls
    console.log('\n=== STEP 6: API Calls & Endpoints ===');
    const successfulApiCalls = apiCalls.filter(c => c.status < 400);
    const failedApiCalls = apiCalls.filter(c => c.status >= 400);
    
    console.log(`Total API calls: ${apiCalls.length}`);
    console.log(`  ✓ Successful (2xx): ${successfulApiCalls.length}`);
    console.log(`  ✗ Failed (4xx/5xx): ${failedApiCalls.length}`);
    
    if (successfulApiCalls.length > 0) {
      console.log('  Successful API calls:');
      const seen = new Set();
      successfulApiCalls.forEach(c => {
        const endpoint = c.url.split('/api/')[1];
        const key = `${c.status} ${endpoint}`;
        if (!seen.has(key) && seen.size < 10) {
          seen.add(key);
          console.log(`    ✓ ${c.status} /api/${endpoint}`);
        }
      });
    } else {
      console.log('  No successful API calls');
    }
    
    // Step 7: Console errors
    console.log('\n=== STEP 7: Console & Network Errors ===');
    if (consoleErrors.length === 0) {
      console.log('✓ No console errors');
    } else {
      console.log(`✗ ${consoleErrors.length} console errors found:`);
      consoleErrors.slice(0, 3).forEach((err, i) => {
        console.log(`  ${i + 1}. ${err.substring(0, 80)}`);
      });
    }
    
    // Step 8: Dashboard content check
    console.log('\n=== STEP 8: Dashboard Content Check ===');
    
    const hasDashboardContent = bodyText && bodyText.length > 200 && !currentUrl.includes('login');
    if (hasDashboardContent) {
      console.log('✓ Dashboard HTML content loaded (200+ chars)');
    } else if (bodyText && bodyText.length > 100) {
      console.log('⚠ Minimal content loaded (100+ chars)');
    }
    
    const hasNav = await page.$('nav, [role="navigation"]');
    const hasMain = await page.$('main, [role="main"]');
    const hasSidebar = await page.$('aside, [role="complementary"], .sidebar');
    
    console.log(`${hasNav ? '✓' : '✗'} Navigation element: ${hasNav ? 'YES' : 'NO'}`);
    console.log(`${hasMain ? '✓' : '✗'} Main content area: ${hasMain ? 'YES' : 'NO'}`);
    console.log(`${hasSidebar ? '✓' : '✗'} Sidebar/layout: ${hasSidebar ? 'YES' : 'NO'}`);
    
    // Final decision
    console.log('\n=== ✅ E2E TEST SUMMARY ===');
    
    const allChecks = {
      'Login Page Loads': true,
      'Form Fields Found': emailInput && passwordInput && submitButton,
      'Credentials Submitted': successfulAuthCalls.length > 0,
      'Redirected to Dashboard': redirectedFromLogin,
      'API Calls Successful': successfulApiCalls.length > 0,
      'No Auth Failures': failedAuthCalls.length === 0,
      'No Console Errors': consoleErrors.length === 0,
      'Dashboard Content': hasDashboardContent
    };
    
    Object.entries(allChecks).forEach(([check, result]) => {
      const symbol = result ? '✓' : '✗';
      console.log(`${symbol} ${check}: ${result ? 'PASS' : 'FAIL'}`);
    });
    
    const overallSuccess = 
      redirectedFromLogin && 
      successfulAuthCalls.length > 0 &&
      (successfulApiCalls.length > 0 || hasDashboardContent) &&
      consoleErrors.length === 0;
    
    console.log(`\n${overallSuccess ? '🎉 SUCCESS 🎉' : '⚠️ ISSUES DETECTED'}`);
    if (overallSuccess) {
      console.log('✅ E2E TEST PASSED - Application flow is working!');
    } else {
      console.log('❌ E2E TEST FAILED - See details above');
    }
    
    // Screenshot
    await page.screenshot({ path: '/tmp/e2e-final.png', fullPage: true });
    console.log('\n✓ Screenshot saved to /tmp/e2e-final.png');
    
    return {
      success: overallSuccess,
      summary: allChecks,
      finalUrl: currentUrl,
      authCallsSuccessful: successfulAuthCalls.length,
      authCallsFailed: failedAuthCalls.length,
      apiCallsSuccessful: successfulApiCalls.length,
      apiCallsFailed: failedApiCalls.length,
      consoleErrorCount: consoleErrors.length
    };
    
  } catch (error) {
    console.log(`\n❌ TEST ERROR: ${error.message}`);
    try {
      await page.screenshot({ path: '/tmp/e2e-error.png' });
      console.log('✓ Error screenshot saved');
    } catch (e) {
      // ignore
    }
    return { success: false, error: error.message };
  } finally {
    await page.close();
    await browser.close();
  }
}

runE2ETest().then(r => {
  console.log('\n=== FINAL RESULT ===');
  console.log(JSON.stringify(r, null, 2));
  process.exit(r.success ? 0 : 1);
});
