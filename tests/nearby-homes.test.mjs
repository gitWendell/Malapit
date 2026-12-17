import test from 'node:test';
import assert from 'node:assert/strict';
import {distanceKm,nearbyHomes,NEARBY_LIMIT} from '../lib/nearby-homes.ts';
const cebu=[10.3157,123.8854],home=(id,lat,lng)=>({id,lat,lng});
test('an empty Cebu City search offers Lapu-Lapu homes nearest first, not other islands',()=>{
  const homes=[home('manila',14.5995,120.9842),home('danao',10.52,124.02),home('lapu-lapu',10.3103,123.9494)];
  assert.deepEqual(nearbyHomes(homes,cebu).map(item=>item.id),['lapu-lapu','danao']);
  const km=distanceKm(cebu,[14.5995,120.9842]);assert(km>560&&km<580);assert.equal(distanceKm(cebu,cebu),0);
});
test('nearby results are limited and may be empty',()=>{
  assert.equal(nearbyHomes(Array.from({length:20},(_,i)=>home(i,10.3,123.9)),cebu).length,NEARBY_LIMIT);assert.deepEqual(nearbyHomes([],cebu),[]);
});
