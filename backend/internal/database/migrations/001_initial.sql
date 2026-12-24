CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    password_hash text NOT NULL CHECK (password_hash <> ''),
    created_at timestamptz NOT NULL DEFAULT now()
);

-- The Instagram handle is both the login and the store name.
CREATE TABLE shops (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL UNIQUE REFERENCES users(id),
    slug text NOT NULL UNIQUE CHECK (
        slug ~ '^[a-z0-9_][a-z0-9_.]{0,29}$' AND right(slug,1) <> '.' AND strpos(slug,'..')=0
        AND slug NOT IN ('api','demo','login','register','dashboard','assets','_next','admin','favicon.ico','robots.txt','sitemap.xml','_not_found','_global_error','public','static','manifest.json')
    ),
    description text NOT NULL DEFAULT '',
    logo_key text,
    whatsapp_phone text,
    telegram_username text,
    delivery_info text NOT NULL DEFAULT '',
    published boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sessions (
    token_hash bytea PRIMARY KEY CHECK (octet_length(token_hash)=32),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires_at);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE categories (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id uuid NOT NULL REFERENCES shops(id),
    name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 48),
    position integer NOT NULL DEFAULT 0,
    UNIQUE(shop_id,id)
);
CREATE UNIQUE INDEX category_names ON categories(shop_id,lower(name));
CREATE TABLE products (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id uuid NOT NULL REFERENCES shops(id),
    category_id uuid NOT NULL,
    sku text NOT NULL CHECK (btrim(sku)<>''),
    title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 100),
    description text NOT NULL DEFAULT '' CHECK (length(description)<=1500),
    price_kopecks bigint NOT NULL CHECK (price_kopecks BETWEEN 1 AND 9999999999),
    status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE(shop_id,sku),
    FOREIGN KEY(shop_id,category_id) REFERENCES categories(shop_id,id)
);
CREATE INDEX catalog_status ON products(shop_id,status,created_at DESC);
CREATE TABLE product_variants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    size text NOT NULL CHECK (length(btrim(size)) BETWEEN 1 AND 24),
    color text NOT NULL CHECK (length(btrim(color)) BETWEEN 1 AND 40),
    in_stock boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX variant_options ON product_variants(product_id,lower(size),lower(color));
CREATE TABLE product_images (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    image_key text NOT NULL UNIQUE,
    position integer NOT NULL DEFAULT 0,
    UNIQUE(product_id,position)
);
