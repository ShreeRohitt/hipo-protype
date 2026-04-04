CREATE TABLE IF NOT EXISTS review_rankings (
  id                      SERIAL PRIMARY KEY,
  emp_id                  VARCHAR(50) NOT NULL REFERENCES employees(emp_id) ON DELETE CASCADE,
  review_type             override_type NOT NULL,
  reviewed_manager_emp_id VARCHAR(50) NOT NULL,
  by_emp_id               VARCHAR(50) NOT NULL,
  by_name                 VARCHAR(200),
  rank_position           INTEGER NOT NULL CHECK (rank_position > 0),
  note                    TEXT,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(emp_id, review_type)
);

CREATE INDEX IF NOT EXISTS idx_review_rankings_emp ON review_rankings(emp_id);
CREATE INDEX IF NOT EXISTS idx_review_rankings_type ON review_rankings(review_type);
CREATE INDEX IF NOT EXISTS idx_review_rankings_manager ON review_rankings(reviewed_manager_emp_id);
