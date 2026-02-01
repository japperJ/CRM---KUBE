const { chromium } = require('playwright');

async function debugAuth() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  
  const requests = [];
  const responses = [];
  
  page.on('request', req => {
    requests.push({ method: req.method(), url: req.url() });
  });
  
  page.on('response', res => {
    responses.push({ status: res.status(), url: res.url() });
  });
  
  try {
    console.log('\n=== LOADING LOGIN PAGE ===');
    await page.goto('http://localhost', { waitUntil: 'domcontentloaded' });
    console.log('✓ Page loaded');
    
    // Fill form
    await page.evaluate(() => {
      const email = document.querySelector('input[type="email"]');
      const pass = document.querySelector('input[type="password"]');
      const org = document.querySelector('input[id="organizationId"]');
      
      if (email) email.value = 'admin@crm.local';
      if (pass) pass.value = 'Admin123!';
      if (org) org.value = '00000000-0000-0000-0000-000000000001';
      
      [email, pass, org].forEach(el => {
        if (el) {
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }
      });
    });
    
    console.log('\n=== SUBMITTING FORM ===');
    
    // Set up listener for new requests/responses
    const newRequests = [];
    const newResponses = [];
    
    page.on('request', req => {
      newRequests.push({ method: req.method(), url: req.url() });
    });
    
    page.on('response', res => {
      newResponses.push({ status: res.status(), url: res.url(), statusText: res.statusText() });
    });
    
    const navigationPromise = page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 10000 }).catch(() => null);
    
    await page.click('button[type="submit"]');
    console.log('✓ Form submitted');
    
    await navigationPromise;
    
    console.log('\n=== ALL REQUESTS MADE ===');
    newRequests.forEach((req, i) => {
      console.log(`${i + 1}. ${req.method} ${req.url}`);
    });
    
    console.log('\n=== ALL RESPONSES ===');
    newResponses.forEach((res, i) => {
      const status = res.status < 400 ? '✓' : '✗';
      const url = res.url.replace(/\?.+$/, '?...');
      console.log(`${i + 1}. ${status} ${res.status} ${url}`);
    });
    
    console.log(`\n=== FINAL URL ===`);
    console.log(page.url());
    
  } catch (error) {
    console.log(`Error: ${error.message}`);
  } finally {
    await page.close();
    await browser.close();
  }
}

debugAuth();
