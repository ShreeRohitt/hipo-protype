-- ═══════════════════════════════════════════════════════════
-- Migration 001 — Add DOJ, position_level to employees;
--                  Add original_decision, new_decision to audit_log
-- ═══════════════════════════════════════════════════════════

-- Employees: DOJ for tenure computation when tenure field is missing
ALTER TABLE employees ADD COLUMN IF NOT EXISTS doj DATE;

-- Employees: Position level from Excel (was parsed but never stored)
ALTER TABLE employees ADD COLUMN IF NOT EXISTS position_level VARCHAR(50);

-- Audit log: Capture the decision that existed before an override
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS original_decision VARCHAR(100);

-- Audit log: Capture the new decision from the override
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS new_decision VARCHAR(100);
