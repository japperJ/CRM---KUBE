import { chromium } from 'playwright';

(async () => {
  console.log('🚀 Starting Add Activity Button test...');
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  try {
    console.log('📍 Navigating to http://localhost:8080/');
    await page.goto('http://localhost:8080/', { 
      waitUntil: 'networkidle', 
      timeout: 15000 
    });

    // Wait for dashboard to load
    await page.waitForTimeout(2000);

    console.log('\n=== PAGE INFO ===');
    console.log('URL:', page.url());
    console.log('Title:', await page.title());

    // Take screenshot of initial page
    console.log('\n=== TAKING INITIAL SCREENSHOT ===');
    await page.screenshot({ 
      path: '/tmp/dashboard-initial.png', 
      fullPage: true 
    });
    console.log('✓ Initial screenshot saved to /tmp/dashboard-initial.png');

    // Check for Quick Actions section
    console.log('\n=== CHECKING QUICK ACTIONS SECTION ===');
    const quickActionsTitle = await page.locator('text=Quick Actions').count();
    console.log(`Quick Actions section found: ${quickActionsTitle > 0 ? 'YES' : 'NO'}`);

    // Find the Add Activity button
    console.log('\n=== FINDING ADD ACTIVITY BUTTON ===');
    const addActivityButton = page.locator('button:has-text("Add Activity")');
    const buttonCount = await addActivityButton.count();
    console.log(`Add Activity button count: ${buttonCount}`);

    if (buttonCount === 0) {
      console.error('❌ Add Activity button NOT found!');
      throw new Error('Add Activity button not found');
    }

    const buttonVisible = await addActivityButton.first().isVisible();
    console.log(`Add Activity button visible: ${buttonVisible ? 'YES' : 'NO'}`);

    if (!buttonVisible) {
      console.error('❌ Add Activity button is not visible!');
      throw new Error('Add Activity button not visible');
    }

    console.log('✅ Add Activity button found and visible');

    // Click the Add Activity button
    console.log('\n=== CLICKING ADD ACTIVITY BUTTON ===');
    await addActivityButton.first().click();
    console.log('✓ Clicked Add Activity button');

    // Wait for dialog to appear
    await page.waitForTimeout(1000);

    // Check if dialog opened
    console.log('\n=== CHECKING DIALOG ===');
    const dialogTitle = page.locator('text=New Activity');
    const dialogVisible = await dialogTitle.count() > 0;
    console.log(`New Activity dialog visible: ${dialogVisible ? 'YES' : 'NO'}`);

    if (!dialogVisible) {
      console.error('❌ New Activity dialog did NOT open!');
      throw new Error('Dialog did not open');
    }

    console.log('✅ New Activity dialog opened successfully');

    // Take screenshot of opened dialog
    console.log('\n=== TAKING DIALOG SCREENSHOT ===');
    await page.screenshot({ 
      path: '/tmp/dashboard-activity-dialog.png', 
      fullPage: true 
    });
    console.log('✓ Dialog screenshot saved to /tmp/dashboard-activity-dialog.png');

    // Check for form elements in dialog
    console.log('\n=== CHECKING FORM ELEMENTS ===');
    const typeField = await page.locator('#type').count();
    const subjectField = await page.locator('#subject').count();
    const descriptionField = await page.locator('#description').count();
    
    console.log(`Type field found: ${typeField > 0 ? 'YES' : 'NO'}`);
    console.log(`Subject field found: ${subjectField > 0 ? 'YES' : 'NO'}`);
    console.log(`Description field found: ${descriptionField > 0 ? 'YES' : 'NO'}`);

    if (typeField === 0 || subjectField === 0 || descriptionField === 0) {
      console.error('❌ Some form fields are missing!');
      throw new Error('Form fields missing');
    }

    console.log('✅ All expected form fields are present');

    // Try filling in the form
    console.log('\n=== FILLING FORM ===');
    await page.locator('#type').selectOption('call');
    await page.locator('#subject').fill('Test Activity from Quick Action');
    await page.locator('#description').fill('This is a test activity created from the Quick Actions button');
    console.log('✓ Form fields filled');

    // Take screenshot with filled form
    await page.screenshot({ 
      path: '/tmp/dashboard-activity-filled.png', 
      fullPage: true 
    });
    console.log('✓ Filled form screenshot saved to /tmp/dashboard-activity-filled.png');

    // Click Cancel to close the dialog (not creating actual data in test)
    console.log('\n=== CLOSING DIALOG ===');
    const cancelButton = page.locator('button:has-text("Cancel")');
    const cancelExists = await cancelButton.count() > 0;
    console.log(`Cancel button found: ${cancelExists ? 'YES' : 'NO'}`);
    
    if (cancelExists) {
      await cancelButton.click();
      await page.waitForTimeout(500);
      
      // Verify dialog closed
      const dialogStillVisible = await dialogTitle.count() > 0;
      console.log(`Dialog closed: ${!dialogStillVisible ? 'YES' : 'NO'}`);
      
      if (dialogStillVisible) {
        console.error('❌ Dialog did not close!');
      } else {
        console.log('✅ Dialog closed successfully');
      }
    }

    console.log('\n✅✅✅ ALL TESTS PASSED ✅✅✅');
    console.log('The Add Activity button in Quick Actions is working correctly!');

  } catch (error) {
    console.error('\n❌ ERROR during test:', error.message);
    await page.screenshot({ path: '/tmp/dashboard-error.png' });
    console.log('Error screenshot saved to /tmp/dashboard-error.png');
    process.exit(1);
  } finally {
    await browser.close();
    console.log('\n🏁 Test complete');
  }
})();
