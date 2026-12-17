import test from 'node:test';
import assert from 'node:assert/strict';
import {signInAvailable,photoStorageAvailable} from '../lib/supabase-health.ts';
import {createRequestAuth,AuthUnavailableError} from '../lib/auth.ts';
const config={AUTH_MODE:'supabase',SUPABASE_URL:'https://malapit-health-test.supabase.co',SUPABASE_PUBLISHABLE_KEY:'publishable',SUPABASE_SECRET_KEY:'secret'};
const down=async()=>{throw new TypeError('DNS lookup failed');};
const status=code=>async()=>new Response(null,{status:code});
test('a paused project, server error or missing setup is unavailable',async()=>{
  for(const check of [signInAvailable,photoStorageAvailable]){
    assert.equal(await check(config,down),false);
    for(const code of [500,530,540])assert.equal(await check(config,status(code)),false);
    for(const code of [200,401])assert.equal(await check(config,status(code)),true);
    assert.equal(await check({AUTH_MODE:'supabase'},status(200)),false);
  }
});
test('each check sends only its own key to the project host',async()=>{
  const seen=[];const record=async(url,init)=>{seen.push([url,init.headers.apikey]);return new Response(null);};
  await signInAvailable(config,record);await photoStorageAvailable(config,record);
  assert.deepEqual(seen,[[config.SUPABASE_URL+'/auth/v1/health','publishable'],[config.SUPABASE_URL+'/storage/v1/bucket','secret']]);
});
test('sign-in reports an outage instead of redirecting to an unreachable host',async()=>{
  await assert.rejects(createRequestAuth(new Request('https://malapit.example/auth/signin'),config,down).signIn('/'),AuthUnavailableError);
});
