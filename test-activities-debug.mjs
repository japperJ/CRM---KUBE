import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  console.log('🚀 Navigating to Activities page...');
  await page.goto('http://localhost:5175/activities', { waitUntil: 'domcontentloaded' });

  await page.waitForTimeout(3000);

  // Get page content
  const content = await page.content();
  console.log('Page HTML length:', content.length);
  console.log('First 1000 chars:', content.substring(0, 1000));
  
  // Get body text
  const bodyText = await page.textContent('body');
  console.log('\nBody text (first 500 chars):', bodyText?.substring(0, 500));
  
  // Check for specific elements
  const hasLogin = await page.locator('input[type="password"]').count();
  console.log('\nPassword inputs found:', hasLogin);
  
  const hasActivities = await page.locator('text=Activities').count();
  console.log('Elements with "Activities" text:', hasActivities);
  
  const hasButtons = await page.locator('button').count();
  console.log('Buttons found:', hasButtons);
  
  // Get all text content
  const allText = await page.evaluate(() => document.body.innerText);
  console.log('\nFull page text:\n', allText);

  await browser.close();
})();
