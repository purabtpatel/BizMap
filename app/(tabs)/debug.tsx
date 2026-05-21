import { useState, useCallback, useEffect } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Modal, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLogStore, LogEntry, LogType, LogStatus } from '../../src/store/useLogStore';
import { PlaceResult } from '../../src/types';
import { clearDiscoveryCache, getCacheSummary, CacheStreetEntry } from '../../src/lib/database';
import { clearSessionCache, getSessionCacheEntries } from '../../src/lib/places';

const TYPE_COLOR: Record<LogType, string> = {
  geocode: '#10B981',
  nearby: '#4A8EF5',
  textsearch: '#A855F7',
  overpass: '#F97316',
};

const STATUS_COLOR: Record<LogStatus, string> = {
  ok: '#10B981',
  error: '#EF4444',
  cache: '#F59E0B',
};

// ─── Log tab helpers ──────────────────────────────────────────────────────────

function PlaceList({ places, label, accent }: { places: PlaceResult[]; label: string; accent: string }) {
  return (
    <View style={detail.section}>
      <Text style={[detail.sectionLabel, { color: accent }]}>{label} ({places.length})</Text>
      {places.length === 0 ? (
        <Text style={detail.empty}>None</Text>
      ) : (
        places.map((p) => (
          <View key={p.place_id} style={detail.placeRow}>
            <View style={[detail.typeDot, { backgroundColor: p.type === 'business' ? '#4A8EF5' : '#FFFFFF' }]} />
            <View style={{ flex: 1 }}>
              <Text style={detail.placeName} numberOfLines={1}>{p.name}</Text>
              <Text style={detail.placeAddr} numberOfLines={1}>{p.address}</Text>
            </View>
          </View>
        ))
      )}
    </View>
  );
}

function DetailModal({ entry, onClose }: { entry: LogEntry; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const time = new Date(entry.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  return (
    <Modal animationType="slide" transparent={false} onRequestClose={onClose}>
      <View style={[detail.container, { paddingTop: insets.top }]}>
        <View style={detail.header}>
          <TouchableOpacity onPress={onClose} style={detail.backBtn}>
            <Ionicons name="chevron-back" size={20} color="#4A8EF5" />
            <Text style={detail.backText}>Log</Text>
          </TouchableOpacity>
          <Text style={detail.headerTitle}>{entry.type} · {time}</Text>
          <View style={{ width: 60 }} />
        </View>

        <ScrollView contentContainerStyle={detail.body}>
          <View style={detail.meta}>
            <Text style={detail.metaInfo}>{entry.info}</Text>
            {entry.status !== 'cache' && (
              <Text style={detail.metaDuration}>{entry.durationMs}ms</Text>
            )}
          </View>

          {entry.rawPlaces !== undefined && entry.filteredPlaces !== undefined ? (
            <>
              <PlaceList places={entry.rawPlaces} label="Raw from API" accent="rgba(255,255,255,0.4)" />
              <View style={detail.divider} />
              <PlaceList places={entry.filteredPlaces} label="After street filter" accent="#4A8EF5" />
            </>
          ) : (
            <Text style={detail.noPlaces}>No place data for this call type.</Text>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

function LogRow({ item, onPress }: { item: LogEntry; onPress: () => void }) {
  const time = new Date(item.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const tc = TYPE_COLOR[item.type];
  const sc = STATUS_COLOR[item.status];
  const hasDetail = item.rawPlaces !== undefined;

  return (
    <TouchableOpacity onPress={onPress} activeOpacity={hasDetail ? 0.6 : 1} style={styles.row}>
      <View style={styles.rowTop}>
        <View style={[styles.badge, { backgroundColor: tc + '22', borderColor: tc + '55' }]}>
          <Text style={[styles.badgeText, { color: tc }]}>{item.type}</Text>
        </View>
        <View style={[styles.badge, { backgroundColor: sc + '22', borderColor: sc + '55' }]}>
          <Text style={[styles.badgeText, { color: sc }]}>{item.status}</Text>
        </View>
        <Text style={styles.time}>{time}</Text>
        {item.status !== 'cache' && (
          <Text style={styles.duration}>{item.durationMs}ms</Text>
        )}
        {hasDetail && (
          <Ionicons name="chevron-forward" size={13} color="rgba(255,255,255,0.2)" />
        )}
      </View>
      <Text style={styles.info} numberOfLines={2}>{item.info}</Text>
    </TouchableOpacity>
  );
}

// ─── Cache tab ────────────────────────────────────────────────────────────────

type SessionEntry = { key: string; count: number; samples: string[] };

function ageLabel(cachedAt: number): string {
  const ms = Date.now() - cachedAt;
  if (ms < 3_600_000) return `${Math.round(ms / 60_000)}m ago`;
  if (ms < 86_400_000) return `${Math.round(ms / 3_600_000)}h ago`;
  return `${Math.round(ms / 86_400_000)}d ago`;
}

function CacheTab({
  sessionEntries,
  sqliteEntries,
  loading,
  onRefresh,
}: {
  sessionEntries: SessionEntry[];
  sqliteEntries: CacheStreetEntry[];
  loading: boolean;
  onRefresh: () => void;
}) {
  return (
    <ScrollView contentContainerStyle={styles.cacheList}>
      <View style={styles.cacheSectionHeader}>
        <Text style={styles.cacheSectionTitle}>L1 · Memory</Text>
        <TouchableOpacity onPress={onRefresh} style={styles.refreshBtn}>
          <Text style={styles.refreshText}>{loading ? '…' : 'Refresh'}</Text>
        </TouchableOpacity>
      </View>

      {sessionEntries.length === 0 ? (
        <Text style={styles.cacheEmpty}>No streets in session cache.{'\n'}Drop a pin to search.</Text>
      ) : (
        sessionEntries.map((e) => (
          <View key={e.key} style={styles.cacheEntry}>
            <View style={styles.cacheEntryTop}>
              <Text style={styles.cacheStreet} numberOfLines={1}>{e.key.replace('|', ' · ')}</Text>
              <View style={styles.cacheCountBadge}>
                <Text style={styles.cacheCount}>{e.count}</Text>
              </View>
            </View>
            <Text style={styles.cacheSamples} numberOfLines={1}>{e.samples.join(', ')}</Text>
          </View>
        ))
      )}

      <View style={[styles.cacheSectionHeader, { marginTop: 20 }]}>
        <Text style={styles.cacheSectionTitle}>L2 · SQLite</Text>
      </View>

      {sqliteEntries.length === 0 ? (
        <Text style={styles.cacheEmpty}>No streets in SQLite cache.</Text>
      ) : (
        sqliteEntries.map((e) => (
          <View key={`${e.streetName}|${e.locality}`} style={styles.cacheEntry}>
            <View style={styles.cacheEntryTop}>
              <Text style={styles.cacheStreet} numberOfLines={1}>{e.streetName} · {e.locality}</Text>
              <View style={styles.cacheCountBadge}>
                <Text style={styles.cacheCount}>{e.count}</Text>
              </View>
            </View>
            <Text style={styles.cacheAge}>{ageLabel(e.cachedAt)}</Text>
            <Text style={styles.cacheSamples} numberOfLines={1}>{e.samples.join(', ')}</Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

export default function DebugScreen() {
  const insets = useSafeAreaInsets();
  const { entries, clear } = useLogStore();
  const [selected, setSelected] = useState<LogEntry | null>(null);
  const [clearingCache, setClearingCache] = useState(false);
  const [tab, setTab] = useState<'log' | 'cache'>('log');
  const [sqliteEntries, setSqliteEntries] = useState<CacheStreetEntry[]>([]);
  const [sessionEntries, setSessionEntries] = useState<SessionEntry[]>([]);
  const [loadingCache, setLoadingCache] = useState(false);

  const refreshCache = useCallback(async () => {
    setLoadingCache(true);
    setSqliteEntries(await getCacheSummary());
    setSessionEntries(getSessionCacheEntries());
    setLoadingCache(false);
  }, []);

  useEffect(() => {
    if (tab === 'cache') refreshCache();
  }, [tab]);

  async function handleClearCache() {
    setClearingCache(true);
    clearSessionCache();
    await clearDiscoveryCache();
    setClearingCache(false);
    if (tab === 'cache') refreshCache();
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Debug</Text>
        <View style={styles.headerButtons}>
          <TouchableOpacity onPress={handleClearCache} disabled={clearingCache} style={styles.cacheBtn}>
            <Text style={styles.cacheBtnText}>{clearingCache ? '…' : 'Clear Cache'}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={clear} style={styles.clearBtn}>
            <Text style={styles.clearText}>Clear Log</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.tabBar}>
        {(['log', 'cache'] as const).map((t) => (
          <TouchableOpacity key={t} onPress={() => setTab(t)} style={[styles.tabPill, tab === t && styles.tabPillActive]}>
            <Text style={[styles.tabPillText, tab === t && styles.tabPillTextActive]}>
              {t === 'log' ? 'API Log' : 'Cache'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {tab === 'log' ? (
        entries.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No API calls yet.{'\n'}Drop a pin on the map.</Text>
          </View>
        ) : (
          <FlatList
            data={entries}
            keyExtractor={(e) => e.id}
            renderItem={({ item }) => (
              <LogRow item={item} onPress={() => item.rawPlaces !== undefined && setSelected(item)} />
            )}
            ItemSeparatorComponent={() => <View style={styles.sep} />}
            contentContainerStyle={styles.list}
          />
        )
      ) : (
        <CacheTab
          sessionEntries={sessionEntries}
          sqliteEntries={sqliteEntries}
          loading={loadingCache}
          onRefresh={refreshCache}
        />
      )}

      {selected && <DetailModal entry={selected} onClose={() => setSelected(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0E1A' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  title: { fontSize: 17, fontWeight: '600', color: '#FFFFFF' },
  headerButtons: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  cacheBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(249,115,22,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(249,115,22,0.3)',
  },
  cacheBtnText: { fontSize: 13, fontWeight: '500', color: '#F97316' },
  clearBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(239,68,68,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.3)',
  },
  clearText: { fontSize: 13, fontWeight: '500', color: '#EF4444' },
  tabBar: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  tabPillActive: { backgroundColor: 'rgba(74,142,245,0.2)' },
  tabPillText: { fontSize: 13, fontWeight: '500', color: 'rgba(255,255,255,0.35)' },
  tabPillTextActive: { color: '#4A8EF5' },
  // Log tab
  list: { paddingHorizontal: 16, paddingVertical: 8 },
  row: { paddingVertical: 10, gap: 4 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  badge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1 },
  badgeText: { fontSize: 10, fontWeight: '600', letterSpacing: 0.3 },
  time: { fontSize: 11, color: 'rgba(255,255,255,0.35)', marginLeft: 4, flex: 1 },
  duration: { fontSize: 11, color: 'rgba(255,255,255,0.25)' },
  info: { fontSize: 12, color: 'rgba(255,255,255,0.6)', paddingLeft: 2 },
  sep: { height: 1, backgroundColor: 'rgba(255,255,255,0.05)' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: 'rgba(255,255,255,0.3)', fontSize: 14, textAlign: 'center', lineHeight: 22 },
  // Cache tab
  cacheList: { padding: 16 },
  cacheSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  cacheSectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.3)',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  refreshBtn: { paddingHorizontal: 8, paddingVertical: 3 },
  refreshText: { fontSize: 12, color: '#4A8EF5' },
  cacheEntry: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    gap: 3,
  },
  cacheEntryTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cacheStreet: { fontSize: 13, fontWeight: '600', color: '#FFFFFF', flex: 1, marginRight: 8 },
  cacheCountBadge: {
    backgroundColor: 'rgba(74,142,245,0.2)',
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  cacheCount: { fontSize: 11, fontWeight: '700', color: '#4A8EF5' },
  cacheAge: { fontSize: 11, color: 'rgba(255,255,255,0.3)' },
  cacheSamples: { fontSize: 12, color: 'rgba(255,255,255,0.45)' },
  cacheEmpty: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.25)',
    textAlign: 'center',
    marginTop: 24,
    lineHeight: 20,
  },
});

const detail = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0E1A' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, width: 60 },
  backText: { fontSize: 16, color: '#4A8EF5' },
  headerTitle: { fontSize: 13, fontWeight: '500', color: 'rgba(255,255,255,0.5)' },
  body: { padding: 16, gap: 16 },
  meta: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 10,
    padding: 12,
    gap: 4,
  },
  metaInfo: { fontSize: 13, color: '#FFFFFF', fontWeight: '500' },
  metaDuration: { fontSize: 12, color: 'rgba(255,255,255,0.35)' },
  section: { gap: 8 },
  sectionLabel: { fontSize: 12, fontWeight: '600', letterSpacing: 0.5, textTransform: 'uppercase' },
  divider: { height: 1, backgroundColor: 'rgba(255,255,255,0.06)' },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.04)',
  },
  typeDot: { width: 8, height: 8, borderRadius: 4, flexShrink: 0 },
  placeName: { fontSize: 13, fontWeight: '500', color: '#FFFFFF' },
  placeAddr: { fontSize: 11, color: 'rgba(255,255,255,0.4)' },
  empty: { fontSize: 13, color: 'rgba(255,255,255,0.25)', fontStyle: 'italic' },
  noPlaces: { fontSize: 13, color: 'rgba(255,255,255,0.25)', fontStyle: 'italic', textAlign: 'center', paddingVertical: 20 },
});
