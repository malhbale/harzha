package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"harzha.ru/api/internal/database"
)

func TestNameAndAttempts(t *testing.T) {
	if normalizeName(" @Mila.Store_2 ") != "mila.store_2" {
		t.Fatal("normalization")
	}
	for _, bad := range []string{"demo", "REGISTER", "@dashboard", "a..b", "ab.", "../shop", "моя", strings.Repeat("a", 31)} {
		if normalizeName(bad) != "" {
			t.Fatalf("invalid handle accepted: %s", bad)
		}
	}
	a := new(auth)
	r := httptest.NewRequest("POST", "/", nil)
	for i := 0; i < 12; i++ {
		if !a.allow(r, "shop") {
			t.Fatal("unexpected limit")
		}
	}
	if a.allow(r, "shop") || !a.allow(r, "second") {
		t.Fatal("wrong per-account limit")
	}
}

func TestAuthRejectsBadRequests(t *testing.T) {
	mux := newRouter(nil, &auth{})
	for _, tc := range []struct {
		header, typ, body string
		status            int
	}{
		{"", "application/json", "{}", 403},
		{"auth", "text/plain", "{}", 415},
		{"auth", "application/json", "{}{}", 400},
		{"auth", "application/json", `{"name":"@demo","password":"testing-password"}`, 400},
		{"auth", "application/json", `{"name":"valid","password":"short"}`, 400},
	} {
		r := httptest.NewRequest("POST", "/api/v1/auth/register", strings.NewReader(tc.body))
		r.Header.Set("X-Harzha", tc.header)
		r.Header.Set("Content-Type", tc.typ)
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != tc.status {
			t.Fatalf("want %d got %d", tc.status, w.Code)
		}
	}
}

func TestAuthPostgres(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("set TEST_DATABASE_URL to run PostgreSQL tests")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal("invalid TEST_DATABASE_URL")
	}
	schema := "auth_test_" + randomHex(8)
	cfg.MaxConns = 1
	cfg.AfterConnect = func(ctx context.Context, c *pgx.Conn) error {
		_, err := c.Exec(ctx, "SET search_path TO "+schema)
		return err
	}
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	sql := func(q string) {
		if _, err := pool.Exec(ctx, q); err != nil {
			t.Fatal(err)
		}
	}
	sql("CREATE SCHEMA " + schema)
	defer sql("DROP SCHEMA " + schema + " CASCADE")
	defer sql("RESET search_path")
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	mux := NewRouter(pool, true)
	const body = `{"name":"@Mila.Store","password":"test password"}`
	call := func(route, payload string, cookie *http.Cookie, status int) *httptest.ResponseRecorder {
		t.Helper()
		method := "POST"
		if route == "me" {
			method = "GET"
		}
		r := httptest.NewRequest(method, "/api/v1/auth/"+route, strings.NewReader(payload))
		r.Header.Set("X-Harzha", "auth")
		r.Header.Set("Content-Type", "application/json")
		if cookie != nil {
			r.AddCookie(cookie)
		}
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != status {
			t.Fatalf("%s: expected %d got %d", route, status, w.Code)
		}
		return w
	}
	call("me", "", nil, 401)
	first := call("register", body, nil, 201)
	c := first.Result().Cookies()[0]
	if !c.HttpOnly || !c.Secure || c.SameSite != http.SameSiteLaxMode || c.MaxAge != 1209600 {
		t.Fatal("session cookie attributes")
	}
	var user account
	if json.Unmarshal(first.Body.Bytes(), &user) != nil || user.Name != "mila.store" || user.ID == "" {
		t.Fatal("missing account details")
	}
	call("register", body, nil, 409)
	call("login", strings.Replace(body, "test password", "bad password", 1), nil, 401)
	login := call("login", body, c, 200)
	call("me", "", c, 401)
	next := login.Result().Cookies()[0]
	if call("me", "", next, 200).Body.String() != first.Body.String() {
		t.Fatal("different user after login")
	}
	call("logout", "{}", next, 204)
	call("me", "", next, 401)
}
