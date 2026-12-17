import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {findHomeAlert,homeAlertInput} from '../lib/home-alerts.ts';
import {actionableNotificationSql} from '../lib/notification-jobs.ts';
import {notificationHref,notificationId} from '../lib/notifications.ts';

function database(){const db=new DatabaseSync(':memory:');for(const name of readdirSync(new URL('../drizzle/',import.meta.url)).filter(n=>n.endsWith('.sql')).sort())db.exec(readFileSync(new URL('../drizzle/'+name,import.meta.url),'utf8'));return db;}
const follow=(db,user,city)=>db.prepare('INSERT INTO home_alerts VALUES(?,?,?)').run(user,city,new Date().toISOString());
function submit(db,city,extra={}){const id=crypto.randomUUID(),photo=crypto.randomUUID(),now=new Date().toISOString();
  db.prepare("INSERT INTO media(id,owner_id,content_type,created_at,byte_size,state) VALUES(?,'owner','image/jpeg',?,1000,'ready')").run(photo,now);
  db.prepare("INSERT INTO listings(id,owner_id,owner_name,title,city,status,data,created_at,confirmed_at) VALUES(?,'owner','Owner','Fictional home',?,'pending',?,?,?)").run(id,city,JSON.stringify({photos:['/api/media/'+photo],...extra}),now,now);return id;}
const status=(db,id,value)=>db.prepare('UPDATE listings SET status=? WHERE id=?').run(value,id);
const alerted=db=>db.prepare("SELECT user_id FROM app_notifications WHERE kind='home_alert' ORDER BY user_id").all().map(row=>row.user_id);

test('approval alerts each follower of that city once, never the owner',()=>{
  const db=database();follow(db,'renter','Cebu City, Cebu');follow(db,'second','Cebu City, Cebu');follow(db,'owner','Cebu City, Cebu');follow(db,'elsewhere','Lapu-Lapu City, Cebu');
  const id=submit(db,'Cebu City, Cebu');assert.deepEqual(alerted(db),[]);
  status(db,id,'published');assert.deepEqual(alerted(db),['renter','second']);
  status(db,id,'paused');status(db,id,'published');assert.deepEqual(alerted(db),['renter','second']);
  const alert=db.prepare("SELECT id,target_id FROM app_notifications WHERE kind='home_alert'").get();assert(notificationId.safeParse(alert.id).success);assert.equal(notificationHref('home_alert',alert.target_id),'/?view=explore&home='+id);db.close();
});
test('a listing saved with only its city name matches, but similar names and demos do not',()=>{
  const db=database();follow(db,'renter','Cebu City, Cebu');
  for(const city of ['Cebu','Cebu City, Bohol','Cebu%'])status(db,submit(db,city),'published');
  status(db,submit(db,'Cebu City',{isDemo:true}),'published');assert.deepEqual(alerted(db),[]);
  status(db,submit(db,'Cebu City'),'published');assert.deepEqual(alerted(db),['renter']);db.close();
});
test('an alert stops being sent after the home is taken',()=>{
  const db=database();follow(db,'renter','Cebu City, Cebu');const id=submit(db,'Cebu City, Cebu');status(db,id,'published');
  const actionable=()=>db.prepare(`SELECT ${actionableNotificationSql} AS yes FROM app_notifications n WHERE n.kind='home_alert'`).get().yes;
  assert.equal(actionable(),1);status(db,id,'rented');assert.equal(actionable(),0);db.close();
});
test('searches and saved alerts match by full label or city name',()=>{
  const alerts=['Cebu City, Cebu'];assert.equal(findHomeAlert(alerts,'cebu city'),alerts[0]);assert.equal(findHomeAlert(alerts,'Cebu City, Cebu'),alerts[0]);assert.equal(findHomeAlert(alerts,'Cebu'),undefined);assert.equal(findHomeAlert(alerts,''),undefined);
  assert(homeAlertInput.safeParse({city:'Cebu City, Cebu',enabled:true}).success);assert(!homeAlertInput.safeParse({city:'Cebu City',enabled:true}).success);
});
