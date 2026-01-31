# UI-Guard Playwright Skill - Quick Reference

## 📦 What You Got

A complete OpenCode skill package for enforcing Playwright tests on UI changes.

## 📂 File Structure

```
/mnt/c/REP/ohmy2/.opencode/skills/ui-guard-playwright/
├── SKILL.md              # Main skill definition (YAML front matter + docs)
├── README.md             # Comprehensive usage guide
├── ui-guard.sh           # Standalone bash script for CI/git hooks
├── install-hook.sh       # Git pre-commit hook installer
└── QUICKREF.md          # This file
```

## 🚀 Quick Start

### Option 1: Use as Git Pre-Commit Hook

```bash
# Install the hook
cd /mnt/c/REP/ohmy2/.opencode/skills/ui-guard-playwright
bash install-hook.sh

# Test it
bash ui-guard.sh
```

Now every `git commit` will:

1. Check for UI file changes
2. Run Playwright tests if UI changed
3. Block commit if tests fail

### Option 2: Use in CI/CD

Add to `.github/workflows/ui-tests.yml`:

```yaml
name: UI Tests

on:
  pull_request:
    paths:
      - 'src/**/*.tsx'
      - 'src/**/*.jsx'
      - 'src/**/*.ts'
      - 'src/**/*.js'

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
      - run: npm ci
      - run: npx playwright install --with-deps
      - run: bash .opencode/skills/ui-guard-playwright/ui-guard.sh
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: playwright-report
          path: playwright-report/
```

### Option 3: Use as OpenCode Skill (if OpenCode CLI is configured)

```bash
# Manual trigger
/ui-guard check-commit

# Auto-triggers when editing UI files
# (requires OpenCode agent integration)
```

## 🎯 What It Does

```mermaid
graph TD
    A[Code Change] --> B{UI files changed?}
    B -->|No| C[Skip tests ✓]
    B -->|Yes| D[Install browsers]
    D --> E[Run Playwright tests]
    E --> F{Tests pass?}
    F -->|Yes| G[Proceed ✓]
    F -->|No| H[STOP ✋<br/>Show report<br/>Block commit]
```

## 📋 Watched Files

The skill monitors these paths:

- `src/components/**/*.{ts,tsx,js,jsx}`
- `src/pages/**/*.{ts,tsx,js,jsx}`
- `src/routes/**/*.{ts,tsx,js,jsx}`
- `src/styles/**/*.{css,scss,sass,less}`
- `app/**/*.{ts,tsx,js,jsx}`
- `public/**/*.html`

## 🧪 Testing the Skill

```bash
# Dry run (check what files would trigger tests)
git diff --name-only HEAD~1 | grep -E 'src/(components|pages|routes)'

# Run the script manually
bash .opencode/skills/ui-guard-playwright/ui-guard.sh

# Run with debug output
bash -x .opencode/skills/ui-guard-playwright/ui-guard.sh
```

## ⚙️ Configuration

### Customize watched paths

Edit `SKILL.md` or `ui-guard.sh` and modify:

```bash
UI_FILE_PATTERNS=(
  "src/components/**/*.{ts,tsx,js,jsx}"
  "your/custom/path/**/*.{ts,tsx}"
)
```

### Playwright configuration

Create `playwright.config.ts` in project root:

```typescript
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  reporter: [['html'], ['line']],
  use: {
    baseURL: 'http://localhost:4503',
    trace: 'on-first-retry',
  },
});
```

## 🔧 Troubleshooting

### Browsers not installed

```bash
npx playwright install --with-deps
```

### Tests fail locally but should pass

```bash
# Update snapshots (use with caution)
npx playwright test --update-snapshots

# Debug specific test
npx playwright test --debug tests/e2e/your-test.spec.ts
```

### Hook not running

```bash
# Check hook is executable
ls -la .git/hooks/pre-commit

# Re-install hook
bash .opencode/skills/ui-guard-playwright/install-hook.sh
```

### Bypass hook (emergency only)

```bash
git commit --no-verify
```

## 📊 Example Output

### ✅ Success

```
🔍 UI-Guard: Checking for UI changes...
Changed files:
  - src/components/Header.tsx

📝 UI file changed: src/components/Header.tsx
🧪 UI changes detected. Running Playwright tests...
🎭 Running Playwright tests...

Running 8 tests using 4 workers
  8 passed (12.5s)

✅ All Playwright tests passed!
📊 HTML Report: playwright-report/index.html
💡 View report: npx playwright show-report
```

### ❌ Failure

```
🔍 UI-Guard: Checking for UI changes...
Changed files:
  - src/pages/LoginPage.tsx

📝 UI file changed: src/pages/LoginPage.tsx
🧪 UI changes detected. Running Playwright tests...
🎭 Running Playwright tests...

Running 8 tests using 4 workers
  7 passed (11.3s)
  1 failed (1.2s)

❌ Playwright tests FAILED!
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Failed tests:
  • tests/e2e/auth/login.spec.ts:25:3 - Login with valid credentials
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📊 HTML Report: playwright-report/index.html
💡 View report: npx playwright show-report
🔍 Traces: test-results/*/trace.zip

🛑 BLOCKING COMMIT/MERGE
⚠️  Fix the failing tests before proceeding.
```

## 📚 Full Documentation

See `README.md` for:

- Complete feature list
- Advanced configuration
- CI/CD integration examples
- Flaky test handling
- Best practices

See `SKILL.md` for:

- OpenCode skill definition
- YAML front matter
- Trigger configuration
- Anti-patterns
- Stabilization strategies

## 📞 Support

For issues or questions:

1. Check `README.md` troubleshooting section
2. Review Playwright docs: https://playwright.dev
3. OpenCode docs: https://opencode.ai/docs/skills/

## 📄 License

MIT - OpenCode Community Skill

---

**Version**: 1.0.0  
**Created**: 2026-01-28  
**For**: CRM MVP Project
