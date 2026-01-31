import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  console.log('Navigating to http://localhost:8080...');
  await page.goto('http://localhost:8080', { waitUntil: 'networkidle' });

  const title = await page.title();
  console.log('Page title:', title);

  const consoleMessages = [];
  page.on('console', msg => consoleMessages.push(`${msg.type()}: ${msg.text()}`));
  
  await page.waitForTimeout(2000);

  console.log('\n=== Console Messages ===');
  consoleMessages.forEach(msg => console.log(msg));

  console.log('\n=== Checking CSS Loading ===');
  const stylesheets = await page.evaluate(() => {
    return Array.from(document.styleSheets).map(sheet => {
      try {
        return {
          href: sheet.href,
          rules: sheet.cssRules?.length || 0
        };
      } catch (e) {
        return { href: sheet.href, error: 'Cannot access' };
      }
    });
  });
  console.log('Stylesheets:', JSON.stringify(stylesheets, null, 2));

  console.log('\n=== Checking Tailwind Classes ===');
  const hasClasses = await page.evaluate(() => {
    const elements = document.querySelectorAll('[class*="bg-"], [class*="text-"], [class*="p-"], [class*="m-"]');
    return {
      count: elements.length,
      samples: Array.from(elements).slice(0, 3).map(el => ({
        tag: el.tagName,
        classes: el.className
      }))
    };
  });
  console.log('Elements with Tailwind classes:', JSON.stringify(hasClasses, null, 2));

  console.log('\n=== Checking Computed Styles ===');
  const computedStyles = await page.evaluate(() => {
    const button = document.querySelector('button');
    if (button) {
      const styles = window.getComputedStyle(button);
      return {
        tag: 'button',
        classes: button.className,
        backgroundColor: styles.backgroundColor,
        color: styles.color,
        padding: styles.padding,
        borderRadius: styles.borderRadius
      };
    }
    return null;
  });
  console.log('Sample button styles:', JSON.stringify(computedStyles, null, 2));

  await page.screenshot({ path: '/mnt/c/rep/ohmy/frontend-screenshot.png', fullPage: true });
  console.log('\n=== Screenshot saved to /mnt/c/rep/ohmy/frontend-screenshot.png ===');

  await browser.close();
})();
