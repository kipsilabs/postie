-- +goose Up
ALTER TABLE verification_failures ADD COLUMN stat_only INTEGER NOT NULL DEFAULT 0;

-- +goose Down
ALTER TABLE verification_failures DROP COLUMN stat_only;
