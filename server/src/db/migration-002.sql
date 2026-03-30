-- Migration 002 - Clean override_decision enum to only active values

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_type
    WHERE typname = 'override_decision'
  ) THEN
    ALTER TYPE override_decision RENAME TO override_decision_old;
  END IF;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type
    WHERE typname = 'override_decision'
  ) THEN
    CREATE TYPE override_decision AS ENUM ('HiPo', 'Not HiPo');
  END IF;
END $$;

ALTER TABLE overrides
  ALTER COLUMN decision TYPE override_decision
  USING (
    CASE
      WHEN decision::text = 'HiPo' THEN 'HiPo'::override_decision
      WHEN decision::text = 'Confirmed' THEN 'HiPo'::override_decision
      ELSE 'Not HiPo'::override_decision
    END
  );

DROP TYPE IF EXISTS override_decision_old;
