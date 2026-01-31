import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  console.log('🚀 Navigating to Activities page...');
  try {
    await page.goto('http://localhost:5175/activities', { waitUntil: 'networkidle', timeout: 10000 });
  } catch (e) {
    console.log('⚠️  Navigation timeout, continuing anyway...');
  }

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
  for (let i = 0; i < editButtons.length; i++) {
    const visible = await editButtons[i].isVisible();
    console.log(`  Edit button ${i + 1} visible: ${visible}`);
  }
  
  // Check for Delete buttons
  const deleteButtons = await page.locator('button:has-text("Delete")').all();
  console.log(`✓ "Delete" buttons found: ${deleteButtons.length}`);
  for (let i = 0; i < deleteButtons.length; i++) {
    const visible = await deleteButtons[i].isVisible();
    console.log(`  Delete button ${i + 1} visible: ${visible}`);
  }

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
        position: styles.position,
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
    console.log(`    color: ${style.color}`);
    console.log(`    backgroundColor: ${style.backgroundColor}`);
  });

  console.log('\n=== TAKING SCREENSHOTS ===');
  
  // Full page screenshot
  await page.screenshot({ path: '/mnt/c/rep/ohmy/activities-full.png', fullPage: true });
  console.log('✓ Full page screenshot: /mnt/c/rep/ohmy/activities-full.png');
  
  // Viewport screenshot
  await page.screenshot({ path: '/mnt/c/rep/ohmy/activities-viewport.png' });
  console.log('✓ Viewport screenshot: /mnt/c/rep/ohmy/activities-viewport.png');

  console.log('\n=== TESTING BUTTON CLICK ===');
  try {
    // Try to click the Add Activity button
    const addBtn = await page.locator('button:has-text("Add Activity")').first();
    if (await addBtn.isVisible()) {
      await addBtn.click();
      console.log('✓ "Add Activity" button clicked successfully');
      await page.waitForTimeout(500);
      
      // Take screenshot after click
      await page.screenshot({ path: '/mnt/c/rep/ohmy/activities-after-click.png', fullPage: true });
      console.log('✓ Screenshot after click: /mnt/c/rep/ohmy/activities-after-click.png');
    } else {
      console.log('✗ "Add Activity" button not visible for clicking');
    }
  } catch (e) {
    console.log(`⚠️  Could not click button: ${e.message}`);
  }

  console.log('\n=== COMPARING WITH CONTACTS PAGE ===');
  try {
    await page.goto('http://localhost:5175/contacts', { waitUntil: 'networkidle', timeout: 10000 });
    await page.waitForTimeout(1000);
    
    const contactButtons = await page.locator('button').all();
    console.log(`✓ Contacts page buttons found: ${contactButtons.length}`);
    
    const contactAddBtn = await page.locator('button:has-text("Add Contact")').first();
    const contactAddVisible = await contactAddBtn.isVisible().catch(() => false);
    console.log(`✓ "Add Contact" button visible: ${contactAddVisible}`);
    
    await page.screenshot({ path: '/mnt/c/rep/ohmy/contacts-full.png', fullPage: true });
    console.log('✓ Contacts page screenshot: /mnt/c/rep/ohmy/contacts-full.png');
  } catch (e) {
    console.log(`⚠️  Could not test contacts page: ${e.message}`);
  }

  console.log('\n=== TEST COMPLETE ===');
  await browser.close();
})();
