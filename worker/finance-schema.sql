CREATE TABLE IF NOT EXISTS finance_settings(singleton INTEGER PRIMARY KEY CHECK(singleton=1),currency TEXT NOT NULL CHECK(length(currency)=3 AND currency NOT GLOB '*[^A-Z]*'));
INSERT OR IGNORE INTO finance_settings VALUES (1,'ILS');
CREATE TABLE IF NOT EXISTS payments (
 id TEXT PRIMARY KEY NOT NULL, farmer_id TEXT NOT NULL REFERENCES farmers(id), order_id TEXT REFERENCES orders(id),
 amount_minor INTEGER NOT NULL CHECK(typeof(amount_minor)='integer' AND amount_minor BETWEEN 1 AND 999999999999),
 paid_on TEXT NOT NULL,method TEXT NOT NULL CHECK(method IN ('cash','transfer','check','other')),
 notes TEXT NOT NULL CHECK(length(notes)<=2000),recorded_by TEXT NOT NULL REFERENCES profiles(id),recorded_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 voided_at TEXT,voided_by TEXT REFERENCES profiles(id),void_reason TEXT,
 CHECK((voided_at IS NULL AND voided_by IS NULL AND void_reason IS NULL) OR
 (voided_at IS NOT NULL AND voided_by IS NOT NULL AND length(trim(void_reason)) BETWEEN 1 AND 2000))
);
CREATE TABLE IF NOT EXISTS checks (
 payment_id TEXT PRIMARY KEY NOT NULL REFERENCES payments(id),check_number TEXT NOT NULL CHECK(length(trim(check_number)) BETWEEN 1 AND 100),
 bank TEXT NOT NULL CHECK(length(bank)<=160),issued_on TEXT NOT NULL,due_on TEXT NOT NULL CHECK(due_on>=issued_on),
 status TEXT NOT NULL CHECK(status IN ('received','deposited','cleared','bounced','cancelled')),changed_by TEXT NOT NULL REFERENCES profiles(id),reason TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS finance_events(
 id INTEGER PRIMARY KEY,payment_id TEXT NOT NULL REFERENCES payments(id),action TEXT NOT NULL,previous_status TEXT,new_status TEXT,
 reason TEXT,actor TEXT NOT NULL REFERENCES profiles(id),at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS payments_farmer_idx ON payments(farmer_id,paid_on);
CREATE INDEX IF NOT EXISTS payments_order_idx ON payments(order_id);
CREATE INDEX IF NOT EXISTS checks_due_idx ON checks(due_on) WHERE status IN ('received','deposited');
CREATE INDEX IF NOT EXISTS finance_events_payment_idx ON finance_events(payment_id,id);
CREATE TRIGGER IF NOT EXISTS payment_order_validate BEFORE INSERT ON payments
 WHEN NEW.order_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM orders WHERE id=NEW.order_id AND farmer_id=NEW.farmer_id AND status<>'cancelled')
 BEGIN SELECT RAISE(ABORT,'invalid order/farmer'); END;
CREATE TRIGGER IF NOT EXISTS payment_recorded AFTER INSERT ON payments
 BEGIN INSERT INTO finance_events(payment_id,action,new_status,actor) VALUES(NEW.id,'recorded',CASE WHEN NEW.method='check' THEN 'received' END,NEW.recorded_by); END;
CREATE TRIGGER IF NOT EXISTS check_updated AFTER UPDATE OF status ON checks
 BEGIN INSERT INTO finance_events(payment_id,action,previous_status,new_status,reason,actor) VALUES(NEW.payment_id,'check_status',OLD.status,NEW.status,NEW.reason,NEW.changed_by); END;
CREATE TRIGGER IF NOT EXISTS payment_voided AFTER UPDATE OF voided_at ON payments WHEN OLD.voided_at IS NULL AND NEW.voided_at IS NOT NULL
 BEGIN INSERT INTO finance_events(payment_id,action,reason,actor) VALUES(NEW.id,'voided',NEW.void_reason,NEW.voided_by); END;
CREATE VIEW IF NOT EXISTS finance_payment_register AS SELECT p.*,c.check_number,c.bank,c.issued_on check_issued,c.due_on check_due,c.status check_status,
 CASE WHEN p.voided_at IS NULL AND (p.method<>'check' OR c.status='cleared') THEN p.amount_minor ELSE 0 END collected_minor,
 CASE WHEN p.voided_at IS NULL AND c.status IN ('received','deposited') THEN p.amount_minor ELSE 0 END pending_minor
 FROM payments p LEFT JOIN checks c ON c.payment_id=p.id;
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
