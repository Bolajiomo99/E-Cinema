package notify

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"regexp"
	"time"
)

// Phone alerts for the iPhone and Android apps, sent through Expo's push service, which hands
// them to Apple (APNs) and Google (FCM).

var pushToken = regexp.MustCompile(`^ExponentPushToken\[[A-Za-z0-9_-]{10,64}\]$`)

// PushURL is Expo's send endpoint. Tests point it at a local server.
var PushURL = "https://exp.host/--/api/v2/push/send"

// pushWindow is how old a notification may be and still go out as an alert, so a phone that
// signs in later is not flooded with old news.
const pushWindow = 15 * time.Minute

// SaveDevice records (or moves) a push token to the signed-in account.
func (s Store) SaveDevice(ctx context.Context, accountID, token, platform string) error {
	if !pushToken.MatchString(token) || (platform != "ios" && platform != "android") {
		return ErrBadInput
	}
	_, err := s.DB.Exec(ctx, `INSERT INTO push_devices (token, account_id, platform) VALUES ($1, $2, $3)
	  ON CONFLICT (token) DO UPDATE SET account_id = EXCLUDED.account_id, platform = EXCLUDED.platform, seen_at = now()`,
		token, accountID, platform)
	return err
}

// DropDevice stops alerts to a phone, for sign-out.
func (s Store) DropDevice(ctx context.Context, accountID, token string) error {
	_, err := s.DB.Exec(ctx, `DELETE FROM push_devices WHERE token = $1 AND account_id = $2`, token, accountID)
	return err
}

type pushMessage struct {
	To    string         `json:"to"`
	Title string         `json:"title"`
	Body  string         `json:"body,omitempty"`
	Sound string         `json:"sound"`
	Data  map[string]any `json:"data,omitempty"`
}

// Push sends new notifications to the phones of their owners and marks them sent. It returns
// how many alerts went out.
func (s Store) Push(ctx context.Context, now time.Time) (int, error) {
	if s.DB == nil {
		return 0, nil
	}
	rows, err := s.DB.Query(ctx, `UPDATE notifications SET pushed_at = $1
	  WHERE id IN (SELECT id FROM notifications WHERE pushed_at IS NULL AND read_at IS NULL
	    AND created_at <= $1 AND created_at > $2 ORDER BY id LIMIT 200 FOR UPDATE SKIP LOCKED)
	  RETURNING id, account_id, title, body, link`, now, now.Add(-pushWindow))
	if err != nil {
		return 0, err
	}
	type note struct {
		id                         int64
		account, title, body, link string
	}
	var notes []note
	for rows.Next() {
		var n note
		if err := rows.Scan(&n.id, &n.account, &n.title, &n.body, &n.link); err != nil {
			rows.Close()
			return 0, err
		}
		notes = append(notes, n)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return 0, err
	}
	var msgs []pushMessage
	for _, n := range notes {
		devs, err := s.DB.Query(ctx, `SELECT token FROM push_devices WHERE account_id = $1`, n.account)
		if err != nil {
			return 0, err
		}
		for devs.Next() {
			var t string
			if devs.Scan(&t) == nil {
				msgs = append(msgs, pushMessage{To: t, Title: n.title, Body: n.body, Sound: "default",
					Data: map[string]any{"url": n.link, "id": n.id}})
			}
		}
		devs.Close()
	}
	sent := 0
	for i := 0; i < len(msgs); i += 100 { // Expo takes at most 100 per request
		batch := msgs[i:min(i+100, len(msgs))]
		if err := s.sendPush(ctx, batch); err != nil {
			return sent, err
		}
		sent += len(batch)
	}
	return sent, nil
}

func (s Store) sendPush(ctx context.Context, batch []pushMessage) error {
	body, _ := json.Marshal(batch)
	ctx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, PushURL, bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	var out struct {
		Data []struct {
			Status  string `json:"status"`
			Details struct {
				Error string `json:"error"`
			} `json:"details"`
		} `json:"data"`
	}
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("expo push: status %d", res.StatusCode)
	}
	if err := json.NewDecoder(res.Body).Decode(&out); err != nil {
		return nil
	}
	// Phones that uninstalled the app are forgotten.
	for i, d := range out.Data {
		if i < len(batch) && d.Status == "error" && d.Details.Error == "DeviceNotRegistered" {
			_, _ = s.DB.Exec(ctx, `DELETE FROM push_devices WHERE token = $1`, batch[i].To)
		}
	}
	return nil
}
