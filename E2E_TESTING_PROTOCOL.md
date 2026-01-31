# E2E Testing Protocol

## Critical Requirements for Playwright Test Execution

### **MANDATORY EXECUTION PROTOCOL**

**WHEN ASKED TO RUN PLAYWRIGHT TESTS:**

1. **IMMEDIATE ACTION REQUIRED**: You MUST run all tests under the `e2e/` directory
2. **COMMAND**: `npx playwright test --project=chromium --reporter=list`
3. **SEQUENTIAL EXECUTION**: Use single worker (`-j 1`) if parallel execution causes issues

### **ABSOLUTE FAILURE POLICY**

**YOU CANNOT STOP UNTIL ALL TESTS PASS 100%**

- **Zero Tolerance for Failures**: Every test must pass without exception
- **Iterative Fixing Required (updated)**: If any test fails, you MUST:
  1. Analyze the failure reason and identify the root cause (test logic, app bug, infra, rate-limiting, etc.)
  2. Implement a fix for the root cause.
  3. Run only the failing test(s) locally to verify the fix. Do not re-run the full suite yet.
  4. When the failing test(s) consistently pass in isolation, run the full `e2e/` suite **three times in a row**.
     - All three full-suite runs must complete with zero failures to consider the issue resolved.
     - If any of the three full runs fails, return to step 1 and continue iterating until three consecutive clean full runs are achieved.

### **Failure Categories & Required Actions**

#### **Test Logic Failures**
- **Action**: Debug test code, fix assertions, update selectors, handle timing issues
- **Verification**: Ensure test accurately reflects application behavior

#### **Application Code Failures**
- **Action**: Fix backend/frontend bugs, API issues, UI rendering problems
- **Verification**: Confirm application works correctly, not just tests pass

#### **Environment/Configuration Failures**
- **Action**: Check Docker containers, database connections, network issues
- **Verification**: Ensure stable test environment

#### **Rate Limiting/Concurrency Issues**
- **Action**: Implement delays, reduce parallelism, fix backend rate limits
- **Verification**: Tests run reliably in sequence

### **Success Criteria**

✅ **ALL TESTS PASS** (100% success rate)
✅ **No Timeouts** (30-second limit per test)
✅ **No Flaky Behavior** (consistent results across runs)
✅ **Cross-Browser Compatibility** (Chromium primary, Firefox secondary)

### **Flaky tests & retries (added)**

Flakiness is treated as a first-class issue. Transient failures can occur, but the protocol requires those to be resolved, not permanently accepted.

- Definition: A flaky test is one that intermittently fails on otherwise unchanged code or environment.
- Temporary mitigation: Automated retries (e.g., Playwright's `retries`) are permitted as a short-term measure to reduce noise, but they do NOT count as a permanent fix.
- Final acceptance rule: The suite must produce at least one single clean run (no test marked failed, without relying on retries) before the run is considered a true pass.
- Required actions when flakiness is observed:
  1. Immediately log flaky test(s) to the project flaky-tracker (create an issue with reproduction steps, failure logs, and traces).
 2. Triage: categorize root cause (test logic, app bug, infra, rate-limiting).
 3. Apply a fix (test or code or environment) and re-run the full suite until a clean single-run pass is achieved.
 4. If a flaky test cannot be quickly fixed, schedule a remediation task and document the temporary mitigation (retries, timeouts) and the expected timeline for a permanent fix.

Reporting must include a list of flaky tests observed during the runs and the remediation plan.

### **Prohibited Actions**

❌ **Cannot ignore failures**
❌ **Cannot mark tests as skipped**
❌ **Cannot reduce test coverage**
❌ **Cannot accept partial success**
❌ **Cannot stop before 100% pass rate**

### **Reporting Requirements**

When tests finally pass 100%:
- Report total test count
- Confirm all suites passed
- Note any fixes implemented
- Verify environment stability

---

**REMINDER**: This protocol ensures the CRM system maintains end-to-end functionality. Any compromise in testing quality risks production stability.</content>
<parameter name="filePath">c:\REP\CRM\E2E_TESTING_PROTOCOL.md