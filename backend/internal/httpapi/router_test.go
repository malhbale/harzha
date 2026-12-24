package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestHealth(t *testing.T) {
	rec := httptest.NewRecorder()
	newRouter(nil, nil).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/v1/health", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	var payload map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	if payload["status"] != "ok" || payload["service"] != "harzha-api" {
		t.Fatalf("unexpected payload: %v", payload)
	}
}

func TestHealthRejectsPost(t *testing.T) {
	rec := httptest.NewRecorder()
	newRouter(nil, nil).ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/v1/health", nil))
	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("status = %d, want 405", rec.Code)
	}
}

func TestReadiness(t *testing.T) {
	for _, tt := range []struct {
		err    error
		status int
	}{{nil, 200}, {context.DeadlineExceeded, 503}} {
		rec := httptest.NewRecorder()
		newRouter(func(context.Context) error { return tt.err }, nil).ServeHTTP(rec, httptest.NewRequest("GET", "/api/v1/ready", nil))
		if rec.Code != tt.status {
			t.Fatalf("status %d, want %d", rec.Code, tt.status)
		}
	}
}
