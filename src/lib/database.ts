import * as SQLite from 'expo-sqlite';
import { PlaceResult } from '../types';

let _db: SQLite.SQLiteDatabase | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (_db) return _db;
  _db = await SQLite.openDatabaseAsync('bizmap.db');
  await _db.execAsync(`
    CREATE TABLE IF NOT EXISTS leads (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      place_id TEXT NOT NULL,
      place_name TEXT NOT NULL,
      address TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('business','residential')),
      status TEXT NOT NULL CHECK(status IN ('planned','no_answer','not_interested','follow_up','converted','do_not_contact')),
      notes TEXT,
      route_order INTEGER,
      updated_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS cached_places (
      place_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      address TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      type TEXT NOT NULL,
      street_name TEXT NOT NULL,
      locality TEXT NOT NULL,
      category TEXT,
      phone TEXT,
      website TEXT,
      cached_at INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS fetch_origins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      street_name TEXT NOT NULL,
      locality TEXT NOT NULL,
      fetched_at INTEGER NOT NULL
    );
  `);
  for (const col of ['category TEXT', 'phone TEXT', 'website TEXT', 'cached_at INTEGER NOT NULL DEFAULT 0']) {
    try {
      await _db.execAsync(`ALTER TABLE cached_places ADD COLUMN ${col}`);
    } catch {
      // Column already exists — safe to ignore
    }
  }

  const TTL_MS = 10 * 24 * 60 * 60 * 1000;
  const cutoff = Date.now() - TTL_MS;
  await _db.execAsync(`
    DELETE FROM fetch_origins WHERE fetched_at < ${cutoff};
    DELETE FROM cached_places WHERE cached_at < ${cutoff};
  `);

  return _db;
}

export async function savePlaces(
  places: PlaceResult[],
  streetName: string,
  locality: string,
): Promise<void> {
  if (!places.length) return;
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    for (const p of places) {
      await db.runAsync(
        'INSERT OR IGNORE INTO cached_places (place_id, name, address, lat, lng, type, street_name, locality, category, phone, website, cached_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [p.place_id, p.name, p.address, p.lat, p.lng, p.type, streetName, locality,
         p.category ?? null, p.phone ?? null, p.website ?? null, Date.now()],
      );
    }
  });
}

export async function saveOrigin(
  lat: number,
  lng: number,
  streetName: string,
  locality: string,
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'INSERT INTO fetch_origins (lat, lng, street_name, locality, fetched_at) VALUES (?, ?, ?, ?, ?)',
    [lat, lng, streetName, locality, Date.now()],
  );
}

export async function getOriginsForStreet(
  streetName: string,
  locality: string,
): Promise<{ lat: number; lng: number }[]> {
  const db = await getDatabase();
  return db.getAllAsync<{ lat: number; lng: number }>(
    'SELECT lat, lng FROM fetch_origins WHERE street_name = ? AND locality = ?',
    [streetName, locality],
  );
}

export async function clearDiscoveryCache(): Promise<void> {
  const db = await getDatabase();
  await db.execAsync(`
    DELETE FROM cached_places;
    DELETE FROM fetch_origins;
  `);
}

export async function getPlacesForStreet(
  streetName: string,
  locality: string,
): Promise<PlaceResult[]> {
  const db = await getDatabase();
  return db.getAllAsync<PlaceResult>(
    'SELECT place_id, name, address, lat, lng, type, category, phone, website FROM cached_places WHERE street_name = ? AND locality = ?',
    [streetName, locality],
  );
}

export interface CacheStreetEntry {
  streetName: string;
  locality: string;
  count: number;
  samples: string[];
  cachedAt: number;
}

export async function getCacheSummary(): Promise<CacheStreetEntry[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    street_name: string; locality: string; name: string; cached_at: number;
  }>(
    'SELECT street_name, locality, name, cached_at FROM cached_places ORDER BY cached_at DESC'
  );

  const map = new Map<string, CacheStreetEntry>();
  for (const row of rows) {
    const key = `${row.street_name}|${row.locality}`;
    if (!map.has(key)) {
      map.set(key, {
        streetName: row.street_name,
        locality: row.locality,
        count: 0,
        samples: [],
        cachedAt: row.cached_at,
      });
    }
    const entry = map.get(key)!;
    entry.count++;
    if (entry.samples.length < 3) entry.samples.push(row.name);
  }

  return Array.from(map.values());
}
