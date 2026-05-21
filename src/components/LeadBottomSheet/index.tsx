import { useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  FlatList,
  Animated,
  PanResponder,
  Dimensions,
} from 'react-native';
import { PlaceResult } from '../../types';
import { useMapStore } from '../../store/useMapStore';

const SCREEN_HEIGHT = Dimensions.get('window').height;
const PEEK = SCREEN_HEIGHT * 0.87;
const HALF = SCREEN_HEIGHT * 0.48;
const FULL = SCREEN_HEIGHT * 0.08;
const SNAP_POINTS = [PEEK, HALF, FULL];

function PlaceRow({ item }: { item: PlaceResult }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowInfo}>
        <Text style={styles.placeName} numberOfLines={1}>{item.name}</Text>
        <Text style={styles.placeAddress} numberOfLines={1}>{item.address}</Text>
      </View>
      <View style={[styles.badge, item.type === 'business' ? styles.badgeBusiness : styles.badgeResidential]}>
        <Text style={styles.badgeText}>{item.type === 'business' ? 'Business' : 'Home'}</Text>
      </View>
    </View>
  );
}

export function LeadBottomSheet() {
  const translateY = useRef(new Animated.Value(PEEK)).current;
  const currentY = useRef(PEEK);

  const droppedPin = useMapStore((s) => s.droppedPin);
  const discoveredPlaces = useMapStore((s) => s.discoveredPlaces);
  const placesLoading = useMapStore((s) => s.placesLoading);

  useEffect(() => {
    snapTo(placesLoading || discoveredPlaces.length > 0 ? HALF : PEEK);
  }, [placesLoading, discoveredPlaces]);

  useEffect(() => {
    if (!droppedPin) snapTo(PEEK);
  }, [droppedPin]);

  function snapTo(y: number) {
    currentY.current = y;
    Animated.spring(translateY, {
      toValue: y,
      useNativeDriver: true,
      bounciness: 4,
    }).start();
  }

  function nearestSnap(y: number, vy: number): number {
    if (vy < -0.5) {
      return SNAP_POINTS.find((p) => p < currentY.current) ?? FULL;
    }
    if (vy > 0.5) {
      return [...SNAP_POINTS].reverse().find((p) => p > currentY.current) ?? PEEK;
    }
    return SNAP_POINTS.reduce((prev, curr) =>
      Math.abs(curr - y) < Math.abs(prev - y) ? curr : prev
    );
  }

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 4,
      onPanResponderMove: (_, g) => {
        const next = currentY.current + g.dy;
        if (next >= FULL && next <= PEEK) translateY.setValue(next);
      },
      onPanResponderRelease: (_, g) => {
        const next = currentY.current + g.dy;
        snapTo(nearestSnap(next, g.vy));
      },
    })
  ).current;

  function renderBody() {
    if (!droppedPin) {
      return (
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>Long-press the map to discover leads</Text>
        </View>
      );
    }
    if (placesLoading) {
      return (
        <View style={styles.emptyState}>
          <ActivityIndicator color="#4A8EF5" />
          <Text style={styles.emptyText}>Searching nearby...</Text>
        </View>
      );
    }
    if (!discoveredPlaces.length) {
      return (
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>No leads found on this street</Text>
        </View>
      );
    }
    return (
      <FlatList
        data={discoveredPlaces}
        keyExtractor={(item) => item.place_id}
        renderItem={({ item }) => <PlaceRow item={item} />}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
      />
    );
  }

  return (
    <Animated.View style={[styles.sheet, { transform: [{ translateY }] }]}>
      <View {...panResponder.panHandlers} style={styles.handleArea}>
        <View style={styles.handle} />
        <Text style={styles.header}>
          {discoveredPlaces.length > 0
            ? `${discoveredPlaces.length} lead${discoveredPlaces.length !== 1 ? 's' : ''} nearby`
            : 'Nearby Leads'}
        </Text>
      </View>
      {renderBody()}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: SCREEN_HEIGHT,
    backgroundColor: 'rgba(10,14,26,0.97)',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  handleArea: {
    paddingTop: 12,
    paddingBottom: 8,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.3)',
    marginBottom: 10,
  },
  header: {
    alignSelf: 'flex-start',
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.45)',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  emptyState: {
    alignItems: 'center',
    paddingTop: 24,
    gap: 10,
  },
  emptyText: {
    color: 'rgba(255,255,255,0.35)',
    fontSize: 14,
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 12,
  },
  rowInfo: {
    flex: 1,
  },
  placeName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  placeAddress: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.4)',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeBusiness: {
    backgroundColor: 'rgba(74,142,245,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(74,142,245,0.4)',
  },
  badgeResidential: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.7)',
  },
  separator: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
});
