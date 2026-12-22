package httpapi

import (
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/Bolajiomo99/E-Cinema/api/internal/accounts"
	"github.com/Bolajiomo99/E-Cinema/api/internal/notify"
)

// Notifications (Figma 31:878).
func (s *Server) notifyRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /v1/me/notifications", s.signedIn(func(w http.ResponseWriter, r *http.Request, a accounts.Account, _ string) {
		list, err := s.Notify.List(r.Context(), a.ID, r.URL.Query().Get("category"), time.Now())
		if err != nil {
			fail(w, err)
			return
		}
		n, err := s.Notify.Unread(r.Context(), a.ID, time.Now())
		if err != nil {
			fail(w, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"notifications": list, "unread": n})
	}))
	mux.HandleFunc("GET /v1/me/notifications/unread", s.signedIn(func(w http.ResponseWriter, r *http.Request, a accounts.Account, _ string) {
		n, err := s.Notify.Unread(r.Context(), a.ID, time.Now())
		if err != nil {
			fail(w, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]int{"unread": n})
	}))
	// The iPhone and Android apps register their push token here after sign-in.
	mux.HandleFunc("POST /v1/me/push-devices", s.signedIn(func(w http.ResponseWriter, r *http.Request, a accounts.Account, _ string) {
		var body struct{ Token, Platform string }
		if !decode(w, r, &body) {
			return
		}
		if err := s.Notify.SaveDevice(r.Context(), a.ID, body.Token, body.Platform); err != nil {
			if errors.Is(err, notify.ErrBadInput) {
				writeJSON(w, http.StatusBadRequest, map[string]string{"error": "bad push token"})
				return
			}
			fail(w, err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}))
	mux.HandleFunc("DELETE /v1/me/push-devices", s.signedIn(func(w http.ResponseWriter, r *http.Request, a accounts.Account, _ string) {
		var body struct{ Token string }
		if !decode(w, r, &body) {
			return
		}
		if err := s.Notify.DropDevice(r.Context(), a.ID, body.Token); err != nil {
			fail(w, err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}))
	// id "all" marks everything read.
	mux.HandleFunc("POST /v1/me/notifications/{id}/read", s.signedIn(func(w http.ResponseWriter, r *http.Request, a accounts.Account, _ string) {
		var id int64
		if v := r.PathValue("id"); v != "all" {
			n, err := strconv.ParseInt(v, 10, 64)
			if err != nil || n <= 0 {
				writeJSON(w, http.StatusBadRequest, map[string]string{"error": "bad notification id"})
				return
			}
			id = n
		}
		if err := s.Notify.MarkRead(r.Context(), a.ID, id); err != nil {
			fail(w, err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}))
}
