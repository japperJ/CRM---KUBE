# UI-Guard (Playwright) Skill

Automated Playwright test enforcement for UI code changes.

## Overview

UI-Guard is an OpenCode skill that automatically detects UI code changes and runs Playwright tests to prevent broken UI from reaching production. It acts as a CI-minded coding agent that enforces testing discipline.

## Features

- ✅ **Automatic UI change detection** via git diff
- ✅ **Smart pattern matching** for UI-critical files
- ✅ **Comprehensive test execution** with HTML reports
- ✅ **Fail-hard approach** - stops on test failures
- ✅ **Visual regression handling** - asks before updating snapshots
- ✅ **Flaky test detection** with retry logic
- ✅ **Artifact collection** - reports, traces, screenshots

## Quick Start

### Installation

1. Copy this skill directory to your project's `.opencode/skills/` directory:

```bash
cp -r ui-guard-playwright /path/to/your/project/.opencode/skills/
```

2. Ensure Playwright is installed in your project:

```bash
npm install -D @playwright/test
npx playwright install --with-deps
```

### Usage

#### Manual Triggers

```bash
# Check last commit for UI changes and run tests
/ui-guard check-commit

# Run tests before applying edits
/ui-guard pre-edit

# Update visual snapshots (with confirmation)
/ui-guard update-snapshots
```

#### Automatic Triggers

The skill auto-triggers when editing files matching:

- `src/components/**/*.{ts,tsx,js,jsx}`
- `src/pages/**/*.{ts,tsx,js,jsx}`
- `src/routes/**/*.{ts,tsx,js,jsx}`
- `src/styles/**/*.{css,scss,sass,less}`
- `app/**/*.{ts,tsx,js,jsx}`

## Configuration

### Watched File Patterns

Customize the patterns in `SKILL.md`:

```yaml
triggers:
  - type: auto
    pattern: ".*\\.(tsx?|jsx?)$"
    paths: ['src/components/**', 'src/pages/**']
```

### Playwright Configuration

Create `playwright.config.ts` in your project root:

```typescript
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  reporter: [['html'], ['line']],
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
});
```

## Workflow

```
┌─────────────────────────────────────┐
│ Code Change Detected                │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│ Run: git diff --name-only           │
└──────────────┬──────────────────────┘
               │
               ▼
     ┌─────────────────────┐
     │ UI Files Changed?   │
     └─────┬──────────┬────┘
           │ NO       │ YES
           │          │
           ▼          ▼
    ┌──────────┐  ┌──────────────────┐
    │ Proceed  │  │ Install Browsers │
    └──────────┘  └────────┬─────────┘
                           │
                           ▼
                  ┌─────────────────────┐
                  │ npx playwright test │
                  └────────┬────────────┘
                           │
                  ┌────────┴────────┐
                  │ PASS       FAIL │
                  ▼                 ▼
         ┌────────────┐    ┌──────────────┐
         │ Proceed ✅ │    │ STOP ❌      │
         └────────────┘    │ Show Report  │
                           │ Request Fix  │
                           └──────────────┘
```

## Examples

### Example 1: Successful Test Run

```
User: "Update the button color in Header.tsx"

UI-Guard:
🔍 Detecting UI changes...
   Changed: src/components/Header.tsx

🧪 Running Playwright tests...
   ✓ tests/e2e/header.spec.ts (3 tests passed)
   ✓ tests/e2e/navigation.spec.ts (5 tests passed)

✅ All Playwright tests passed!
📊 HTML Report: playwright-report/index.html

Proceeding with button color update...
```

### Example 2: Test Failure

```
User: "Modify the login form validation"

UI-Guard:
🔍 Detecting UI changes...
   Changed: src/pages/LoginPage.tsx

🧪 Running Playwright tests...
   ✓ tests/e2e/auth/register.spec.ts (2 tests passed)
   ✗ tests/e2e/auth/login.spec.ts (1 test failed)

❌ Playwright tests FAILED!

Failed specs:
• tests/e2e/auth/login.spec.ts:15:5
  Expected button to be enabled after form fill
  Locator: role=button[name="Login"]
  Expected: enabled
  Received: disabled

🛑 STOP all further edits.

📊 View report: npx playwright show-report
🔍 View trace: test-results/login-spec-ts/trace.zip

⚠️  Fix the failing test before proceeding.
```

### Example 3: Visual Regression

```
User: "Update the dashboard layout"

UI-Guard:
🔍 Detecting UI changes...
   Changed: src/pages/DashboardPage.tsx

🧪 Running Playwright tests...
   ✓ tests/e2e/dashboard/stats.spec.ts (4 tests passed)
   ⚠️  tests/e2e/dashboard/layout.spec.ts (visual diff)

⚠️  Visual regression detected!

Screenshot differs from baseline:
• dashboard-layout.png
  - Expected: 1920x1080 baseline
  - Actual: 1920x1080 current
  - Diff: 156 pixels changed

🤔 Review the visual diff in the HTML report.

Do you want to update snapshots?
   - Reply "update snapshots" to accept changes
   - Reply "fix ui" to revert visual changes
```

## Troubleshooting

### Tests are flaky (pass/fail inconsistently)

UI-Guard will suggest fixes:

```
⚠️  Flaky test detected: login.spec.ts

Suggested fixes:
1. Use explicit waits:
   await expect(page.locator('.result')).toBeVisible();

2. Improve locators:
   // Bad: .btn-primary:nth-child(2)
   // Good: page.getByRole('button', { name: 'Submit' })

3. Wait for network idle:
   await page.goto('url', { waitUntil: 'networkidle' });
```

### Browsers not installed

```
❌ Error: Playwright browsers not installed

Run: npx playwright install --with-deps
```

### Tests timeout

```
❌ Test timeout after 30000ms

Suggested fixes:
1. Increase timeout in playwright.config.ts:
   use: { timeout: 60000 }

2. Check if dev server is running:
   webServer: { url: 'http://localhost:3000' }
```

## Integration with CI/CD

### GitHub Actions

Add to `.github/workflows/ui-tests.yml`:

```yaml
name: UI Tests

on:
  pull_request:
    paths:
      - 'src/**/*.tsx'
      - 'src/**/*.jsx'

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - run: npx playwright install --with-deps
      - run: npx playwright test
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: playwright-report
          path: playwright-report/
```

## Best Practices

1. **Write tests alongside components** - colocate tests with UI code
2. **Use semantic locators** - prefer `getByRole()` over CSS selectors
3. **Keep tests fast** - mock API calls, use parallelization
4. **Fail fast** - run smoke tests first, comprehensive tests after
5. **Update snapshots intentionally** - never auto-update without review

## License

MIT - OpenCode Community Skill

## Contributing

Contributions welcome! Please submit issues and pull requests to the OpenCode skills repository.

## Version History

- **1.0.0** (2026-01-28): Initial release
  - Core UI change detection
  - Playwright test enforcement
  - HTML report generation
  - Flaky test detection
  - Visual regression handling
