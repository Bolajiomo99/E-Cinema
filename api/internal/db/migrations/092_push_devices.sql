-- Phones running the E-Cinema app. Each one registers its Expo push token after the viewer
-- signs in, so notifications also arrive as phone alerts.
CREATE TABLE push_devices (
  token       text PRIMARY KEY CHECK (token ~ '^ExponentPushToken\[[A-Za-z0-9_-]{10,64}\]$'),
  account_id  uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  platform    text NOT NULL CHECK (platform IN ('ios', 'android')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  seen_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX push_devices_account ON push_devices (account_id);

-- When a notification went out as a phone alert, so each one is sent once.
ALTER TABLE notifications ADD COLUMN pushed_at timestamptz;
CREATE INDEX notifications_unpushed ON notifications (created_at) WHERE pushed_at IS NULL;
