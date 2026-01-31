# UI-Guard Playwright Skill - Installation Guide

## ✅ Installation Complete!

Your UI-Guard Playwright skill has been successfully created at:

```
/mnt/c/REP/ohmy2/.opencode/skills/ui-guard-playwright/
```

## 📦 What Was Created

| File | Purpose | Lines |
|------|---------|-------|
| **SKILL.md** | OpenCode skill definition with YAML front matter | 346 |
| **README.md** | Comprehensive usage guide and examples | 304 |
| **QUICKREF.md** | Quick reference cheat sheet | 262 |
| **ui-guard.sh** | Standalone bash script for CI/git hooks | 122 |
| **install-hook.sh** | Git pre-commit hook installer | 55 |
| **INSTALLATION.md** | This file | - |

**Total**: 1,089 lines of documentation and automation

## 🚀 Next Steps

### Step 1: Install Playwright (if not already installed)

```bash
cd /mnt/c/REP/ohmy2
npm install -D @playwright/test
npx playwright install --with-deps
```

### Step 2: Choose Your Integration Method

#### Option A: Git Pre-Commit Hook (Recommended)

Automatically runs tests before every commit:

```bash
cd /mnt/c/REP/ohmy2/.opencode/skills/ui-guard-playwright
bash install-hook.sh
```

#### Option B: CI/CD Integration

Add to `.github/workflows/ui-tests.yml`:

```yaml
name: UI Tests
on:
  pull_request:
    paths: ['src/**/*.tsx', 'src/**/*.jsx']
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - run: npx playwright install --with-deps
      - run: bash .opencode/skills/ui-guard-playwright/ui-guard.sh
```

#### Option C: Manual Execution

Run on demand:

```bash
bash /mnt/c/REP/ohmy2/.opencode/skills/ui-guard-playwright/ui-guard.sh
```

### Step 3: Create Playwright Tests

Create your first test:

```bash
mkdir -p tests/e2e
```

Example test (`tests/e2e/dashboard.spec.ts`):

```typescript
import { test, expect } from '@playwright/test';

test('dashboard loads successfully', async ({ page }) => {
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'CRM Dashboard' })).toBeVisible();
  await expect(page.getByText('Total Contacts')).toBeVisible();
});
```

### Step 4: Test the Skill

```bash
# Make a UI change
echo "// test comment" >> packages/frontend/src/pages/DashboardPage.tsx

# Run the skill
bash .opencode/skills/ui-guard-playwright/ui-guard.sh

# Revert test change
git checkout packages/frontend/src/pages/DashboardPage.tsx
```

## 📋 Verification Checklist

- [ ] Playwright installed (`npx playwright --version`)
- [ ] Browsers installed (`npx playwright install --with-deps`)
- [ ] Test directory exists (`tests/e2e/`)
- [ ] At least one test file created (`.spec.ts`)
- [ ] Skill script is executable (`ls -la .opencode/skills/ui-guard-playwright/*.sh`)
- [ ] Git hook installed (optional, `ls -la .git/hooks/pre-commit`)

## 🎯 How It Works

```
┌─────────────────────────────────────┐
│ 1. Developer edits UI file          │
│    (e.g., Header.tsx)               │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│ 2. Git pre-commit hook triggered    │
│    OR CI workflow runs               │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│ 3. ui-guard.sh detects UI changes   │
│    git diff --name-only              │
└──────────────┬──────────────────────┘
               │
        ┌──────┴──────┐
        │ UI changed? │
        └──────┬──────┘
               │
        ┌──────┴──────┐
        │ Yes    No   │
        ▼             ▼
┌─────────────┐  ┌──────────┐
│ Run tests   │  │ Skip     │
│ npx         │  │ tests ✓  │
│ playwright  │  └──────────┘
│ test        │
└──────┬──────┘
       │
┌──────┴──────┐
│ Tests pass? │
└──────┬──────┘
       │
┌──────┴──────┐
│ Yes    No   │
▼             ▼
┌──────────┐  ┌──────────────┐
│ Proceed  │  │ Block commit │
│ ✓        │  │ Show report  │
└──────────┘  │ ✋           │
              └──────────────┘
```

## 📚 Documentation

| Document | Use Case |
|----------|----------|
| **QUICKREF.md** | Quick setup and common commands |
| **README.md** | Full feature documentation |
| **SKILL.md** | OpenCode skill definition |

## 🔧 Customization

### Change Watched File Patterns

Edit `ui-guard.sh`:

```bash
UI_FILE_PATTERNS=(
  "src/components/**/*.{ts,tsx,js,jsx}"
  "packages/frontend/src/**/*.{ts,tsx}"  # Add this
)
```

### Customize Playwright Config

Create `playwright.config.ts`:

```typescript
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:4503',
    reuseExistingServer: !process.env.CI,
  },
  use: {
    baseURL: 'http://localhost:4503',
  },
});
```

## 🐛 Troubleshooting

### Hook not running on commit

```bash
# Check hook exists
cat .git/hooks/pre-commit

# Re-install hook
bash .opencode/skills/ui-guard-playwright/install-hook.sh
```

### Tests fail on first run

```bash
# Ensure dev server is running
npm run dev  # In terminal 1

# Run tests
npx playwright test  # In terminal 2
```

### Browsers not installed

```bash
npx playwright install --with-deps
```

## 📞 Support

- **Playwright Docs**: https://playwright.dev
- **OpenCode Docs**: https://opencode.ai/docs/skills/
- **Skill Files**: `/mnt/c/REP/ohmy2/.opencode/skills/ui-guard-playwright/`

## 🎉 You're Ready!

Your UI-Guard Playwright skill is installed and ready to prevent broken UI from reaching production.

**Next**: Make a UI change and commit to see it in action!

```bash
# Example workflow
git checkout -b feature/test-ui-guard
echo "// UI update" >> packages/frontend/src/components/ContactList.tsx
git add .
git commit -m "test: UI-Guard enforcement"
# 🎭 Playwright tests will run automatically!
```

---

**Version**: 1.0.0  
**Created**: 2026-01-28  
**Project**: CRM MVP  
**License**: MIT
