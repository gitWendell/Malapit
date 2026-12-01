CREATE TABLE `sponsorship_events` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`order_id` text NOT NULL,
	`version` integer NOT NULL,
	`action` text NOT NULL,
	`actor_id` text NOT NULL,
	`reason` text NOT NULL,
	`details` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `sponsorship_orders`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sponsorship_event_version` ON `sponsorship_events` (`order_id`,`version`);--> statement-breakpoint
CREATE TABLE `sponsorship_orders` (
	`id` text PRIMARY KEY NOT NULL,
	`listing_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`owner_name` text NOT NULL,
	`operator_id` text NOT NULL,
	`listing_title` text NOT NULL,
	`city` text NOT NULL,
	`price_cents` integer NOT NULL,
	`days` integer NOT NULL,
	`terms_version` text NOT NULL,
	`destination` text NOT NULL,
	`status` text DEFAULT 'awaiting_payment' NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`report_count` integer DEFAULT 0 NOT NULL,
	`reference` text DEFAULT '' NOT NULL,
	`reference_key` text DEFAULT '' NOT NULL,
	`paid_on` text,
	`report_note` text DEFAULT '' NOT NULL,
	`starts_at` text,
	`ends_at` text,
	`received_at` text,
	`refunded_at` text,
	`refund_reference` text DEFAULT '' NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	`updated_by` text NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text NOT NULL,
	`created_day` text NOT NULL,
	FOREIGN KEY (`listing_id`) REFERENCES `listings`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "sponsorship_status" CHECK("sponsorship_orders"."status" IN('awaiting_payment','payment_review','correction_needed','active','stopped','expired','cancelled','refunded')),
	CONSTRAINT "sponsorship_amount" CHECK("sponsorship_orders"."price_cents"=19900 AND "sponsorship_orders"."days"=7 AND "sponsorship_orders"."terms_version"='2026-12-01')
);
--> statement-breakpoint
CREATE INDEX `sponsorship_owner` ON `sponsorship_orders` (`owner_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `sponsorship_operator` ON `sponsorship_orders` (`operator_id`,`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `sponsorship_daily` ON `sponsorship_orders` (`owner_id`,`created_day`);--> statement-breakpoint
CREATE INDEX `sponsorship_active` ON `sponsorship_orders` (`status`,`ends_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `sponsorship_open_listing` ON `sponsorship_orders` (`listing_id`) WHERE "sponsorship_orders"."status" IN('awaiting_payment','payment_review','correction_needed','active');--> statement-breakpoint
CREATE TABLE `sponsorship_references` (
	`key` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `sponsorship_orders`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `sponsorship_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`operator_id` text,
	`enabled` integer DEFAULT false NOT NULL,
	`destination` text,
	`version` integer DEFAULT 1 NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "sponsorship_settings_singleton" CHECK("sponsorship_settings"."id"=1 AND "sponsorship_settings"."version">0 AND "sponsorship_settings"."enabled" IN(0,1))
);
--> statement-breakpoint
INSERT INTO sponsorship_settings(id,updated_at) VALUES(1,'1970-01-01T00:00:00.000Z');
--> statement-breakpoint
CREATE TRIGGER sponsorship_settings_guard BEFORE UPDATE ON sponsorship_settings BEGIN
 SELECT CASE WHEN NEW.id<>OLD.id OR (OLD.operator_id IS NOT NULL AND NEW.operator_id IS NOT OLD.operator_id)
   OR NEW.operator_id IS NULL OR length(NEW.operator_id)<1 OR NEW.version<>OLD.version+1 OR NEW.updated_at<OLD.updated_at
   OR NOT json_valid(NEW.destination) OR json_extract(NEW.destination,'$.kind') NOT IN('gcash','maya','bank')
   OR length(trim(coalesce(json_extract(NEW.destination,'$.accountName'),'')))<2
   OR length(coalesce(json_extract(NEW.destination,'$.accountNumber'),''))<5 THEN RAISE(ABORT,'SPONSOR_SETTINGS') END;
END;
--> statement-breakpoint
CREATE TRIGGER sponsorship_order_insert BEFORE INSERT ON sponsorship_orders BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM sponsorship_settings s WHERE s.id=1 AND s.enabled=1 AND s.operator_id=NEW.operator_id AND s.destination=NEW.destination)
   THEN RAISE(ABORT,'SPONSOR_CLOSED') END;
 SELECT CASE WHEN NEW.owner_id=NEW.operator_id OR NOT EXISTS(SELECT 1 FROM listings l WHERE l.id=NEW.listing_id AND l.owner_id=NEW.owner_id AND l.title=NEW.listing_title AND l.city=NEW.city
   AND l.status='published' AND coalesce(json_extract(l.data,'$.isDemo'),0)=0 AND julianday(l.confirmed_at)>julianday('now','-14 days') AND julianday(l.confirmed_at)<=julianday('now','+5 minutes'))
   THEN RAISE(ABORT,'SPONSOR_LISTING') END;
 SELECT CASE WHEN NEW.status<>'awaiting_payment' OR NEW.version<>1 OR NEW.report_count<>0 OR NEW.reference<>'' OR NEW.reference_key<>'' OR NEW.paid_on IS NOT NULL OR NEW.report_note<>''
   OR NEW.starts_at IS NOT NULL OR NEW.ends_at IS NOT NULL OR NEW.received_at IS NOT NULL OR NEW.refunded_at IS NOT NULL OR NEW.refund_reference<>'' OR NEW.reason<>''
   OR NEW.updated_by<>NEW.owner_id OR NEW.updated_at<>NEW.created_at OR NEW.created_day<>date(NEW.created_at,'+8 hours')
   THEN RAISE(ABORT,'SPONSOR_STATE') END;
 SELECT CASE WHEN (SELECT count(*) FROM sponsorship_orders)>=1000 OR (SELECT count(*) FROM sponsorship_orders WHERE owner_id=NEW.owner_id AND created_day=NEW.created_day)>=5
   THEN RAISE(ABORT,'SPONSOR_LIMIT') END;
END;
--> statement-breakpoint
CREATE TRIGGER sponsorship_order_update BEFORE UPDATE ON sponsorship_orders BEGIN
 SELECT CASE WHEN NEW.id<>OLD.id OR NEW.listing_id<>OLD.listing_id OR NEW.owner_id<>OLD.owner_id OR NEW.owner_name<>OLD.owner_name OR NEW.operator_id<>OLD.operator_id
   OR NEW.listing_title<>OLD.listing_title OR NEW.city<>OLD.city OR NEW.price_cents<>OLD.price_cents OR NEW.days<>OLD.days OR NEW.terms_version<>OLD.terms_version
   OR NEW.destination<>OLD.destination OR NEW.created_at<>OLD.created_at OR NEW.created_day<>OLD.created_day THEN RAISE(ABORT,'SPONSOR_IMMUTABLE') END;
 SELECT CASE WHEN NEW.version<>OLD.version+1 OR NEW.updated_by NOT IN(OLD.owner_id,OLD.operator_id) OR NEW.updated_at<OLD.updated_at OR length(NEW.reason)>300
   OR NOT (
     (OLD.status='awaiting_payment' AND NEW.status='payment_review' AND NEW.updated_by=OLD.owner_id) OR
     (OLD.status='correction_needed' AND NEW.status='payment_review' AND NEW.updated_by=OLD.owner_id) OR
     (OLD.status='awaiting_payment' AND NEW.status='cancelled') OR
     (OLD.status IN('payment_review','correction_needed') AND NEW.status='cancelled' AND NEW.updated_by=OLD.operator_id) OR
     (OLD.status='payment_review' AND NEW.status IN('active','correction_needed') AND NEW.updated_by=OLD.operator_id) OR
     (OLD.status='active' AND NEW.status='stopped') OR
     (OLD.status='active' AND NEW.status='expired' AND julianday(OLD.ends_at)<=julianday('now')) OR
     (OLD.status IN('payment_review','correction_needed','active','stopped','expired') AND NEW.status='refunded' AND NEW.updated_by=OLD.operator_id)
   ) THEN RAISE(ABORT,'SPONSOR_STATE') END;
 SELECT CASE WHEN NEW.status IN('cancelled','stopped','correction_needed','refunded') AND length(trim(NEW.reason))<5 THEN RAISE(ABORT,'SPONSOR_REASON') END;
 SELECT CASE WHEN NEW.status='payment_review' AND (NEW.report_count<>OLD.report_count+1 OR NEW.report_count>5 OR length(NEW.reference_key)<5 OR length(trim(NEW.reference)) NOT BETWEEN 4 AND 100
   OR length(NEW.report_note)>300 OR NEW.paid_on IS NULL OR date(NEW.paid_on,'+0 days') IS NOT NEW.paid_on OR NEW.paid_on>date('now','+8 hours') OR NEW.paid_on<OLD.created_day)
   THEN RAISE(ABORT,'SPONSOR_REPORT') END;
 SELECT CASE WHEN NEW.status<>'payment_review' AND (NEW.reference<>OLD.reference OR NEW.reference_key<>OLD.reference_key OR NEW.paid_on IS NOT OLD.paid_on OR NEW.report_note<>OLD.report_note OR NEW.report_count<>OLD.report_count)
   THEN RAISE(ABORT,'SPONSOR_IMMUTABLE') END;
 SELECT CASE WHEN NEW.status='active' AND (NEW.starts_at IS NOT NEW.updated_at OR NEW.received_at IS NOT NEW.updated_at OR NEW.ends_at IS NULL
   OR unixepoch(NEW.ends_at)-unixepoch(NEW.starts_at)<>604800 OR julianday(NEW.starts_at)>julianday('now','+1 minute') OR julianday(NEW.starts_at)<julianday('now','-1 minute')
   OR NOT EXISTS(SELECT 1 FROM listings l WHERE l.id=OLD.listing_id AND l.owner_id=OLD.owner_id AND l.status='published' AND coalesce(json_extract(l.data,'$.isDemo'),0)=0
     AND julianday(l.confirmed_at)>julianday('now','-14 days') AND julianday(l.confirmed_at)<=julianday('now','+5 minutes')))
   THEN RAISE(ABORT,'SPONSOR_ACTIVATE') END;
 SELECT CASE WHEN NEW.status<>'active' AND (NEW.starts_at IS NOT OLD.starts_at OR NEW.ends_at IS NOT OLD.ends_at) THEN RAISE(ABORT,'SPONSOR_IMMUTABLE') END;
 SELECT CASE WHEN NEW.status NOT IN('active','refunded') AND NEW.received_at IS NOT OLD.received_at THEN RAISE(ABORT,'SPONSOR_IMMUTABLE') END;
 SELECT CASE WHEN NEW.status='refunded' AND (NEW.refunded_at IS NOT NEW.updated_at OR NEW.received_at IS NOT coalesce(OLD.received_at,NEW.updated_at) OR length(trim(NEW.refund_reference)) NOT BETWEEN 4 AND 100)
   THEN RAISE(ABORT,'SPONSOR_REFUND') END;
 SELECT CASE WHEN NEW.status<>'refunded' AND (NEW.refunded_at IS NOT OLD.refunded_at OR NEW.refund_reference<>OLD.refund_reference) THEN RAISE(ABORT,'SPONSOR_IMMUTABLE') END;
END;
--> statement-breakpoint
CREATE TRIGGER sponsorship_order_created AFTER INSERT ON sponsorship_orders BEGIN
 INSERT INTO sponsorship_events(order_id,version,action,actor_id,reason,details,created_at)
 VALUES(NEW.id,NEW.version,NEW.status,NEW.updated_by,NEW.reason,json_object('reference','','paidOn',NULL,'note','','refundReference',''),NEW.created_at);
END;
--> statement-breakpoint
CREATE TRIGGER sponsorship_order_changed AFTER UPDATE ON sponsorship_orders BEGIN
 INSERT INTO sponsorship_references(key,order_id) SELECT NEW.reference_key,NEW.id WHERE NEW.status='payment_review'
   ON CONFLICT(key) DO NOTHING;
 SELECT CASE WHEN NEW.status='payment_review' AND EXISTS(SELECT 1 FROM sponsorship_references WHERE key=NEW.reference_key AND order_id<>NEW.id)
   THEN RAISE(ABORT,'SPONSOR_REFERENCE') END;
 INSERT INTO sponsorship_events(order_id,version,action,actor_id,reason,details,created_at)
 VALUES(NEW.id,NEW.version,NEW.status,NEW.updated_by,NEW.reason,json_object('reference',NEW.reference,'paidOn',NEW.paid_on,'note',NEW.report_note,'refundReference',NEW.refund_reference),NEW.updated_at);
 INSERT OR IGNORE INTO app_notifications(id,user_id,kind,target_id,created_at)
 SELECT 'promotion:'||NEW.id||':'||NEW.version,CASE WHEN NEW.updated_by=NEW.owner_id THEN NEW.operator_id ELSE NEW.owner_id END,'promotion',NEW.id,NEW.updated_at
 WHERE NEW.status<>'expired' AND (SELECT count(*) FROM app_notifications)<10000;
END;
--> statement-breakpoint
CREATE TRIGGER sponsorship_event_immutable BEFORE UPDATE ON sponsorship_events BEGIN SELECT RAISE(ABORT,'SPONSOR_IMMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER sponsorship_reference_immutable BEFORE UPDATE ON sponsorship_references BEGIN SELECT RAISE(ABORT,'SPONSOR_IMMUTABLE'); END;

--> statement-breakpoint
CREATE INDEX inquiries_promotion_period ON inquiries(listing_id,is_demo,created_at);
