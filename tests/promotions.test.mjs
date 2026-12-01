import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {PROMOTION_OFFER,promotionDestination,promotionOrderInput,promotionActionInput,isSponsored,promotionStatus,splitSponsored} from '../lib/promotions.ts';
const now=()=>new Date().toISOString(),day=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10),uuid=()=>crypto.randomUUID();
const destination={kind:'gcash',accountName:'FICTIONAL OPERATOR',accountNumber:'09000000000',bankName:'',instructions:'No real transfer'};
function fixture(){
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');for(const file of readdirSync(new URL('../drizzle/',import.meta.url)).filter(name=>name.endsWith('.sql')).sort())db.exec(readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8'));
 db.prepare('UPDATE sponsorship_settings SET operator_id=?,enabled=1,destination=?,version=2,updated_at=? WHERE id=1').run('operator',JSON.stringify(destination),now());
 function listing(owner='owner',status='published',confirmedAt=now()){
  const id=uuid(),photo=uuid();db.prepare("INSERT INTO media(id,owner_id,content_type,created_at,byte_size) VALUES(?,?,'image/jpeg',?,100)").run(photo,owner,now());
  db.prepare("INSERT INTO listings(id,owner_id,owner_name,title,city,status,data,created_at,confirmed_at) VALUES(?,?,'Owner','Fictional home','Cebu City',?,?,?,?)").run(id,owner,status,JSON.stringify({photos:['/api/media/'+photo]}),now(),confirmedAt);return{id,owner};
 }
 function order(home=listing(),overrides={}){const timestamp=now(),row={id:uuid(),listing_id:home.id,owner_id:home.owner,owner_name:'Fictional owner',operator_id:'operator',listing_title:'Fictional home',city:'Cebu City',price_cents:19900,days:7,terms_version:'2026-12-01',destination:JSON.stringify(destination),updated_by:home.owner,updated_at:timestamp,created_at:timestamp,created_day:day(),...overrides},keys=Object.keys(row);db.prepare(`INSERT INTO sponsorship_orders(${keys.join(',')}) VALUES(${keys.map(()=>'?').join(',')})`).run(...keys.map(key=>row[key]));return row.id;}
 const get=id=>db.prepare('SELECT * FROM sponsorship_orders WHERE id=?').get(id);
 function change(id,status,actor,fields={}){const row=get(id),update={status,updated_by:actor,updated_at:now(),version:row.version+1,...fields},keys=Object.keys(update);return db.prepare(`UPDATE sponsorship_orders SET ${keys.map(key=>key+'=?').join(',')} WHERE id=?`).run(...keys.map(key=>update[key]),id);}
 function report(id,ref='TEST-'+uuid()){return change(id,'payment_review',get(id).owner_id,{reference:ref,reference_key:'gcash:'+ref.toUpperCase().replace(/[^A-Z0-9]/g,''),paid_on:day(),report_count:get(id).report_count+1});}
 function activate(id,extra={}){const stamp=now();return change(id,'active','operator',{starts_at:stamp,ends_at:new Date(Date.parse(stamp)+7*86400000).toISOString(),received_at:stamp,updated_at:stamp,...extra});}
 return{db,listing,order,get,change,report,activate};
}
test('the approved offer is a fixed PHP 199 for seven days with explicit consent and real receiving details',()=>{
 assert.deepEqual(PROMOTION_OFFER,{priceCents:19900,days:7,termsVersion:'2026-12-01',slots:2});assert(promotionDestination.safeParse(destination).success);
 for(const update of [{accountNumber:'0'},{accountNumber:'0912345678'},{accountName:' '},{kind:'bank',bankName:''}])assert(!promotionDestination.safeParse({...destination,...update}).success);
 assert(!promotionOrderInput.safeParse({requestId:uuid(),listingId:uuid(),termsVersion:PROMOTION_OFFER.termsVersion,termsAccepted:false}).success);
 assert(!promotionActionInput.safeParse({action:'activate',version:1,receiptConfirmed:false}).success);assert(!promotionActionInput.safeParse({action:'refund',version:1,reason:'Refund test',reference:'REFUND-123',receiptConfirmed:true,refundSentConfirmed:false}).success);
});
test('the first configuration is closed, operator identity is fixed and settings use versions',()=>{
 const {db}=fixture();assert.throws(()=>db.prepare("UPDATE sponsorship_settings SET operator_id='intruder',version=3").run(),/SPONSOR_SETTINGS/);assert.throws(()=>db.prepare('UPDATE sponsorship_settings SET enabled=0').run(),/SPONSOR_SETTINGS/);
 db.prepare('UPDATE sponsorship_settings SET enabled=0,version=3,updated_at=?').run(now());assert.equal(db.prepare('SELECT enabled FROM sponsorship_settings').get().enabled,0);db.close();
});
test('orders require available approved homes and reject self-payments, altered fees and duplicate open orders',()=>{
 const {db,listing,order}=fixture();assert.throws(()=>order(listing('operator')),/SPONSOR_LISTING/);assert.throws(()=>order(listing('owner','pending')),/SPONSOR_LISTING/);assert.throws(()=>order(listing('owner','published',new Date(Date.now()-15*86400000).toISOString())),/SPONSOR_LISTING/);
 assert.throws(()=>order(undefined,{price_cents:1}),/sponsorship_amount/);assert.throws(()=>order(undefined,{days:30}),/sponsorship_amount/);assert.throws(()=>order(undefined,{status:'active'}),/SPONSOR_STATE/);
 const home=listing();order(home);assert.throws(()=>order(home),/UNIQUE/);assert.equal(db.prepare('SELECT count(*) n FROM rental_bills').get().n,0);assert.equal(db.prepare('SELECT count(*) n FROM rental_payments').get().n,0);db.close();
});
test('a reported transfer is not a received fee or active promotion; only the operator can start its exact seven days',()=>{
 const {db,order,get,change,report,activate}=fixture(),id=order();report(id);assert.equal(get(id).received_at,null);assert.equal(get(id).starts_at,null);assert.equal(get(id).status,'payment_review');
 const stamp=now();assert.throws(()=>change(id,'active','owner',{starts_at:stamp,ends_at:new Date(Date.parse(stamp)+7*86400000).toISOString(),received_at:stamp,updated_at:stamp}),/SPONSOR_STATE/);assert.throws(()=>activate(id,{ends_at:new Date(Date.parse(stamp)+8*86400000).toISOString()}),/SPONSOR_ACTIVATE/);
 activate(id);const saved=get(id);assert(saved.received_at);assert.equal(Date.parse(saved.ends_at)-Date.parse(saved.starts_at),7*86400000);assert.throws(()=>activate(id),/SPONSOR_STATE/);assert.equal(db.prepare("SELECT count(*) n FROM sponsorship_events WHERE action='active'").get().n,1);db.close();
});
test('original payment instructions and price cannot change, while correcting a report preserves each earlier reference',()=>{
 const {db,order,get,report,change}=fixture(),id=order();assert.throws(()=>db.prepare('UPDATE sponsorship_orders SET destination=? WHERE id=?').run(JSON.stringify({...destination,accountNumber:'09111111111'}),id),/SPONSOR_IMMUTABLE/);
 report(id,'FIRST-TRANSFER');change(id,'correction_needed','operator',{reason:'Please check the reference.'});report(id,'CORRECTED-TRANSFER');assert.equal(get(id).report_count,2);
 const history=db.prepare('SELECT details FROM sponsorship_events WHERE order_id=? ORDER BY version').all(id).map(row=>JSON.parse(row.details));assert(history.some(row=>row.reference==='FIRST-TRANSFER'));assert(history.some(row=>row.reference==='CORRECTED-TRANSFER'));assert.throws(()=>db.prepare('UPDATE sponsorship_events SET reason=?').run('hidden edit'),/SPONSOR_IMMUTABLE/);db.close();
});
test('the same payment reference cannot buy two promotions, even after an earlier report is corrected',()=>{
 const {db,order,get,report,change}=fixture(),first=order(),second=order();report(first,'SAME-REFERENCE');change(first,'correction_needed','operator',{reason:'Please use the correct reference.'});report(first,'NEW-REFERENCE');
 const before=db.prepare('SELECT count(*) n FROM sponsorship_events').get().n;assert.throws(()=>report(second,'SAME-REFERENCE'),/SPONSOR_REFERENCE/);assert.equal(get(second).status,'awaiting_payment');assert.equal(db.prepare('SELECT count(*) n FROM sponsorship_events').get().n,before);db.close();
});
test('unavailable homes cannot start a paid period; a received fee can instead have a manual full-refund record',()=>{
 const {db,order,get,report,activate,change}=fixture(),id=order();report(id);db.prepare("UPDATE listings SET status='withdrawn' WHERE id=?").run(get(id).listing_id);assert.throws(()=>activate(id),/SPONSOR_ACTIVATE/);
 const stamp=now();change(id,'refunded','operator',{reason:'Listing cannot run. Full refund sent.',received_at:stamp,refunded_at:stamp,updated_at:stamp,refund_reference:'REFUND-12345'});assert.equal(get(id).starts_at,null);assert.equal(get(id).status,'refunded');assert(get(id).received_at);assert(get(id).refunded_at);assert.throws(()=>change(id,'active','operator'),/SPONSOR_STATE/);db.close();
});
test('stopping retains receipt and dates; recording a refund stops the ad and cannot erase original history',()=>{
 const {db,order,get,report,activate,change}=fixture(),id=order();report(id);activate(id);const original=get(id);change(id,'stopped','owner',{reason:'The property is already rented.'});assert.equal(get(id).received_at,original.received_at);assert.equal(get(id).ends_at,original.ends_at);
 const stamp=now();change(id,'refunded','operator',{reason:'Manual full refund completed.',refunded_at:stamp,updated_at:stamp,refund_reference:'REFUND-54321'});assert.equal(get(id).received_at,original.received_at);assert.equal(get(id).refunded_at,stamp);assert.throws(()=>change(id,'refunded','operator',{reason:'Refund twice'}),/SPONSOR_STATE/);assert.equal(db.prepare('SELECT count(*) n FROM rental_payments').get().n,0);db.close();
});
test('cancelled orders still count toward daily limits and a payment report cannot add money to an unpaid order',()=>{
 const {db,listing,order,change,report,get}=fixture();for(let i=0;i<5;i++){const id=order();change(id,'cancelled','owner',{reason:'I have not paid this order.'});}assert.throws(()=>order(),/SPONSOR_LIMIT/);const id=order(listing('another'));const stamp=now();assert.throws(()=>change(id,'payment_review','another',{reference:'TRY-1234',reference_key:'gcash:TRY1234',paid_on:day(),report_count:1,received_at:stamp}),/SPONSOR_IMMUTABLE/);assert.equal(get(id).received_at,null);
 db.close();
});
test('sponsored selection uses matching homes only, rotates fairly, preserves organic sort and expires without a job',()=>{
 const clock=Date.parse('2026-12-01T02:00:00Z'),home=(id,extra={})=>({id,status:'published',confirmedAt:new Date(clock).toISOString(),sponsoredUntil:new Date(clock+7*86400000).toISOString(),price:1000,...extra});
 const matches=[home('a'),home('b'),home('c'),home('d'),home('free',{sponsoredUntil:null})],first=splitSponsored(matches,true,clock),next=splitSponsored(matches,true,clock+900000);
 assert.equal(first.sponsored.length,2);assert.equal(new Set([...first.sponsored,...first.organic].map(row=>row.id)).size,matches.length);assert.deepEqual(first.organic.map(row=>row.id),matches.filter(row=>!first.sponsored.includes(row)).map(row=>row.id));assert.notDeepEqual(first.sponsored.map(row=>row.id),next.sponsored.map(row=>row.id));
 const all=new Set();for(let i=0;i<4;i++)for(const row of splitSponsored(matches,true,clock+i*900000).sponsored)all.add(row.id);assert.deepEqual([...all].sort(),['a','b','c','d']);assert.equal(splitSponsored(matches,false,clock).sponsored.length,0);
 assert.equal(splitSponsored(matches,true,clock+7*86400000).sponsored.length,0);for(const update of [{status:'rented'},{status:'paused'},{isDemo:true},{confirmedAt:new Date(clock-15*86400000).toISOString()}])assert(!isSponsored(home('hidden',update),clock));
 assert.equal(splitSponsored([matches[4]],true,clock).sponsored.length,0);assert.equal(promotionStatus({status:'active',endsAt:new Date(clock).toISOString()},clock),'expired');
});
