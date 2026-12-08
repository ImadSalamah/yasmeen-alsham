CREATE TABLE profiles(id TEXT PRIMARY KEY, display_name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','manager','staff','finance')), active INTEGER NOT NULL DEFAULT 1 CHECK(active IN(0,1)));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS farmers(id TEXT PRIMARY KEY NOT NULL,full_name TEXT NOT NULL CHECK(length(trim(full_name)) BETWEEN 2 AND 180),phone TEXT NOT NULL UNIQUE,location TEXT NOT NULL DEFAULT '',notes TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS orders(order_number INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT UNIQUE NOT NULL,farmer_id TEXT NOT NULL REFERENCES farmers(id),assigned_to TEXT REFERENCES profiles(id),status TEXT NOT NULL DEFAULT 'new' CHECK(status IN('new','planned','planted','in_production','ready','delivered','cancelled')),planting_date TEXT,ready_date TEXT,delivery_date TEXT NOT NULL,actual_delivery_date TEXT,notes TEXT NOT NULL DEFAULT '',notified INTEGER NOT NULL DEFAULT 0,readiness_confirmed INTEGER NOT NULL DEFAULT 0,followup_note TEXT NOT NULL DEFAULT '',created_by TEXT NOT NULL REFERENCES profiles(id),created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),updated_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),CHECK(planting_date<=ready_date),CHECK(ready_date<=delivery_date),CHECK(planting_date<=delivery_date));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS orders_farmer ON orders(farmer_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS orders_assignee ON orders(assigned_to);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS orders_schedule ON orders(delivery_date,status);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS order_items(id TEXT PRIMARY KEY NOT NULL,order_id TEXT NOT NULL REFERENCES orders(id),crop TEXT NOT NULL,unit TEXT NOT NULL DEFAULT 'شتلة',requested INTEGER NOT NULL CHECK(requested BETWEEN 1 AND 100000000),unit_price_minor INTEGER CHECK(unit_price_minor BETWEEN 0 AND 1000000000),planted INTEGER NOT NULL DEFAULT 0 CHECK(planted>=0),lost INTEGER NOT NULL DEFAULT 0 CHECK(lost>=0),ready INTEGER NOT NULL DEFAULT 0 CHECK(ready>=0),delivered INTEGER NOT NULL DEFAULT 0 CHECK(delivered>=0 AND delivered<=requested AND delivered<=ready),CHECK(ready+lost<=planted),UNIQUE(order_id,id));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS deliveries(id TEXT PRIMARY KEY NOT NULL,order_id TEXT NOT NULL,item_id TEXT NOT NULL,quantity INTEGER NOT NULL CHECK(quantity>0),delivery_date TEXT NOT NULL,notes TEXT NOT NULL DEFAULT '',actor_id TEXT NOT NULL REFERENCES profiles(id),created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),FOREIGN KEY(order_id,item_id) REFERENCES order_items(order_id,id));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS deliveries_order ON deliveries(order_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS order_status_history(id INTEGER PRIMARY KEY AUTOINCREMENT,order_id TEXT NOT NULL REFERENCES orders(id),old_status TEXT,new_status TEXT NOT NULL,actor_id TEXT NOT NULL REFERENCES profiles(id),created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS status_history_order ON order_status_history(order_id,created_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS audit_logs(id INTEGER PRIMARY KEY AUTOINCREMENT,order_id TEXT REFERENCES orders(id),actor_id TEXT NOT NULL REFERENCES profiles(id),action TEXT NOT NULL,details TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS audit_order ON audit_logs(order_id,created_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS ops_assertion(ok INTEGER NOT NULL CHECK(ok=1));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS finance_settings(singleton INTEGER PRIMARY KEY CHECK(singleton=1),currency TEXT NOT NULL CHECK(length(currency)=3 AND currency NOT GLOB '*[^A-Z]*'));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS payments (
 id TEXT PRIMARY KEY NOT NULL, farmer_id TEXT NOT NULL REFERENCES farmers(id), order_id TEXT REFERENCES orders(id),
 amount_minor INTEGER NOT NULL CHECK(typeof(amount_minor)='integer' AND amount_minor BETWEEN 1 AND 999999999999),
 paid_on TEXT NOT NULL,method TEXT NOT NULL CHECK(method IN ('cash','transfer','check','other')),
 notes TEXT NOT NULL CHECK(length(notes)<=2000),recorded_by TEXT NOT NULL REFERENCES profiles(id),recorded_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 voided_at TEXT,voided_by TEXT REFERENCES profiles(id),void_reason TEXT,
 CHECK((voided_at IS NULL AND voided_by IS NULL AND void_reason IS NULL) OR
 (voided_at IS NOT NULL AND voided_by IS NOT NULL AND length(trim(void_reason)) BETWEEN 1 AND 2000))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS checks (
 payment_id TEXT PRIMARY KEY NOT NULL REFERENCES payments(id),check_number TEXT NOT NULL CHECK(length(trim(check_number)) BETWEEN 1 AND 100),
 bank TEXT NOT NULL CHECK(length(bank)<=160),issued_on TEXT NOT NULL,due_on TEXT NOT NULL CHECK(due_on>=issued_on),
 status TEXT NOT NULL CHECK(status IN ('received','deposited','cleared','bounced','cancelled')),changed_by TEXT NOT NULL REFERENCES profiles(id),reason TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS finance_events(
 id INTEGER PRIMARY KEY,payment_id TEXT NOT NULL REFERENCES payments(id),action TEXT NOT NULL,previous_status TEXT,new_status TEXT,
 reason TEXT,actor TEXT NOT NULL REFERENCES profiles(id),at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS payments_farmer_idx ON payments(farmer_id,paid_on);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS payments_order_idx ON payments(order_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS checks_due_idx ON checks(due_on) WHERE status IN ('received','deposited');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS finance_events_payment_idx ON finance_events(payment_id,id);
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS payment_order_validate BEFORE INSERT ON payments
 WHEN NEW.order_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM orders WHERE id=NEW.order_id AND farmer_id=NEW.farmer_id AND status<>'cancelled')
 BEGIN SELECT RAISE(ABORT,'invalid order/farmer'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS payment_recorded AFTER INSERT ON payments
 BEGIN INSERT INTO finance_events(payment_id,action,new_status,actor) VALUES(NEW.id,'recorded',CASE WHEN NEW.method='check' THEN 'received' END,NEW.recorded_by); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS check_updated AFTER UPDATE OF status ON checks
 BEGIN INSERT INTO finance_events(payment_id,action,previous_status,new_status,reason,actor) VALUES(NEW.payment_id,'check_status',OLD.status,NEW.status,NEW.reason,NEW.changed_by); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS payment_voided AFTER UPDATE OF voided_at ON payments WHEN OLD.voided_at IS NULL AND NEW.voided_at IS NOT NULL
 BEGIN INSERT INTO finance_events(payment_id,action,reason,actor) VALUES(NEW.id,'voided',NEW.void_reason,NEW.voided_by); END;
--> statement-breakpoint
CREATE VIEW IF NOT EXISTS finance_payment_register AS SELECT p.*,c.check_number,c.bank,c.issued_on check_issued,c.due_on check_due,c.status check_status,
 CASE WHEN p.voided_at IS NULL AND (p.method<>'check' OR c.status='cleared') THEN p.amount_minor ELSE 0 END collected_minor,
 CASE WHEN p.voided_at IS NULL AND c.status IN ('received','deposited') THEN p.amount_minor ELSE 0 END pending_minor
 FROM payments p LEFT JOIN checks c ON c.payment_id=p.id;
--> statement-breakpoint
-- Exact integer accounting using two limbs. Each line is bounded by operational quantity and price constraints.
CREATE VIEW IF NOT EXISTS finance_order_balances AS
WITH lines AS (SELECT order_id,requested*unit_price_minor AS amount FROM order_items),
costs AS (SELECT order_id,COUNT(*)=COUNT(amount) priced,SUM(amount/1000000000) hi,SUM(amount%1000000000) lo FROM lines GROUP BY order_id),
receipts AS (SELECT order_id,SUM(collected_minor/1000000000) rh,SUM(collected_minor%1000000000) rl,SUM(pending_minor/1000000000) ph,SUM(pending_minor%1000000000) pl FROM finance_payment_register GROUP BY order_id),
sums AS (SELECT o.id order_id,o.order_number,o.farmer_id,o.status order_status,
 CASE WHEN o.status='cancelled' THEN 0 WHEN c.priced THEN c.hi+c.lo/1000000000 END th,CASE WHEN o.status='cancelled' THEN 0 WHEN c.priced THEN c.lo%1000000000 END tl,
 COALESCE(r.rh+r.rl/1000000000,0) rh,COALESCE(r.rl%1000000000,0) rl,COALESCE(r.ph+r.pl/1000000000,0) ph,COALESCE(r.pl%1000000000,0) pl
 FROM orders o LEFT JOIN costs c ON c.order_id=o.id LEFT JOIN receipts r ON r.order_id=o.id),
balances AS (SELECT *,(th,tl)<(rh,rl) credit,
 CASE WHEN (th,tl)<(rh,rl) THEN rh-th-(rl<tl) ELSE th-rh-(tl<rl) END bh,
 CASE WHEN (th,tl)<(rh,rl) THEN (rl-tl+1000000000)%1000000000 ELSE (tl-rl+1000000000)%1000000000 END bl FROM sums)
SELECT order_id,order_number,farmer_id,order_status,
 CASE WHEN th IS NULL THEN NULL WHEN th=0 THEN CAST(tl AS TEXT) ELSE printf('%d%09d',th,tl) END total_minor,
 CASE WHEN rh=0 THEN CAST(rl AS TEXT) ELSE printf('%d%09d',rh,rl) END received_minor,CASE WHEN ph=0 THEN CAST(pl AS TEXT) ELSE printf('%d%09d',ph,pl) END pending_minor,
 CASE WHEN th IS NOT NULL THEN (CASE WHEN credit THEN '-' ELSE '' END)||(CASE WHEN bh=0 THEN CAST(bl AS TEXT) ELSE printf('%d%09d',bh,bl) END) END balance_minor,
 CASE WHEN th IS NULL THEN 'unpriced' WHEN credit THEN 'credit' WHEN (th,tl)=(rh,rl) THEN 'paid' WHEN rh=0 AND rl=0 THEN 'unpaid' ELSE 'partial' END payment_status FROM balances;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS site_content (
 id INTEGER PRIMARY KEY CHECK(id=1), name TEXT NOT NULL, headline TEXT NOT NULL,
 intro TEXT NOT NULL, about TEXT NOT NULL, services_intro TEXT NOT NULL, address TEXT NOT NULL,
 landmark TEXT NOT NULL, phone TEXT NOT NULL, phone_alt TEXT, whatsapp TEXT NOT NULL,
 facebook TEXT, map_url TEXT, updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS products (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, name_en TEXT, category TEXT NOT NULL,
 description TEXT NOT NULL DEFAULT '', availability TEXT NOT NULL DEFAULT 'inquire' CHECK(availability IN ('inquire','available','seasonal','unavailable')),
 price_minor INTEGER CHECK(price_minor BETWEEN 0 AND 2147483647), image_url TEXT,
 featured INTEGER NOT NULL DEFAULT 0 CHECK(featured IN (0,1)), published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1)),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS products_published_category ON products(published,category);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS gallery (
 id TEXT PRIMARY KEY, caption TEXT NOT NULL, image_url TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1)),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
