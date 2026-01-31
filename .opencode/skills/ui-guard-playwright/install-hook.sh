#!/bin/bash

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"
GIT_HOOKS_DIR="$PROJECT_ROOT/.git/hooks"

echo "🎭 UI-Guard Playwright - Installing pre-commit hook..."

if [ ! -d "$GIT_HOOKS_DIR" ]; then
  echo "❌ Error: Not a git repository. Cannot install git hook."
  echo "   Expected .git/hooks directory at: $GIT_HOOKS_DIR"
  exit 1
fi

PRE_COMMIT_HOOK="$GIT_HOOKS_DIR/pre-commit"

if [ -f "$PRE_COMMIT_HOOK" ]; then
  echo "⚠️  Existing pre-commit hook found"
  echo "   Backing up to: $PRE_COMMIT_HOOK.backup"
  cp "$PRE_COMMIT_HOOK" "$PRE_COMMIT_HOOK.backup"
fi

cat > "$PRE_COMMIT_HOOK" << 'EOF'
#!/bin/bash
SKILL_DIR="$(git rev-parse --show-toplevel)/.opencode/skills/ui-guard-playwright"

if [ -f "$SKILL_DIR/ui-guard.sh" ]; then
  bash "$SKILL_DIR/ui-guard.sh"
else
  echo "⚠️  UI-Guard script not found at: $SKILL_DIR/ui-guard.sh"
  echo "Skipping Playwright tests."
fi
EOF

chmod +x "$PRE_COMMIT_HOOK"
chmod +x "$SCRIPT_DIR/ui-guard.sh"

echo "✅ Pre-commit hook installed successfully!"
echo ""
echo "📝 Configuration:"
echo "   Hook location: $PRE_COMMIT_HOOK"
echo "   Script location: $SCRIPT_DIR/ui-guard.sh"
echo ""
echo "🎯 What happens now:"
echo "   • Every git commit will check for UI file changes"
echo "   • If UI files changed, Playwright tests run automatically"
echo "   • Commit blocked if tests fail"
echo ""
echo "💡 To bypass (emergency only):"
echo "   git commit --no-verify"
echo ""
echo "🧪 Test the hook:"
echo "   bash $SCRIPT_DIR/ui-guard.sh"
