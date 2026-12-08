CREATE TABLE IF NOT EXISTS site_content (
 id INTEGER PRIMARY KEY CHECK(id=1), name TEXT NOT NULL, headline TEXT NOT NULL,
 intro TEXT NOT NULL, about TEXT NOT NULL, services_intro TEXT NOT NULL, address TEXT NOT NULL,
 landmark TEXT NOT NULL, phone TEXT NOT NULL, phone_alt TEXT, whatsapp TEXT NOT NULL,
 facebook TEXT, map_url TEXT, updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS products (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, name_en TEXT, category TEXT NOT NULL,
 description TEXT NOT NULL DEFAULT '', availability TEXT NOT NULL DEFAULT 'inquire' CHECK(availability IN ('inquire','available','seasonal','unavailable')),
 price_minor INTEGER CHECK(price_minor BETWEEN 0 AND 2147483647), image_url TEXT,
 featured INTEGER NOT NULL DEFAULT 0 CHECK(featured IN (0,1)), published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1)),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS products_published_category ON products(published,category);
CREATE TABLE IF NOT EXISTS gallery (
 id TEXT PRIMARY KEY, caption TEXT NOT NULL, image_url TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1)),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
