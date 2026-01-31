import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  console.log('🚀 Navigating to Activities page...');
  await page.goto('http://localhost:5174/activities', { waitUntil: 'networkidle', timeout: 10000 });

  const title = await page.title();
  console.log(`✓ Page title: ${title}`);
  console.log(`✓ Page URL: ${page.url()}`);

  // Wait for page to fully render
  await page.waitForTimeout(2000);

  console.log('\n=== BUTTON VISIBILITY CHECK ===');
  const buttons = await page.locator('button').all();
  console.log(`✓ Total buttons found: ${buttons.length}`);

  for (let i = 0; i < buttons.length; i++) {
    const button = buttons[i];
    const text = await button.textContent();
    const isVisible = await button.isVisible();
    const boundingBox = await button.boundingBox();
    
    console.log(`\n  Button ${i + 1}: "${text?.trim()}"`);
    console.log(`    Visible: ${isVisible}`);
    if (boundingBox) {
      console.log(`    Position: x=${Math.round(boundingBox.x)}, y=${Math.round(boundingBox.y)}`);
      console.log(`    Size: ${Math.round(boundingBox.width)}x${Math.round(boundingBox.height)}`);
    }
  }

  console.log('\n=== SPECIFIC BUTTON CHECKS ===');
  
  // Check for "Add Activity" button
  const addActivityBtn = await page.locator('button:has-text("Add Activity")').first();
  const addActivityVisible = await addActivityBtn.isVisible().catch(() => false);
  console.log(`✓ "Add Activity" button visible: ${addActivityVisible}`);
  
  // Check for Edit buttons
  const editButtons = await page.locator('button:has-text("Edit")').all();
  console.log(`✓ "Edit" buttons found: ${editButtons.length}`);
  
  // Check for Delete buttons
  const deleteButtons = await page.locator('button:has-text("Delete")').all();
  console.log(`✓ "Delete" buttons found: ${deleteButtons.length}`);

  console.log('\n=== PAGE CONTENT CHECK ===');
  const bodyText = await page.textContent('body');
  console.log(`✓ Page contains "Activities": ${bodyText?.includes('Activities') || false}`);
  console.log(`✓ Page contains "Add Activity": ${bodyText?.includes('Add Activity') || false}`);
  console.log(`✓ Page contains "Actions": ${bodyText?.includes('Actions') || false}`);

  console.log('\n=== BUTTON COMPUTED STYLES ===');
  const buttonStyles = await page.evaluate(() => {
    const buttons = document.querySelectorAll('button');
    return Array.from(buttons).slice(0, 3).map(btn => {
      const styles = window.getComputedStyle(btn);
      return {
        text: btn.textContent?.trim().substring(0, 20),
        display: styles.display,
        visibility: styles.visibility,
        opacity: styles.opacity,
        width: styles.width,
        height: styles.height,
        color: styles.color,
        backgroundColor: styles.backgroundColor
      };
    });
  });
  console.log('Sample button styles:');
  buttonStyles.forEach((style, i) => {
    console.log(`\n  Button ${i + 1} (${style.text}):`);
    console.log(`    display: ${style.display}`);
    console.log(`    visibility: ${style.visibility}`);
    console.log(`    opacity: ${style.opacity}`);
    console.log(`    width: ${style.width}`);
    console.log(`    height: ${style.height}`);
  });

  console.log('\n=== TAKING SCREENSHOTS ===');
  
  // Ensure /tmp directory exists
  const screenshotDir = '/tmp';
  
  // Full page screenshot
  const fullPath = path.join(screenshotDir, 'activities-full.png');
  await page.screenshot({ path: fullPath, fullPage: true });
  console.log(`✓ Full page screenshot: ${fullPath}`);
  
  // Viewport screenshot
  const viewportPath = path.join(screenshotDir, 'activities-viewport.png');
  await page.screenshot({ path: viewportPath });
  console.log(`✓ Viewport screenshot: ${viewportPath}`);

  console.log('\n=== TESTING BUTTON CLICK ===');
  try {
    const addBtn = await page.locator('button:has-text("Add Activity")').first();
    if (await addBtn.isVisible()) {
      await addBtn.click();
      console.log('✓ "Add Activity" button clicked successfully');
      await page.waitForTimeout(500);
      
      const clickPath = path.join(screenshotDir, 'activities-after-click.png');
      await page.screenshot({ path: clickPath, fullPage: true });
      console.log(`✓ Screenshot after click: ${clickPath}`);
    } else {
      console.log('✗ "Add Activity" button not visible for clicking');
    }
  } catch (e) {
    console.log(`⚠️  Could not click button: ${e.message}`);
  }

  console.log('\n=== COMPARING WITH CONTACTS PAGE ===');
  try {
    await page.goto('http://localhost:5174/contacts', { waitUntil: 'networkidle', timeout: 10000 });
    await page.waitForTimeout(1000);
    
    const contactButtons = await page.locator('button').all();
    console.log(`✓ Contacts page buttons found: ${contactButtons.length}`);
    
    const contactAddBtn = await page.locator('button:has-text("Add Contact")').first();
    const contactAddVisible = await contactAddBtn.isVisible().catch(() => false);
    console.log(`✓ "Add Contact" button visible: ${contactAddVisible}`);
    
    const contactPath = path.join(screenshotDir, 'contacts-full.png');
    await page.screenshot({ path: contactPath, fullPage: true });
    console.log(`✓ Contacts page screenshot: ${contactPath}`);
  } catch (e) {
    console.log(`⚠️  Could not test contacts page: ${e.message}`);
  }

  console.log('\n=== TEST COMPLETE ===');
  console.log(`\n✅ All screenshots saved to ${screenshotDir}`);
  
  await browser.close();
})();
