import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  // Collect console logs
  const logs = [];
  page.on('console', msg => logs.push(`[${msg.type()}] ${msg.text()}`));
  
  // Collect errors
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));

  await page.goto('http://localhost:8080/activities', { waitUntil: 'networkidle' });
  await page.waitForTimeout(3000);

  console.log('\n=== CONSOLE LOGS ===');
  logs.forEach(log => console.log(log));

  console.log('\n=== PAGE ERRORS ===');
  errors.forEach(err => console.log(err));

  console.log('\n=== REACT ROOT CHECK ===');
  const reactCheck = await page.evaluate(() => {
    const root = document.getElementById('root');
    return {
      exists: !!root,
      innerHTML: root?.innerHTML.substring(0, 500),
      childCount: root?.children.length
    };
  });
  console.log(JSON.stringify(reactCheck, null, 2));

  console.log('\n=== LOOKING FOR BUTTON COMPONENT ===');
  const btnCheck = await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    return buttons.map(b => ({
      tag: b.tagName,
      className: b.className,
      text: b.textContent,
      parentTag: b.parentElement?.tagName,
      parentClass: b.parentElement?.className
    }));
  });
  console.log(JSON.stringify(btnCheck, null, 2));

  // Check if icons are loading
  console.log('\n=== CHECKING ICONS ===');
  const iconCheck = await page.evaluate(() => {
    const svgs = document.querySelectorAll('svg');
    return {
      svgCount: svgs.length,
      icons: Array.from(svgs).slice(0, 5).map(svg => svg.className)
    };
  });
  console.log(JSON.stringify(iconCheck, null, 2));

  await browser.close();
})();
