package studios

import (
	"context"
	"errors"
	"strings"
)

// The CEO's own studio. The CEO verifies studios, so a studio the CEO starts from the
// executive dashboard is verified at once, with its rights declared and terms accepted in the
// same step. From then on the CEO is its owner and runs it in the studio portal like any
// producer: upload films, trailers and clips, publish premieres, dub, take payouts.

// CEODraft is what the executive dashboard's form sends.
type CEODraft struct {
	Draft
	Rights string // the rights declaration, as in studio Settings
	Terms  bool   // the studio terms, accepted
}

// StartCEOStudio creates the caller's studio already verified, or returns the one they belong to.
// A studio of theirs that is still a draft or was sent back is verified in place, since its
// owner is the one who verifies; a studio waiting on the desk is verified the same way.
func (st Store) StartCEOStudio(ctx context.Context, acct, email string, d CEODraft) (Studio, error) {
	cur, err := st.mine(ctx, acct, email)
	if err == nil && cur.Status == "verified" {
		return cur, nil
	}
	d.Rights = clip(d.Rights, 2000)
	if len([]rune(d.Rights)) < 20 || !d.Terms {
		return Studio{}, ErrBadInput
	}
	if err == nil {
		if cur.Role != "owner" {
			return cur, ErrForbidden
		}
		return st.verifyCEO(ctx, cur.Name, acct, email, d.Rights)
	}
	if !errors.Is(err, ErrNotFound) {
		return Studio{}, err
	}
	if _, err := st.Save(ctx, acct, email, d.Draft); err != nil {
		return Studio{}, err
	}
	cur, err = st.mine(ctx, acct, email)
	if err != nil {
		return Studio{}, err
	}
	return st.verifyCEO(ctx, cur.Name, acct, email, d.Rights)
}

func (st Store) verifyCEO(ctx context.Context, studio, acct, email, rights string) (Studio, error) {
	_, err := st.DB.Exec(ctx, `UPDATE studios SET status = 'verified', verified_at = now(), review_note = 'Started by the CEO from the executive dashboard',
	  rights_note = $2, rights_at = now(), terms_at = now(), docs_ok = true WHERE name = $1`, studio, rights)
	if err != nil {
		return Studio{}, err
	}
	return st.mine(ctx, acct, strings.ToLower(email))
}
