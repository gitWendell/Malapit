CREATE TABLE `home_alerts` (
	`user_id` text NOT NULL,
	`city` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `city`)
);

--> statement-breakpoint
-- A listing city can be a bare name ("Cebu City") or a full label ("Cebu City, Cebu").
CREATE TRIGGER notify_home_alert AFTER UPDATE OF status ON listings
WHEN NEW.status='published' AND OLD.status<>'published' AND coalesce(json_extract(NEW.data,'$.isDemo'),0)=0
BEGIN
 INSERT OR IGNORE INTO app_notifications(id,user_id,kind,target_id,created_at)
   SELECT 'home-alert:'||NEW.id||':'||a.user_id,a.user_id,'home_alert',NEW.id,strftime('%Y-%m-%dT%H:%M:%fZ','now')
   FROM home_alerts a WHERE a.user_id<>NEW.owner_id
   AND (lower(a.city)=lower(NEW.city) OR instr(lower(a.city),lower(NEW.city)||', ')=1)
   AND (SELECT count(*) FROM app_notifications)<10000;
END;
