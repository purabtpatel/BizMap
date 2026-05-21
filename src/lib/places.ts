import { PlaceResult } from '../types';
import { useLogStore } from '../store/useLogStore';
import { savePlaces, saveOrigin, getOriginsForStreet, getPlacesForStreet } from './database';

const API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY!;
const GEOCODE_URL = 'https://maps.googleapis.com/maps/api/geocode/json';
const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

// L1: in-session cache keyed by "streetName|locality"
const placesCache = new Map<string, PlaceResult[]>();
const geoCache = new Map<string, GeoInfo | null>();

function coordKey(lat: number, lng: number): string {
  return `${lat.toFixed(3)},${lng.toFixed(3)}`;
}

function streetKey(streetName: string, locality: string): string {
  return `${streetName.toLowerCase()}|${locality.toLowerCase()}`;
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const log = useLogStore.getState;

// Expand common street suffix abbreviations to match OSM full names
const SUFFIX_MAP: Record<string, string> = {
  St: 'Street', Ave: 'Avenue', Blvd: 'Boulevard', Dr: 'Drive',
  Rd: 'Road', Ln: 'Lane', Ct: 'Court', Pl: 'Place',
  Pkwy: 'Parkway', Hwy: 'Highway', Fwy: 'Freeway', Expy: 'Expressway',
};

function normalizeStreetName(name: string): string {
  return name.replace(/\b(\w+)$/, (m) => SUFFIX_MAP[m] ?? m);
}

// Returns "south,west,north,east" bbox string; 0.02° ≈ 2.2 km at mid-latitudes
function buildBbox(lat: number, lng: number): string {
  const d = 0.02;
  return `${lat - d},${lng - d},${lat + d},${lng + d}`;
}

const OSM_BUSINESS_TAGS = new Set([
  'shop', 'amenity', 'office', 'tourism', 'craft',
  'leisure', 'healthcare', 'brand',
]);

interface OsmElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

function classifyOsmType(tags: Record<string, string>): 'business' | 'residential' {
  const building = tags['building'] ?? '';
  if (['residential', 'apartments', 'house', 'detached', 'semidetached_house'].includes(building)) {
    return 'residential';
  }
  if ('residential' in tags) return 'residential';
  for (const key of OSM_BUSINESS_TAGS) {
    if (key in tags) return 'business';
  }
  return tags['name'] ? 'business' : 'residential';
}

function parseOsmElements(elements: OsmElement[], streetName: string, locality: string): PlaceResult[] {
  const results: PlaceResult[] = [];
  for (const el of elements) {
    const tags = el.tags ?? {};
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (lat === undefined || lon === undefined) continue;

    const name = tags['name'];
    const houseNumber = tags['addr:housenumber'];
    if (!name && !houseNumber) continue;

    const street = tags['addr:street'] ?? streetName;
    const displayName = name || `${houseNumber} ${street}`;
    const address = [houseNumber ? `${houseNumber} ${street}` : street, locality]
      .filter(Boolean).join(', ');

    const categoryTags = ['amenity', 'shop', 'office', 'tourism', 'craft', 'leisure', 'healthcare'];
    const category = categoryTags.map((k) => tags[k]).find(Boolean);
    const phone = tags['phone'] ?? tags['contact:phone'];
    const website = tags['website'] ?? tags['contact:website'];

    results.push({
      place_id: `osm_${el.type}_${el.id}`,
      name: displayName,
      address,
      lat,
      lng: lon,
      type: classifyOsmType(tags),
      category,
      phone,
      website,
    });
  }
  return results;
}

async function fetchFromOverpass(
  streetName: string,
  locality: string,
  lat: number,
  lng: number,
): Promise<PlaceResult[]> {
  const bbox = buildBbox(lat, lng);

  const buildQuery = (street: string) => [
    '[out:json][timeout:60];',
    `way["name"~"^${street}$",i]["highway"](${bbox})->.street;`,
    '(',
    '  node(around.street:40)["name"]["amenity"];',
    '  node(around.street:40)["name"]["shop"];',
    '  node(around.street:40)["name"]["office"];',
    '  node(around.street:40)["name"]["tourism"];',
    '  node(around.street:40)["name"]["craft"];',
    '  node(around.street:40)["name"]["leisure"];',
    '  way(around.street:40)["name"]["amenity"];',
    '  way(around.street:40)["name"]["shop"];',
    '  way(around.street:40)["name"]["office"];',
    `  node["addr:street"~"^${street}$",i]["addr:housenumber"](${bbox});`,
    `  way["addr:street"~"^${street}$",i]["addr:housenumber"](${bbox});`,
    ');',
    'out center tags;',
  ].join('\n');

  async function runQuery(street: string): Promise<OsmElement[]> {
    const t0 = Date.now();
    const res = await fetch(OVERPASS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(buildQuery(street))}`,
    });
    if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
    const json = await res.json();
    log().addLog({
      ts: t0, type: 'overpass', status: 'ok',
      resultCount: json.elements.length, durationMs: Date.now() - t0,
      info: `"${street}", ${locality} — ${json.elements.length} elements`,
    });
    return json.elements as OsmElement[];
  }

  const normalizedName = normalizeStreetName(streetName);
  let elements = await runQuery(normalizedName);
  // If normalization changed the name and returned nothing, retry with original
  if (elements.length === 0 && normalizedName !== streetName) {
    elements = await runQuery(streetName);
  }

  return parseOsmElements(elements, streetName, locality);
}

interface GeoInfo {
  streetName: string;
  streetNameShort: string;
  streetNumber: number;
  locality: string;
  state: string;
}

export function clearSessionCache(): void {
  placesCache.clear();
  geoCache.clear();
}

export function getSessionCacheEntries(): { key: string; count: number; samples: string[] }[] {
  return Array.from(placesCache.entries()).map(([key, places]) => ({
    key,
    count: places.length,
    samples: places.slice(0, 3).map((p) => p.name),
  }));
}

export async function reverseGeocode(lat: number, lng: number): Promise<GeoInfo | null> {
  const key = coordKey(lat, lng);
  if (geoCache.has(key)) {
    const cached = geoCache.get(key)!;
    log().addLog({
      ts: Date.now(), type: 'geocode', status: 'cache',
      resultCount: cached ? 1 : 0, durationMs: 0,
      info: cached ? `${cached.streetName} (cached)` : 'no street (cached)',
    });
    return cached;
  }

  const t0 = Date.now();
  try {
    const res = await fetch(`${GEOCODE_URL}?latlng=${lat},${lng}&key=${API_KEY}`);
    const json = await res.json();
    const durationMs = Date.now() - t0;

    if (json.status !== 'OK' || !json.results.length) {
      geoCache.set(key, null);
      log().addLog({ ts: t0, type: 'geocode', status: 'error', resultCount: 0, durationMs, info: `status: ${json.status}` });
      return null;
    }

    const routeResult = json.results.find(
      (r: any) => r.address_components?.some((c: any) => c.types.includes('route'))
    );
    if (!routeResult) {
      geoCache.set(key, null);
      log().addLog({ ts: t0, type: 'geocode', status: 'error', resultCount: 0, durationMs,
        info: `no route in any of ${json.results.length} results` });
      return null;
    }

    const components: any[] = routeResult.address_components;
    const getLong = (type: string) => components.find((c: any) => c.types.includes(type))?.long_name ?? '';
    const getShort = (type: string) => components.find((c: any) => c.types.includes(type))?.short_name ?? '';
    const streetName = getLong('route');

    const result: GeoInfo = {
      streetName,
      streetNameShort: getShort('route'),
      streetNumber: parseInt(getLong('street_number')) || 0,
      locality: getLong('locality') || getLong('administrative_area_level_2'),
      state: getShort('administrative_area_level_1'),
    };
    geoCache.set(key, result);
    log().addLog({ ts: t0, type: 'geocode', status: 'ok', resultCount: 1, durationMs, info: `${streetName}, ${result.locality}, ${result.state}` });
    return result;
  } catch (e) {
    log().addLog({ ts: t0, type: 'geocode', status: 'error', resultCount: 0, durationMs: Date.now() - t0, info: String(e) });
    return null;
  }
}

export async function discoverPlaces(lat: number, lng: number): Promise<PlaceResult[]> {
  const geo = await reverseGeocode(lat, lng);
  if (!geo) return [];

  const l1Key = streetKey(geo.streetName, geo.locality);

  // L1: in-memory session cache
  if (placesCache.has(l1Key)) {
    const cached = placesCache.get(l1Key)!;
    log().addLog({
      ts: Date.now(), type: 'overpass', status: 'cache',
      resultCount: cached.length, durationMs: 0,
      info: `${cached.length} results (session — ${geo.streetName})`,
    });
    return cached;
  }

  // L2: SQLite — check if any previous origin on this street is within 1000m
  const origins = await getOriginsForStreet(geo.streetName, geo.locality);
  const covered = origins.some((o) => haversineMeters(lat, lng, o.lat, o.lng) <= 1000);

  if (covered) {
    const places = await getPlacesForStreet(geo.streetName, geo.locality);
    placesCache.set(l1Key, places);
    log().addLog({
      ts: Date.now(), type: 'overpass', status: 'cache',
      resultCount: places.length, durationMs: 0,
      info: `${places.length} results (SQLite — ${geo.streetName})`,
    });
    return places;
  }

  // L3: Overpass API — exact street matching via addr:street tag
  let newPlaces: PlaceResult[] = [];
  try {
    newPlaces = await fetchFromOverpass(geo.streetName, geo.locality, lat, lng);
  } catch (e) {
    log().addLog({
      ts: Date.now(), type: 'overpass', status: 'error',
      resultCount: 0, durationMs: 0, info: `Overpass failed: ${String(e)}`,
    });
    // Don't save origin — allow retry on next pin drop
    return [];
  }

  // Save origin even on 0 results to prevent re-querying a dead street
  await saveOrigin(lat, lng, geo.streetName, geo.locality);
  if (newPlaces.length > 0) {
    await savePlaces(newPlaces, geo.streetName, geo.locality);
  }

  const allPlaces = await getPlacesForStreet(geo.streetName, geo.locality);
  placesCache.set(l1Key, allPlaces);
  return allPlaces;
}
