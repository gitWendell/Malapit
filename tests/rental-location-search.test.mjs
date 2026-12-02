import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {barangaySearchPrefixes, listingMatchesRentalPlace, locationSearchWords, resolveRentalPlace, searchRentalPlaces} from '../lib/rental-location-search.ts';

const root = new URL('../public/locations/', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const index = read('index.json'), manifest = read('search/index.json');
function lookup(value, preferred = '') {
  const rows = barangaySearchPrefixes(value).filter(prefix => manifest.prefixes.includes(prefix)).flatMap(prefix => read(`search/${manifest.version}/${prefix}.json`));
  return searchRentalPlaces(index, rows, value, preferred);
}
const resolve = value => resolveRentalPlace(index, lookup(value), value);

test('Bogo moves to its nationwide city point without relying on any listings', () => {
  for (const value of ['bogo', 'BOGO', 'Bogo City', 'City of Bogo', 'Bogo City, Cebu', '  bogo  ']) {
    const place = resolve(value);
    assert.equal(place?.kind, 'city', value);
    assert.equal(place?.label, 'Bogo City, Cebu', value);
    assert.ok(place.center[0] > 10.9 && place.center[0] < 11.2);
    assert.ok(place.center[1] > 123.8 && place.center[1] < 124.2);
    assert.equal(place.approximate, false);
  }
});

test('municipality search works beyond the old popular-city list', () => {
  for (const [value, label] of [['Daanbantayan', 'Daanbantayan, Cebu'], ['Medellin, Cebu', 'Medellin, Cebu'], ['Consolacion', 'Consolacion, Cebu']]) {
    assert.equal(resolve(value)?.label, label);
  }
});

test('barangays resolve by name and by city-qualified names in either order', () => {
  for (const value of ['Lahug, Cebu City', 'Cebu City Lahug', 'Brgy. Lahug, Cebu City', 'barangay lahug cebu']) {
    const place = resolve(value);
    assert.equal(place?.kind, 'barangay', value);
    assert.equal(place?.label, 'Lahug, Cebu City, Cebu', value);
    assert.equal(place.zoom, 15);
  }
  assert.equal(resolve('Lahug'), undefined); // Lahug also exists outside Cebu.
  assert.ok(lookup('Lahug').some(place => place.label === 'Lahug, Cebu City, Cebu'));
  assert.equal(resolve('Marigondon Lapu-Lapu')?.label, 'Marigondon, Lapu-Lapu City, Cebu');
});

test('repeated municipality and barangay names need an explicit choice', () => {
  assert.equal(resolve('San Jose'), undefined);
  assert.equal(resolve('Banilad'), undefined);
  assert.equal(resolve('San Jose, Batangas')?.label, 'San Jose, Batangas');
  assert.equal(resolve('Banilad, Mandaue City')?.label, 'Banilad, Mandaue City, Cebu');
  assert.equal(lookup('Banilad', 'Cebu City')[0].label, 'Banilad, Cebu City, Cebu');
});

test('accented names, punctuation and common place prefixes normalize safely', () => {
  assert.deepEqual(locationSearchWords('Brgy. Santo Niño, Cebu City'), ['santo', 'nino', 'cebu']);
  assert.deepEqual(barangaySearchPrefixes('Barangay Lahug / Cebu City'), ['la', 'ce']);
  assert.deepEqual(barangaySearchPrefixes('../../?'), []);
  assert.ok(lookup('Santo Nino Cebu City').some(place => place.name === 'Santo Niño'));
});

test('qualified place selection keeps listings in the correct city and barangay', () => {
  const lahug = resolve('Lahug, Cebu City'), city = resolve('Cebu City');
  for (const label of ['Cebu City', 'City of Cebu', 'Cebu City, Cebu']) {
    assert.equal(listingMatchesRentalPlace({city: label, neighborhood: 'Lahug'}, lahug, index.cities), true);
    assert.equal(listingMatchesRentalPlace({city: label, neighborhood: 'Mabolo'}, lahug, index.cities), false);
    assert.equal(listingMatchesRentalPlace({city: label, neighborhood: 'Mabolo'}, city, index.cities), true);
  }
  const banilad = resolve('Banilad, Cebu City');
  assert.equal(listingMatchesRentalPlace({city: 'Mandaue City, Cebu', neighborhood: 'Banilad'}, banilad, index.cities), false);
  assert.equal(listingMatchesRentalPlace({city: 'Cebu City, Cebu', neighborhood: 'Brgy. Banilad'}, banilad, index.cities), true);
});

test('same-named cities retain their own province point', () => {
  const place = resolve('Bacolod, Lanao del Norte');
  assert.equal(place?.city.provinceName, 'Lanao del Norte');
  assert.ok(place.center[0] < 9);
  assert.ok(place.center[1] > 123.5);
});

test('unknown places do not silently select an unrelated location', () => {
  assert.deepEqual(lookup('ThisPlaceDoesNotExist12345'), []);
  assert.equal(resolve('ThisPlaceDoesNotExist12345'), undefined);
  assert.deepEqual(lookup(''), []);
});

test('barangays missing a point explicitly use their own city overview', () => {
  const city = index.cities.find(city => city.name === 'Manila');
  const area = read(`areas/${city.areaCode}.json`);
  const barangay = area.cities[city.code].find(barangay => !barangay.point);
  const place = searchRentalPlaces(index, [[city.code, barangay]], `${barangay.name}, Manila`)[0];
  assert.equal(place.approximate, true);
  assert.deepEqual(place.center, resolve('Manila').center);
  assert.ok(place.zoom < 15);
});

test('public search shards cover all barangays using their reviewed source data', () => {
  const seen = new Set(), sources = new Map();
  for (const city of index.cities) {
    if (!sources.has(city.areaCode)) sources.set(city.areaCode, read(`areas/${city.areaCode}.json`));
  }
  const cities = new Map(index.cities.map(city => [city.code, city]));
  for (const prefix of manifest.prefixes) {
    assert.match(prefix, /^[a-z0-9]{1,2}$/);
    const inShard = new Set();
    for (const [cityCode, barangay] of read(`search/${manifest.version}/${prefix}.json`)) {
      assert.ok(!inShard.has(barangay.code)); inShard.add(barangay.code); seen.add(barangay.code);
      assert.ok(barangaySearchPrefixes(barangay.name).includes(prefix));
      const city = cities.get(cityCode);
      const original = sources.get(city.areaCode).cities[cityCode].find(value => value.code === barangay.code);
      assert.deepEqual(barangay, original);
    }
  }
  assert.equal(seen.size, 42010);
});
