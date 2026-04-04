-- ═══════════════════════════════════════════════════════════
-- HiPo Identification System — PostgreSQL Schema
-- ═══════════════════════════════════════════════════════════

-- Run:  psql -U postgres -d hipodb -f schema.sql

-- ── Enums ──

CREATE TYPE tenure_group AS ENUM ('0-3 years', '3+ years');
CREATE TYPE role_name AS ENUM ('Manager', 'Skip_Manager', 'BU_Head', 'BUHR');
CREATE TYPE override_type AS ENUM ('manager', 'skip_manager', 'bu_head');
CREATE TYPE override_decision AS ENUM ('HiPo', 'Not HiPo');

-- ── Employees ──

CREATE TABLE IF NOT EXISTS employees (
  id            SERIAL PRIMARY KEY,
  emp_id        VARCHAR(50) NOT NULL UNIQUE,
  full_name     VARCHAR(200) NOT NULL,
  designation   VARCHAR(200),
  sector        VARCHAR(100),
  business_unit VARCHAR(100),
  function      VARCHAR(100),
  manager_name  VARCHAR(200),
  manager_emp_id VARCHAR(50),
  email         VARCHAR(200),
  doj           DATE,
  tenure        NUMERIC(5,2) DEFAULT 0,
  tenure_group  tenure_group NOT NULL DEFAULT '0-3 years',
  location      VARCHAR(100),
  level         VARCHAR(50),
  position_level VARCHAR(50),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_employees_manager ON employees(manager_emp_id);
CREATE INDEX idx_employees_bu ON employees(business_unit);
CREATE INDEX idx_employees_sector ON employees(sector);
CREATE INDEX idx_employees_tenure_group ON employees(tenure_group);

-- ── Access Users ──

CREATE TABLE IF NOT EXISTS access_users (
  id                    SERIAL PRIMARY KEY,
  emp_id                VARCHAR(50) NOT NULL UNIQUE,
  name                  VARCHAR(200) NOT NULL,
  email                 VARCHAR(200) NOT NULL UNIQUE,
  roles                 role_name[] NOT NULL DEFAULT '{}',
  business_unit         VARCHAR(100),
  sector                VARCHAR(100),
  manages_manager_ids   TEXT[] NOT NULL DEFAULT '{}',
  active                BOOLEAN NOT NULL DEFAULT TRUE,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_access_users_email ON access_users(email);

-- ── Ratings ──

CREATE TABLE IF NOT EXISTS ratings (
  id                SERIAL PRIMARY KEY,
  emp_id            VARCHAR(50) NOT NULL REFERENCES employees(emp_id) ON DELETE CASCADE,
  rated_by_emp_id   VARCHAR(50) NOT NULL,
  act               INTEGER CHECK (act BETWEEN 1 AND 4),
  adapt             INTEGER CHECK (adapt BETWEEN 1 AND 4),
  align             INTEGER CHECK (align BETWEEN 1 AND 4),
  anticipate        INTEGER CHECK (anticipate BETWEEN 1 AND 4),
  score             NUMERIC(4,2),
  locked            BOOLEAN NOT NULL DEFAULT FALSE,
  locked_at         TIMESTAMPTZ,
  is_emerging_talent BOOLEAN NOT NULL DEFAULT FALSE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(emp_id)
);

CREATE INDEX idx_ratings_emp ON ratings(emp_id);
CREATE INDEX idx_ratings_rater ON ratings(rated_by_emp_id);

-- ── Overrides ──

CREATE TABLE IF NOT EXISTS overrides (
  id              SERIAL PRIMARY KEY,
  emp_id          VARCHAR(50) NOT NULL REFERENCES employees(emp_id) ON DELETE CASCADE,
  override_type   override_type NOT NULL,
  by_emp_id       VARCHAR(50) NOT NULL,
  by_name         VARCHAR(200),
  decision        override_decision NOT NULL,
  justification   TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(emp_id, override_type)
);

CREATE INDEX idx_overrides_emp ON overrides(emp_id);
CREATE INDEX idx_overrides_type ON overrides(override_type);

-- —— Review Rankings ——

CREATE TABLE IF NOT EXISTS review_rankings (
  id                     SERIAL PRIMARY KEY,
  emp_id                 VARCHAR(50) NOT NULL REFERENCES employees(emp_id) ON DELETE CASCADE,
  review_type            override_type NOT NULL,
  reviewed_manager_emp_id VARCHAR(50) NOT NULL,
  by_emp_id              VARCHAR(50) NOT NULL,
  by_name                VARCHAR(200),
  rank_position          INTEGER NOT NULL CHECK (rank_position > 0),
  note                   TEXT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(emp_id, review_type)
);

CREATE INDEX idx_review_rankings_emp ON review_rankings(emp_id);
CREATE INDEX idx_review_rankings_type ON review_rankings(review_type);
CREATE INDEX idx_review_rankings_manager ON review_rankings(reviewed_manager_emp_id);

-- —— Review Scores ——

CREATE TABLE IF NOT EXISTS review_scores (
  id                      SERIAL PRIMARY KEY,
  emp_id                  VARCHAR(50) NOT NULL REFERENCES employees(emp_id) ON DELETE CASCADE,
  review_type             override_type NOT NULL,
  reviewed_manager_emp_id VARCHAR(50) NOT NULL,
  by_emp_id               VARCHAR(50) NOT NULL,
  by_name                 VARCHAR(200),
  act                     INTEGER CHECK (act BETWEEN 1 AND 4),
  adapt                   INTEGER CHECK (adapt BETWEEN 1 AND 4),
  align                   INTEGER CHECK (align BETWEEN 1 AND 4),
  anticipate              INTEGER CHECK (anticipate BETWEEN 1 AND 4),
  score                   NUMERIC(4,2),
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(emp_id, review_type)
);

CREATE INDEX idx_review_scores_emp ON review_scores(emp_id);
CREATE INDEX idx_review_scores_type ON review_scores(review_type);
CREATE INDEX idx_review_scores_manager ON review_scores(reviewed_manager_emp_id);

CREATE TRIGGER trg_review_scores_updated_at
  BEFORE UPDATE ON review_scores
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ── OTP Sessions ──

CREATE TABLE IF NOT EXISTS otp_sessions (
  id          SERIAL PRIMARY KEY,
  email       VARCHAR(200) NOT NULL,
  otp_hash    VARCHAR(200) NOT NULL,
  expires_at  TIMESTAMPTZ NOT NULL,
  used        BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_otp_email ON otp_sessions(email);

-- ── Audit Log ──

CREATE TABLE IF NOT EXISTS audit_log (
  id              SERIAL PRIMARY KEY,
  action          VARCHAR(100) NOT NULL,
  by_emp_id       VARCHAR(50) NOT NULL,
  by_name         VARCHAR(200),
  by_role         VARCHAR(50),
  target_emp_id   VARCHAR(50),
  target_emp_name VARCHAR(200),
  detail          TEXT,
  original_decision VARCHAR(100),
  new_decision      VARCHAR(100),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_by ON audit_log(by_emp_id);
CREATE INDEX idx_audit_target ON audit_log(target_emp_id);
CREATE INDEX idx_audit_created ON audit_log(created_at DESC);

-- ── Updated_at trigger ──

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_employees_updated_at
  BEFORE UPDATE ON employees
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_access_users_updated_at
  BEFORE UPDATE ON access_users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_ratings_updated_at
  BEFORE UPDATE ON ratings
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
