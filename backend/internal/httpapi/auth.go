package httpapi

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"net/netip"
	"regexp"
	"strings"
	"sync"
	"time"
	"unicode/utf16"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/scrypt"
)

const cookieName = "harzha_session"
const sessionTTL = 14 * 24 * time.Hour
const invalidLogin = "Неверный ник или пароль."

var nickname = regexp.MustCompile(`^[a-z0-9_][a-z0-9_.]{0,29}$`)

func normalizeName(raw string) string {
	name := strings.ToLower(strings.TrimPrefix(strings.TrimSpace(raw), "@"))
	if !nickname.MatchString(name) || strings.Contains(name, "..") || strings.HasSuffix(name, ".") {
		return ""
	}
	switch name {
	case "api", "demo", "login", "register", "dashboard", "assets", "_next", "admin", "favicon.ico", "robots.txt", "sitemap.xml", "_not_found", "_global_error", "public", "static", "manifest.json":
		return ""
	}
	return name
}

type account struct {
	Name string `json:"name"`
	ID   string `json:"ownerId"`
}
type auth struct {
	pool      *pgxpool.Pool
	secure    bool
	hashing   chan struct{}
	mu        sync.Mutex
	attempts  map[string]int
	windowEnd time.Time
}

// One process serves the local MVP. Do not retain client addresses beyond the window.
func (a *auth) allow(r *http.Request, name string) bool {
	client, err := netip.ParseAddr(r.Header.Get("X-Harzha-Client-IP"))
	if err != nil {
		if peer, err := netip.ParseAddrPort(r.RemoteAddr); err == nil {
			client = peer.Addr()
		}
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	if time.Now().After(a.windowEnd) {
		a.attempts = make(map[string]int)
		a.windowEnd = time.Now().Add(10 * time.Minute)
	}
	ip := "ip:" + client.String()
	if a.attempts["total"] >= 600 || a.attempts[ip] >= 60 || a.attempts[name] >= 12 {
		return false
	}
	a.attempts["total"]++
	a.attempts[ip]++
	a.attempts[name]++
	return true
}

func randomHex(n int) string {
	data := make([]byte, n)
	rand.Read(data)
	return hex.EncodeToString(data)
}

func sessionHash(r *http.Request) []byte {
	cookie, err := r.Cookie(cookieName)
	if err != nil || len(cookie.Value) != 64 {
		return nil
	}
	sum := sha256.Sum256([]byte(cookie.Value))
	return sum[:]
}
func (a *auth) cookie(w http.ResponseWriter, value string) {
	age := int(sessionTTL.Seconds())
	if value == "" {
		age = -1
	}
	http.SetCookie(w, &http.Cookie{Name: cookieName, Value: value, Path: "/", HttpOnly: true, SameSite: http.SameSiteLaxMode, Secure: a.secure, MaxAge: age})
}

func authError(w http.ResponseWriter, status int, msg string) {
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]string{"error": msg})
}

func (a *auth) serve(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
	defer cancel()
	var err error
	if r.Method == http.MethodPost {
		if r.Header.Get("X-Harzha") != "auth" {
			authError(w, 403, "Запрос отклонён.")
			return
		}
		if typ, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type")); typ != "application/json" {
			authError(w, 415, "Ожидался JSON.")
			return
		}
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
		dec.DisallowUnknownFields()
		var body *struct {
			Name     string
			Password string
		}
		if dec.Decode(&body) != nil || body == nil || dec.Decode(new(any)) != io.EOF {
			authError(w, 400, "Некорректный запрос.")
			return
		}
		if r.URL.Path == "/api/v1/auth/logout" {
			_, err = a.pool.Exec(ctx, "DELETE FROM sessions WHERE token_hash=$1", sessionHash(r))
			if err == nil {
				a.cookie(w, "")
				w.WriteHeader(204)
			}
		} else {
			err = a.authenticate(ctx, w, r, normalizeName(body.Name), body.Password)
		}
	} else {
		var user account
		token := sessionHash(r)
		if token == nil {
			err = pgx.ErrNoRows
		} else {
			err = a.pool.QueryRow(ctx, `SELECT s.slug,s.owner_id::text FROM sessions t JOIN shops s ON s.owner_id=t.user_id
      WHERE t.token_hash=$1 AND t.expires_at>now()`, token).Scan(&user.Name, &user.ID)
		}
		if errors.Is(err, pgx.ErrNoRows) {
			authError(w, 401, "Войдите в магазин.")
			return
		}
		if err == nil {
			_ = json.NewEncoder(w).Encode(user)
		}
	}
	if err != nil {
		authError(w, 503, "Сервис временно недоступен.")
	}
}

func (a *auth) authenticate(ctx context.Context, w http.ResponseWriter, r *http.Request, name, password string) error {
	register := r.URL.Path == "/api/v1/auth/register"
	length := len(utf16.Encode([]rune(password)))
	if name == "" || length < 10 || length > 128 || strings.TrimSpace(password) == "" {
		switch {
		case !register:
			authError(w, 401, invalidLogin)
		case name == "":
			authError(w, 400, "Проверьте ник Instagram. Допустимы латинские буквы, цифры, точки и подчёркивания, максимум 30 символов.")
		default:
			authError(w, 400, "Пароль должен содержать от 10 до 128 символов.")
		}
		return nil
	}
	if !a.allow(r, name) {
		authError(w, 429, "Слишком много попыток. Попробуйте через 10 минут.")
		return nil
	}
	user := account{Name: name}
	salt := randomHex(16)
	var stored string
	if !register {
		err := a.pool.QueryRow(ctx, `SELECT u.id::text,u.password_hash FROM users u JOIN shops s ON u.id=s.owner_id WHERE s.slug=$1`, name).Scan(&user.ID, &stored)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		if parts := strings.Split(stored, "$"); len(parts) == 3 && len(parts[1]) == 32 {
			salt = parts[1]
		}
	}
	// The old Node.js store uses the ASCII hex salt as-is. Limit concurrent 128 MiB derivations.
	select {
	case a.hashing <- struct{}{}:
	default:
		authError(w, 429, "Сервис занят. Повторите попытку.")
		return nil
	}
	key, err := scrypt.Key([]byte(password), []byte(salt), 131072, 8, 1, 32)
	<-a.hashing
	if err != nil {
		return err
	}
	hash := "scrypt$" + salt + "$" + hex.EncodeToString(key)
	if !register && subtle.ConstantTimeCompare([]byte(hash), []byte(stored)) != 1 {
		authError(w, 401, invalidLogin)
		return nil
	}

	tx, err := a.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if register {
		if err = tx.QueryRow(ctx, "INSERT INTO users(password_hash) VALUES($1) RETURNING id::text", hash).Scan(&user.ID); err != nil {
			return err
		}
		if _, err = tx.Exec(ctx, "INSERT INTO shops(owner_id,slug) VALUES($1,$2)", user.ID, name); err != nil {
			var dbErr *pgconn.PgError
			if errors.As(err, &dbErr) && dbErr.Code == "23505" && dbErr.ConstraintName == "shops_slug_key" {
				authError(w, 409, "Этот ник уже занят. Если магазин ваш, войдите.")
				return nil
			}
			return err
		}
	}
	if _, err = tx.Exec(ctx, "DELETE FROM sessions WHERE expires_at<=now() OR token_hash=$1", sessionHash(r)); err != nil {
		return err
	}
	token := randomHex(32)
	digest := sha256.Sum256([]byte(token))
	if _, err = tx.Exec(ctx, "INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,$3)", digest[:], user.ID, time.Now().Add(sessionTTL)); err != nil {
		return err
	}
	if err = tx.Commit(ctx); err != nil {
		return err
	}
	a.mu.Lock()
	delete(a.attempts, name)
	a.mu.Unlock()
	a.cookie(w, token)
	if register {
		w.WriteHeader(201)
	}
	_ = json.NewEncoder(w).Encode(user)
	return nil
}
