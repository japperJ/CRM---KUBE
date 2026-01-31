#!/bin/bash
# UI-Guard Playwright - Standalone Integration Script
# Can be used as a git pre-commit hook or CI script

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
UI_FILE_PATTERNS=(
  "src/components/**/*.{ts,tsx,js,jsx}"
  "src/pages/**/*.{ts,tsx,js,jsx}"
  "src/routes/**/*.{ts,tsx,js,jsx}"
  "src/styles/**/*.{css,scss,sass,less}"
  "app/**/*.{ts,tsx,js,jsx}"
  "public/**/*.html"
)

echo -e "${BLUE}🔍 UI-Guard: Checking for UI changes...${NC}"

# Get changed files
CHANGED_FILES=$(git diff --name-only --cached 2>/dev/null || git diff --name-only HEAD~1 2>/dev/null || echo "")

if [ -z "$CHANGED_FILES" ]; then
  echo -e "${YELLOW}⚠️  No changes detected. Exiting.${NC}"
  exit 0
fi

echo "Changed files:"
echo "$CHANGED_FILES" | sed 's/^/  - /'

# Check if any UI files changed
UI_CHANGED=false

for file in $CHANGED_FILES; do
  # Check if file matches any UI pattern
  if [[ "$file" =~ src/(components|pages|routes|styles)/.* ]] || \
     [[ "$file" =~ app/.* ]] || \
     [[ "$file" =~ public/.*\.html$ ]] || \
     [[ "$file" =~ .*\.(tsx|jsx)$ ]]; then
    UI_CHANGED=true
    echo -e "${YELLOW}📝 UI file changed: $file${NC}"
  fi
done

if [ "$UI_CHANGED" = false ]; then
  echo -e "${GREEN}✅ No UI files changed. Skipping Playwright tests.${NC}"
  exit 0
fi

echo -e "${BLUE}🧪 UI changes detected. Running Playwright tests...${NC}"

# Check if node_modules exists
if [ ! -d "node_modules" ]; then
  echo -e "${YELLOW}📦 Installing dependencies...${NC}"
  npm ci
fi

# Check if package.json changed (need to reinstall)
if echo "$CHANGED_FILES" | grep -q "package.json"; then
  echo -e "${YELLOW}📦 package.json changed. Reinstalling dependencies...${NC}"
  npm ci
fi

# Install Playwright browsers if needed
if ! npx playwright --version &> /dev/null; then
  echo -e "${YELLOW}🌐 Installing Playwright browsers...${NC}"
  npx playwright install --with-deps
fi

# Run Playwright tests
echo -e "${BLUE}🎭 Running Playwright tests...${NC}"

# Run tests and capture exit code
set +e
npx playwright test --reporter=html,line
TEST_EXIT_CODE=$?
set -e

# Handle test results
if [ $TEST_EXIT_CODE -eq 0 ]; then
  echo -e "${GREEN}✅ All Playwright tests passed!${NC}"
  echo -e "${BLUE}📊 HTML Report: playwright-report/index.html${NC}"
  echo -e "${BLUE}💡 View report: npx playwright show-report${NC}"
  exit 0
else
  echo -e "${RED}❌ Playwright tests FAILED!${NC}"
  echo -e "${RED}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
  
  # Show failed tests if results exist
  if [ -f "test-results/results.json" ]; then
    echo -e "${RED}Failed tests:${NC}"
    # Parse JSON to show failed tests (requires jq)
    if command -v jq &> /dev/null; then
      jq -r '.suites[].specs[] | select(.ok == false) | "  • \(.file):\(.line):\(.column) - \(.title)"' test-results/results.json 2>/dev/null || echo "  (Install 'jq' for detailed failure listing)"
    else
      echo "  (Install 'jq' for detailed failure listing)"
    fi
  fi
  
  echo -e "${RED}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
  echo -e "${BLUE}📊 HTML Report: playwright-report/index.html${NC}"
  echo -e "${BLUE}💡 View report: npx playwright show-report${NC}"
  echo -e "${BLUE}🔍 Traces: test-results/*/trace.zip${NC}"
  echo ""
  echo -e "${RED}🛑 BLOCKING COMMIT/MERGE${NC}"
  echo -e "${YELLOW}⚠️  Fix the failing tests before proceeding.${NC}"
  echo ""
  echo "Next steps:"
  echo "  1. Review HTML report: npx playwright show-report"
  echo "  2. View trace files: npx playwright show-trace test-results/path/to/trace.zip"
  echo "  3. Fix failing tests or UI code"
  echo "  4. Re-run: npx playwright test"
  echo "  5. Commit again when tests pass"
  
  exit 1
fi
