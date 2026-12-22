package studios_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/Bolajiomo99/E-Cinema/api/internal/studios"
)

// The CEO starts a studio from the executive dashboard: verified at once, rights and terms
// done, and then uploads a film with its trailer and clips like any producer. Trailers and
// clips can still be added after the film is published, and reach the public catalog.
func TestCEOStudioTrailerAndClips(t *testing.T) {
	p := pool(t)
	ctx := context.Background()
	st := studios.Store{DB: p}
	clean := func() {
		p.Exec(ctx, `DELETE FROM showtimes WHERE studio = 'Test CEO Pictures'`)
		p.Exec(ctx, `DELETE FROM studios WHERE name LIKE 'Test CEO%'`)
	}
	clean()
	t.Cleanup(clean)
	email := "ceo-studio@example.com"
	ceo := account(t, p, email, "Bolaji Test", "NG")

	draft := studios.CEODraft{Draft: studios.Draft{Name: "Test CEO Pictures", RegCountry: "ng"}, Rights: "short", Terms: true}
	if _, err := st.StartCEOStudio(ctx, ceo, email, draft); !errors.Is(err, studios.ErrBadInput) {
		t.Fatalf("short rights: %v", err)
	}
	if _, err := st.Mine(ctx, ceo, email); !errors.Is(err, studios.ErrNotFound) {
		t.Fatalf("a refused form left a studio behind: %v", err)
	}
	draft.Rights = "Online Cinema Ltd owns or licenses every film it uploads here."
	draft.Terms = false
	if _, err := st.StartCEOStudio(ctx, ceo, email, draft); !errors.Is(err, studios.ErrBadInput) {
		t.Fatalf("no terms: %v", err)
	}
	draft.Terms = true
	s, err := st.StartCEOStudio(ctx, ceo, email, draft)
	if err != nil || s.Status != "verified" || s.Role != "owner" || s.RightsAt == nil || s.TermsAt == nil || s.VerifiedAt == nil || s.LegalName != "Test CEO Pictures" {
		t.Fatalf("start: %+v %v", s, err)
	}
	again, err := st.StartCEOStudio(ctx, ceo, email, studios.CEODraft{Draft: studios.Draft{Name: "Test CEO Other", RegCountry: "NG"}})
	if err != nil || again.Name != "Test CEO Pictures" {
		t.Fatalf("second start should return the same studio: %+v %v", again, err)
	}

	u, err := st.CreateUpload(ctx, ceo, email, "CEO Film")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := st.AddFile(ctx, ceo, email, u.ID, "subs.srt", 10, "clip"); !errors.Is(err, studios.ErrBadInput) {
		t.Fatalf("subtitle as clip: %v", err)
	}
	if _, err := st.AddFile(ctx, ceo, email, u.ID, "x.mp4", 10, "master"); !errors.Is(err, studios.ErrBadInput) {
		t.Fatalf("unknown slot: %v", err)
	}
	done := "uploaded"
	m, _ := st.AddFile(ctx, ceo, email, u.ID, "CEO_MASTER.mov", 1000, "")
	st.UpdateFile(ctx, ceo, email, u.ID, m.ID, studios.FileUpdate{Status: &done})
	now := time.Now()
	starts := now.Add(48 * time.Hour)
	pub, err := st.SavePremiere(ctx, ceo, email, u.ID, studios.PremiereInput{Mode: "global", StartsAt: starts, Seats: 1000, PriceCents: 500, DurationMin: 90, Publish: true}, now)
	if err != nil || pub.PublishedAt == nil {
		t.Fatalf("publish: %+v %v", pub, err)
	}

	// Published films still take a new trailer and clips.
	tr, err := st.AddFile(ctx, ceo, email, u.ID, "five_minutes.mp4", 1000, "trailer")
	if err != nil || tr.Kind != "trailer" {
		t.Fatalf("trailer after publish: %+v %v", tr, err)
	}
	c, err := st.AddFile(ctx, ceo, email, u.ID, "hook_30s.mp4", 1000, "clip")
	if err != nil || c.Kind != "clip" {
		t.Fatalf("clip: %+v %v", c, err)
	}
	info := "4 MB · 1080p · 0m 30s"
	st.UpdateFile(ctx, ceo, email, u.ID, tr.ID, studios.FileUpdate{Status: &done})
	st.UpdateFile(ctx, ceo, email, u.ID, c.ID, studios.FileUpdate{Status: &done, Info: &info})

	live, err := st.LiveFilms(ctx)
	if err != nil {
		t.Fatal(err)
	}
	found := false
	for _, f := range live {
		if f.Upload != u.ID {
			continue
		}
		found = true
		if f.Trailer != tr.Key || len(f.Clips) != 1 || f.Clips[0].Key != c.Key || f.Clips[0].Info != info {
			t.Fatalf("live film: %+v", f)
		}
	}
	if !found {
		t.Fatal("the CEO's published film is not in the catalog")
	}
}
