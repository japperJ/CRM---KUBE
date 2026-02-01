const { chromium } = require('playwright');

async function runE2ETest() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  
  const consoleErrors = [];
  const networkErrors = [];
  const apiCalls = [];
  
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
  });
  
  try {
    // Step 1: Load login page
    console.log('\n=== STEP 1: Navigate to Login Page ===');
    await page.goto('http://localhost', { waitUntil: 'domcontentloaded' });
    console.log('✓ Login page loaded');
    console.log(`  URL: ${page.url()}`);
    
    // Wait for page to fully render
    await page.waitForTimeout(1000);
    
    // Step 2: Check form structure
    console.log('\n=== STEP 2: Inspect Form Structure ===');
    
    // Try to find email input by multiple selectors
    const emailSelectors = [
      '#email',
      'input[type="email"]',
      'input[name="email"]',
      'input[placeholder*="email" i]'
    ];
    
    let emailInput = null;
    for (const selector of emailSelectors) {
      emailInput = await page.$(selector);
      if (emailInput) {
        console.log(`✓ Email input found: ${selector}`);
        break;
      }
    }
    
    const passwordSelectors = [
      '#password',
      'input[type="password"]',
      'input[name="password"]'
    ];
    
    let passwordInput = null;
    for (const selector of passwordSelectors) {
      passwordInput = await page.$(selector);
      if (passwordInput) {
        console.log(`✓ Password input found: ${selector}`);
        break;
      }
    }
    
    const submitSelectors = [
      'button[type="submit"]',
      'button:has-text("Sign In")',
      'button:has-text("Login")',
      'button:has-text("sign in" i)'
    ];
    
    let submitButton = null;
    for (const selector of submitSelectors) {
      submitButton = await page.$(selector);
      if (submitButton) {
        console.log(`✓ Submit button found: ${selector}`);
        break;
      }
    }
    
    if (!emailInput || !passwordInput || !submitButton) {
      console.log('\n⚠ Some form elements not found, inspecting page structure...');
      const html = await page.content();
      const forms = html.match(/<form[^>]*>/g) || [];
      console.log(`  Forms found: ${forms.length}`);
      
      // Try a more aggressive approach - use getByRole
      const inputs = await page.locator('input').all();
      console.log(`  Total inputs on page: ${inputs.length}`);
    }
    
    // Step 3: Fill form using evaluate
    console.log('\n=== STEP 3: Fill Login Form ===');
    
    const loginResult = await page.evaluate(() => {
      const emailInput = document.querySelector('input[type="email"]');
      const passwordInput = document.querySelector('input[type="password"]');
      
      if (emailInput) {
        emailInput.value = 'admin@crm.local';
        emailInput.dispatchEvent(new Event('input', { bubbles: true }));
        emailInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
      
      if (passwordInput) {
        passwordInput.value = 'Admin123!';
        passwordInput.dispatchEvent(new Event('input', { bubbles: true }));
        passwordInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
      
      return {
        emailFilled: !!emailInput,
        passwordFilled: !!passwordInput,
        emailValue: emailInput?.value,
        passwordValue: passwordInput?.value
      };
    });
    
    console.log(`✓ Form filled via evaluate:`);
    console.log(`  Email: ${loginResult.emailFilled ? 'YES' : 'NO'}`);
    console.log(`  Password: ${loginResult.passwordFilled ? 'YES' : 'NO'}`);
    
    // Step 4: Click submit button
    console.log('\n=== STEP 4: Submit Login Form ===');
    
    const navigationPromise = page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 20000 }).catch(() => null);
    
    await page.evaluate(() => {
      const btn = document.querySelector('button[type="submit"]');
      if (btn) btn.click();
    });
    console.log('✓ Submit button clicked');
    
    await navigationPromise;
    
    // Step 5: Check result
    console.log('\n=== STEP 5: Verify Login Result ===');
    
    const currentUrl = page.url();
    console.log(`  Current URL: ${currentUrl}`);
    console.log(`  Redirected from login: ${!currentUrl.includes('login')}`);
    
    // Wait for content
    await page.waitForTimeout(2000);
    
    const bodyText = await page.textContent('body');
    console.log(`  Page content length: ${bodyText?.length || 0} characters`);
    
    // Step 6: Console errors
    console.log('\n=== STEP 6: Console Errors ===');
    if (consoleErrors.length === 0) {
      console.log('✓ No console errors');
    } else {
      console.log(`✗ Found ${consoleErrors.length} console errors:`);
      consoleErrors.slice(0, 3).forEach((err, i) => {
        console.log(`  ${i + 1}. ${err.substring(0, 80)}`);
      });
    }
    
    // Step 7: API calls
    console.log('\n=== STEP 7: API Calls ===');
    const successful = apiCalls.filter(c => c.status < 400);
    const failed = apiCalls.filter(c => c.status >= 400);
    
    console.log(`Total: ${apiCalls.length}`);
    console.log(`  ✓ Successful: ${successful.length}`);
    console.log(`  ✗ Failed: ${failed.length}`);
    
    if (successful.length > 0) {
      console.log('  Successful calls:');
      successful.forEach(c => {
        const ep = c.url.split('/api/').pop();
        console.log(`    ${c.status} ${ep}`);
      });
    }
    
    // Final decision
    console.log('\n=== FINAL RESULT ===');
    const passed = successful.length > 0 && !currentUrl.includes('login');
    console.log(passed ? '✓ E2E TEST PASSED' : '✗ E2E TEST FAILED');
    
    // Screenshot
    await page.screenshot({ path: '/tmp/e2e-final.png' });
    
    return {
      success: passed,
      url: currentUrl,
      consoleErrors: consoleErrors.length,
      apiSuccessful: successful.length,
      apiFailed: failed.length
    };
    
  } catch (error) {
    console.log(`\n✗ ERROR: ${error.message}`);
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
  console.log('\n=== RESULT ===');
  console.log(JSON.stringify(r, null, 2));
});
