import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  const consoleMessages = [];
  const errorMessages = [];
  
  page.on('console', msg => {
    consoleMessages.push(`[${msg.type()}] ${msg.text()}`);
  });
  
  page.on('pageerror', err => {
    errorMessages.push(err.toString());
  });

  console.log('🚀 Navigating to Activities page...');
  await page.goto('http://localhost:5175/activities', { waitUntil: 'domcontentloaded' });

  await page.waitForTimeout(3000);

  console.log('\n=== CONSOLE MESSAGES ===');
  consoleMessages.forEach(msg => console.log(msg));
  
  console.log('\n=== PAGE ERRORS ===');
  errorMessages.forEach(err => console.log(err));
  
  // Check root element
  const rootContent = await page.evaluate(() => {
    const root = document.getElementById('root');
    return {
      exists: !!root,
      innerHTML: root?.innerHTML?.substring(0, 200),
      children: root?.children?.length,
      textContent: root?.textContent?.substring(0, 100)
    };
  });
  
  console.log('\n=== ROOT ELEMENT ===');
  console.log(JSON.stringify(rootContent, null, 2));

  await browser.close();
})();
