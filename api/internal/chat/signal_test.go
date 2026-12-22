package chat

import (
	"encoding/json"
	"testing"
)

func TestGroupCallSignals(t *testing.T) {
	for raw, want := range map[string]bool{
		`{"kind":"join","group":true,"video":false}`: true,
		`{"kind":"leave","group":true}`:              true,
		`{"kind":"offer","group":true,"to":"a1"}`:    true,
		`{"kind":"ring","group":true}`:               false, // ring needs a media type
		`{"kind":"dance"}`:                           false,
	} {
		if got := validSignal(json.RawMessage(raw)); got != want {
			t.Errorf("validSignal(%s) = %v, want %v", raw, got, want)
		}
	}
	if to, group := groupSignal(json.RawMessage(`{"kind":"ice","group":true,"to":"b2"}`)); to != "b2" || !group {
		t.Errorf("groupSignal read to=%q group=%v", to, group)
	}
	if _, group := groupSignal(json.RawMessage(`{"kind":"ice"}`)); group {
		t.Error("a direct call signal was read as a group one")
	}
}
