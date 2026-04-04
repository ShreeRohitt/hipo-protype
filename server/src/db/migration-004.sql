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

CREATE INDEX IF NOT EXISTS idx_review_scores_emp ON review_scores(emp_id);
CREATE INDEX IF NOT EXISTS idx_review_scores_type ON review_scores(review_type);
CREATE INDEX IF NOT EXISTS idx_review_scores_manager ON review_scores(reviewed_manager_emp_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'trg_review_scores_updated_at'
  ) THEN
    CREATE TRIGGER trg_review_scores_updated_at
      BEFORE UPDATE ON review_scores
      FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  END IF;
END $$;
