package notify_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"sync"
	"testing"
	"time"

	"github.com/Bolajiomo99/E-Cinema/api/internal/db"
	"github.com/Bolajiomo99/E-Cinema/api/internal/notify"
)

func TestPush(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	p, err := db.Open(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer p.Close()
	if err := db.Migrate(ctx, p); err != nil {
		t.Fatal(err)
	}
	var mu sync.Mutex
	var got []map[string]any
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var batch []map[string]any
		_ = json.NewDecoder(r.Body).Decode(&batch)
		mu.Lock()
		got = append(got, batch...)
		mu.Unlock()
		out := []map[string]any{}
		for _, m := range batch {
			if m["to"] == "ExponentPushToken[gone-gone-gone]" {
				out = append(out, map[string]any{"status": "error", "details": map[string]string{"error": "DeviceNotRegistered"}})
			} else {
				out = append(out, map[string]any{"status": "ok"})
			}
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"data": out})
	}))
	defer srv.Close()
	notify.PushURL = srv.URL

	s := notify.Store{DB: p}
	var a string
	p.QueryRow(ctx, `INSERT INTO accounts (email, name, password_hash) VALUES ('push-a@example.com', 'Ada', 'x') ON CONFLICT (email) DO UPDATE SET name = 'Ada' RETURNING id`).Scan(&a)
	p.Exec(ctx, `DELETE FROM notifications WHERE account_id = $1`, a)
	p.Exec(ctx, `DELETE FROM push_devices WHERE account_id = $1`, a)

	if err := s.SaveDevice(ctx, a, "not-a-token", "ios"); err == nil {
		t.Fatal("bad token accepted")
	}
	if err := s.SaveDevice(ctx, a, "ExponentPushToken[abcdefghijkl]", "ios"); err != nil {
		t.Fatal(err)
	}
	if err := s.SaveDevice(ctx, a, "ExponentPushToken[gone-gone-gone]", "android"); err != nil {
		t.Fatal(err)
	}
	// Old news is not pushed; fresh news is pushed once to every phone.
	p.Exec(ctx, `INSERT INTO notifications (account_id, kind, title, created_at) VALUES ($1, 'payment', 'Old', now() - interval '2 hours')`, a)
	if err := s.Add(ctx, a, notify.New{Kind: "premiere", Title: "Film starts in 1 hour", Link: "/room/x"}); err != nil {
		t.Fatal(err)
	}
	n, err := s.Push(ctx, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	if n != 2 || len(got) != 2 || got[0]["title"] != "Film starts in 1 hour" {
		t.Fatalf("sent %d: %v", n, got)
	}
	if n, _ := s.Push(ctx, time.Now()); n != 0 {
		t.Fatalf("pushed twice: %d", n)
	}
	var left int
	p.QueryRow(ctx, `SELECT count(*) FROM push_devices WHERE account_id = $1`, a).Scan(&left)
	if left != 1 {
		t.Fatalf("uninstalled phone kept: %d devices", left)
	}
}
