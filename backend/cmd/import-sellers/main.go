// import-sellers accepts the private JSON stream from scripts/import-sellers.mjs.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"regexp"
	"time"

	"github.com/jackc/pgx/v5"
	"harzha.ru/api/internal/database"
)

type seller struct {
	Name  string
	Salt  string
	Hash  string
	Owner string
}

func run() error {
	var sellers []seller
	if err := json.NewDecoder(os.Stdin).Decode(&sellers); err != nil {
		return err
	}
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		return errors.New("missing database")
	}
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	pool, err := database.Open(ctx, url)
	if err != nil {
		return err
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		return err
	}
	tx, err := pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	ids := map[string]string{}
	format := regexp.MustCompile("^scrypt[$][a-f0-9]{32}[$][a-f0-9]{64}$")
	for _, s := range sellers {
		hash := "scrypt$" + s.Salt + "$" + s.Hash
		if !format.MatchString(hash) {
			return errors.New("invalid hash format")
		}
		var id, stored string
		err := tx.QueryRow(ctx, "SELECT u.id::text,u.password_hash FROM shops s JOIN users u ON s.owner_id=u.id WHERE s.slug=$1", s.Name).Scan(&id, &stored)
		switch {
		case errors.Is(err, pgx.ErrNoRows):
			if err = tx.QueryRow(ctx, "INSERT INTO users(id,password_hash) VALUES(COALESCE(NULLIF($1::text,'')::uuid,gen_random_uuid()),$2) RETURNING id::text", s.Owner, hash).Scan(&id); err != nil {
				return err
			}
			if _, err = tx.Exec(ctx, "INSERT INTO shops(owner_id,slug) VALUES($1,$2)", id, s.Name); err != nil {
				return err
			}
		case err != nil:
			return err
		case stored != hash || (s.Owner != "" && s.Owner != id):
			return errors.New("conflict")
		}
		ids[s.Name] = id
	}
	if err = tx.Commit(ctx); err != nil {
		return err
	}
	return json.NewEncoder(os.Stdout).Encode(ids)
}

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "Import failed. Check database connectivity, existing shop conflicts and legacy hash formats.")
		os.Exit(1)
	}
}
