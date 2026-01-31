import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  await page.goto('http://localhost:8080/activities', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);

  console.log('\n=== MAIN CONTENT AREA ===');
  const mainContent = await page.evaluate(() => {
    const main = document.querySelector('main');
    return {
      exists: !!main,
      html: main?.innerHTML,
      textContent: main?.textContent?.substring(0, 500)
    };
  });
  console.log('Main exists:', mainContent.exists);
  console.log('Main text content:', mainContent.textContent);
  console.log('\nMain HTML (first 1000 chars):');
  console.log(mainContent.html?.substring(0, 1000));

  // Check if Activities component loaded
  console.log('\n=== CHECKING FOR ACTIVITIES COMPONENT ===');
  const hasActivitiesHeader = await page.locator('h1:has-text("Activities")').count();
  console.log('Activities header found:', hasActivitiesHeader);

  const hasTable = await page.locator('table').count();
  console.log('Table elements found:', hasTable);

  const allH1 = await page.locator('h1').all();
  console.log('\nAll H1 tags on page:');
  for (const h1 of allH1) {
    console.log(' -', await h1.textContent());
  }

  // Check for any React error boundaries
  const errorBoundary = await page.locator('text="Something went wrong"').count();
  console.log('\nReact error boundary:', errorBoundary);

  await browser.close();
})();
