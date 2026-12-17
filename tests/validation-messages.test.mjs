import test from 'node:test';
import assert from 'node:assert/strict';
import '../lib/validation-messages.ts';
import {inquiryInput} from '../lib/validation.ts';
import {rentalBillFields,rentalBillInput} from '../lib/rental-bills.ts';
const messages=result=>result.error.issues.map(issue=>issue.path.join(' ')+': '+issue.message);
test('validation messages shown to people are plain and custom messages are kept',()=>{
  assert.deepEqual(messages(inquiryInput.safeParse({listingId:'a',message:'short',moveIn:'2027-01-01',occupants:21})),['message: Enter at least 10 characters.','occupants: Enter 20 or less.']);
  assert.deepEqual(messages(inquiryInput.safeParse({listingId:'a',message:'A long enough message',moveIn:'2027-01-01'})),['occupants: This is required.']);
  assert.deepEqual(messages(rentalBillFields.pick({amountCents:true}).safeParse({amountCents:0})),['amountCents: Enter an amount greater than zero.']);
});
test('bill rules spanning several fields still apply',()=>{
  const bill={requestId:crypto.randomUUID(),connectionId:crypto.randomUUID(),month:'2027-01',periodStart:'2027-01-10',periodEnd:'2027-01-01',dueDate:'2027-01-15',amountCents:500000,detailsConfirmed:true};
  assert(messages(rentalBillInput.safeParse(bill)).includes('periodEnd: The covered period must end on or after its start.'));
  assert.equal(rentalBillInput.safeParse({...bill,periodEnd:'2027-01-31'}).success,true);
});
