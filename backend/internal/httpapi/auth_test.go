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
	const milaCredentials = `{"name":"@Mila.Store","password":"test password"}`
	const veraCredentials = `{"name":"@Vera.Store","password":"another password"}`
	const wrongVeraCredentials = `{"name":"@Vera.Store","password":"wrong password"}`
	call := func(route, payload string, cookie *http.Cookie, status int) *httptest.ResponseRecorder {
		t.Helper()
		method := http.MethodPost
		if route == "me" {
			method = http.MethodGet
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
		if cache := w.Header().Get("Cache-Control"); cache != "no-store" {
			t.Fatalf("%s: expected Cache-Control: no-store, got %q", route, cache)
		}
		return w
	}
	readSession := func(w *httptest.ResponseRecorder, maxAge int) *http.Cookie {
		t.Helper()
		cookies := w.Result().Cookies()
		if len(cookies) != 1 {
			t.Fatalf("expected one session cookie, got %d", len(cookies))
		}
		c := cookies[0]
		if c.Name != "harzha_session" || c.Path != "/" || !c.HttpOnly || !c.Secure ||
			c.SameSite != http.SameSiteLaxMode || c.MaxAge != maxAge || (c.Value == "") != (maxAge < 0) {
			t.Fatal("unexpected session cookie attributes")
		}
		return c
	}
	type accountResponse struct {
		Name    string `json:"name"`
		OwnerID string `json:"ownerId"`
	}
	readAccount := func(w *httptest.ResponseRecorder) accountResponse {
		t.Helper()
		var user accountResponse
		if err := json.Unmarshal(w.Body.Bytes(), &user); err != nil || user.Name == "" || user.OwnerID == "" {
			t.Fatal("missing account details")
		}
		return user
	}
	checkAccount := func(w *httptest.ResponseRecorder, want accountResponse) {
		t.Helper()
		if got := readAccount(w); got != want {
			t.Fatalf("expected account %v, got %v", want, got)
		}
	}
	checkDenied := func(w *httptest.ResponseRecorder) {
		t.Helper()
		if w.Header().Get("Set-Cookie") != "" {
			t.Fatal("rejected request changed the session cookie")
		}
		var response struct {
			accountResponse
			Error string `json:"error"`
		}
		if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil || response.Error == "" || response.accountResponse != (accountResponse{}) {
			t.Fatal("expected an error response without account details")
		}
	}
	const sessionAge = 14 * 24 * 60 * 60

	checkDenied(call("me", "", nil, http.StatusUnauthorized))
	milaRegister := call("register", milaCredentials, nil, http.StatusCreated)
	mila := readAccount(milaRegister)
	milaSession := readSession(milaRegister, sessionAge)
	veraRegister := call("register", veraCredentials, nil, http.StatusCreated)
	vera := readAccount(veraRegister)
	veraSession := readSession(veraRegister, sessionAge)
	if mila.Name != "mila.store" || vera.Name != "vera.store" || mila.OwnerID == vera.OwnerID {
		t.Fatal("registration must create distinct normalized accounts")
	}
	checkAccount(call("me", "", milaSession, http.StatusOK), mila)
	checkAccount(call("me", "", veraSession, http.StatusOK), vera)

	checkDenied(call("register", veraCredentials, milaSession, http.StatusConflict))
	checkDenied(call("login", wrongVeraCredentials, milaSession, http.StatusUnauthorized))
	checkAccount(call("me", "", milaSession, http.StatusOK), mila)
	checkAccount(call("me", "", veraSession, http.StatusOK), vera)

	milaLogin := call("login", milaCredentials, milaSession, http.StatusOK)
	checkAccount(milaLogin, mila)
	refreshedMilaSession := readSession(milaLogin, sessionAge)
	checkDenied(call("me", "", milaSession, http.StatusUnauthorized))
	checkAccount(call("me", "", refreshedMilaSession, http.StatusOK), mila)
	checkAccount(call("me", "", veraSession, http.StatusOK), vera)

	veraLogin := call("login", veraCredentials, refreshedMilaSession, http.StatusOK)
	checkAccount(veraLogin, vera)
	switchedSession := readSession(veraLogin, sessionAge)
	checkDenied(call("me", "", refreshedMilaSession, http.StatusUnauthorized))
	checkAccount(call("me", "", switchedSession, http.StatusOK), vera)
	checkAccount(call("me", "", veraSession, http.StatusOK), vera)

	newMilaLogin := call("login", milaCredentials, nil, http.StatusOK)
	checkAccount(newMilaLogin, mila)
	newMilaSession := readSession(newMilaLogin, sessionAge)
	checkAccount(call("me", "", newMilaSession, http.StatusOK), mila)

	readSession(call("logout", "{}", switchedSession, http.StatusNoContent), -1)
	checkDenied(call("me", "", switchedSession, http.StatusUnauthorized))
	checkAccount(call("me", "", veraSession, http.StatusOK), vera)
	checkAccount(call("me", "", newMilaSession, http.StatusOK), mila)
}
