# OpenCode Skills Directory

This directory contains custom OpenCode skills for the CRM MVP project.

## 📚 Available Skills

### 1. UI-Guard (Playwright)

**Location**: `ui-guard-playwright/`  
**Version**: 1.0.0  
**Status**: ✅ Active

**Purpose**: Automatically enforces Playwright end-to-end tests whenever UI code changes are detected.

**Features**:
- Detects UI file changes via `git diff`
- Runs Playwright tests automatically
- Blocks commits/PRs if tests fail
- Generates HTML reports with traces and screenshots
- Handles visual regression testing
- Flaky test detection and stabilization suggestions

**Quick Start**:
```bash
# Install git pre-commit hook
cd ui-guard-playwright
bash install-hook.sh

# Or run manually
bash ui-guard.sh
```

**Documentation**:
- `INSTALLATION.md` - Setup guide
- `QUICKREF.md` - Quick reference
- `README.md` - Full documentation
- `SKILL.md` - OpenCode skill definition

**Triggers**:
- Command: `/ui-guard`
- Auto: When editing `.tsx`, `.jsx`, `.ts`, `.js` files in:
  - `src/components/**`
  - `src/pages/**`
  - `src/routes/**`
  - `src/styles/**`
  - `app/**`

---

## 📖 How to Use Skills

### Option 1: OpenCode CLI (if configured)

```bash
# Manual trigger
/ui-guard check-commit

# Skills auto-trigger on file edits
```

### Option 2: Git Hooks

```bash
cd ui-guard-playwright
bash install-hook.sh
# Now runs automatically on git commit
```

### Option 3: CI/CD Integration

Add to `.github/workflows/`:

```yaml
- run: bash .opencode/skills/ui-guard-playwright/ui-guard.sh
```

---

## 🛠️ Creating New Skills

To add a new skill:

1. Create a directory: `.opencode/skills/your-skill-name/`
2. Add `SKILL.md` with YAML front matter:

```yaml
---
name: Your Skill Name
description: What the skill does
target: github-copilot
tools: ["shell", "edit", "read"]
infer: false
version: 1.0.0
triggers:
  - type: command
    command: /your-command
permissions:
  - read
  - execute
---

# Your Skill Documentation
```

3. Add supporting files (scripts, docs, etc.)
4. Test the skill
5. Document usage in this README

---

## 📂 Skill Structure Convention

```
.opencode/skills/skill-name/
├── SKILL.md           # Required: OpenCode skill definition
├── README.md          # Recommended: Full documentation
├── QUICKREF.md        # Optional: Quick reference
├── INSTALLATION.md    # Optional: Setup guide
├── script.sh          # Optional: Automation scripts
└── assets/            # Optional: Images, templates, etc.
```

---

## 📊 Skill Inventory

| Skill | Version | Type | Status | Last Updated |
|-------|---------|------|--------|--------------|
| UI-Guard (Playwright) | 1.0.0 | Testing/CI | ✅ Active | 2026-01-28 |

---

## 🔧 Maintenance

### Updating a Skill

1. Edit the skill files
2. Update version in `SKILL.md` YAML front matter
3. Document changes in skill's README
4. Update this inventory table

### Disabling a Skill

1. Remove or rename the skill directory
2. Or add `.disabled` suffix: `skill-name.disabled/`

### Removing a Skill

```bash
rm -rf .opencode/skills/skill-name
```

---

## 📚 Resources

- **OpenCode Docs**: https://opencode.ai/docs/skills/
- **Playwright Docs**: https://playwright.dev
- **Project Root**: `/mnt/c/REP/ohmy2/`

---

**Last Updated**: 2026-01-28  
**Total Skills**: 1
