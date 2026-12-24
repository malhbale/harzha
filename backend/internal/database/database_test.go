package database

import (
	"context"
	"errors"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
)

func TestSchema(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("set TEST_DATABASE_URL to run PostgreSQL tests")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	pool, err := Open(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	schema := fmt.Sprintf("harzha_test_%d", time.Now().UnixNano())
	run := func(sql string) {
		if _, err := pool.Exec(ctx, sql); err != nil {
			t.Fatal(err)
		}
	}
	run("CREATE SCHEMA " + schema)
	defer run("DROP SCHEMA " + schema + " CASCADE")
	// Use one connection throughout this isolated test.
	run("SET search_path TO " + schema)
	defer run("RESET search_path")
	for i := 0; i < 2; i++ {
		if err := Migrate(ctx, pool); err != nil {
			t.Fatal(err)
		}
	}
	run(`WITH u AS (INSERT INTO users(password_hash) VALUES ('test') RETURNING id)
 INSERT INTO shops(owner_id,slug) SELECT id,'mila.store' FROM u`)
	run(`WITH u AS (INSERT INTO users(password_hash) VALUES ('test') RETURNING id)
 INSERT INTO shops(owner_id,slug) SELECT id,'second_shop' FROM u`)
	run("INSERT INTO categories(shop_id,name) SELECT id,'Shirts' FROM shops WHERE slug='mila.store'")
	insert := "INSERT INTO products(shop_id,category_id,sku,title,price_kopecks) SELECT s.id,c.id,'1','Shirt',390000 FROM shops s CROSS JOIN categories c WHERE s.slug="
	_, err = pool.Exec(ctx, insert+"'second_shop'")
	var pgerr *pgconn.PgError
	if !errors.As(err, &pgerr) || pgerr.Code != "23503" {
		t.Fatalf("expected foreign key violation, got %v", err)
	}
	run(insert + "'mila.store'")
	run("INSERT INTO product_variants(product_id,size,color) SELECT id,'M','White' FROM products")
	run("INSERT INTO product_images(product_id,image_key) SELECT id,'shirt.webp' FROM products")
	run("INSERT INTO sessions(user_id,token_hash,expires_at) SELECT owner_id,decode(repeat('01',32),'hex'),now()+interval '1 day' FROM shops WHERE slug='mila.store'")
}
