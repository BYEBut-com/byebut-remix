-- New family trial contract. Legacy trial-30 rows remain valid for history.
ALTER TABLE subscriptions DROP CONSTRAINT IF EXISTS plan_type_valid;

ALTER TABLE subscriptions
ADD CONSTRAINT plan_type_valid
CHECK (plan_type IN ('trial-7', 'trial-30', 'family-9.99', 'family-14.99', 'free', 'family', 'family-monthly', 'enterprise'));