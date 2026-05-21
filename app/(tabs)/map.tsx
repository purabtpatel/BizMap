import { useRef, useEffect, useCallback, useState } from 'react';
import { View, TouchableOpacity, StyleSheet, Text } from 'react-native';
import MapView, { Marker, Callout, MapPressEvent, LongPressEvent, PoiClickEvent } from 'react-native-maps';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useLocation } from '../../src/hooks/useLocation';
import { usePlaces } from '../../src/hooks/usePlaces';
import { useMapStore } from '../../src/store/useMapStore';
import { useAuthStore } from '../../src/store/useAuthStore';
import { signOut } from '../../src/lib/auth';
import { MarkerPin } from '../../src/components/MarkerPin';
import { LeadBottomSheet } from '../../src/components/LeadBottomSheet';

const DEFAULT_DELTA = { latitudeDelta: 0.005, longitudeDelta: 0.005 };

interface ActivePoi {
  name: string;
  placeId: string;
  coordinate: { latitude: number; longitude: number };
}

export default function MapScreen() {
  const mapRef = useRef<MapView>(null);
  const router = useRouter();
  const [activePoi, setActivePoi] = useState<ActivePoi | null>(null);

  const { location, permissionDenied } = useLocation();
  usePlaces();

  const droppedPin = useMapStore((s) => s.droppedPin);
  const discoveredPlaces = useMapStore((s) => s.discoveredPlaces);
  const setDroppedPin = useMapStore((s) => s.setDroppedPin);
  const { setSession } = useAuthStore();

  useEffect(() => {
    if (location) {
      mapRef.current?.animateToRegion({
        latitude: location.lat,
        longitude: location.lng,
        ...DEFAULT_DELTA,
      });
    }
  }, [location]);

  const handleLongPress = useCallback((e: LongPressEvent) => {
    const { latitude, longitude } = e.nativeEvent.coordinate;
    setActivePoi(null);
    setDroppedPin({ lat: latitude, lng: longitude });
  }, []);

  const handleMapPress = useCallback((_e: MapPressEvent) => {
    // Do NOT clear activePoi here — onPress fires after onPoiClick, which would
    // immediately dismiss the card. Let the user dismiss it explicitly with ×.
    setDroppedPin(null);
  }, []);

  const handlePoiClick = useCallback((e: PoiClickEvent) => {
    const { placeId, name, coordinate } = e.nativeEvent;
    setActivePoi({ placeId, name, coordinate });
  }, []);

  const handleRecenter = useCallback(() => {
    if (!location) return;
    mapRef.current?.animateToRegion({
      latitude: location.lat,
      longitude: location.lng,
      ...DEFAULT_DELTA,
    });
  }, [location]);

  async function handleSignOut() {
    await signOut();
    setSession(null);
    router.replace('/');
  }

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        style={styles.map}
        showsUserLocation
        showsMyLocationButton={false}
        showsCompass={false}
        poiClickEnabled
        onLongPress={handleLongPress}
        onPress={handleMapPress}
        onPoiClick={handlePoiClick}
        initialRegion={{ latitude: 37.78825, longitude: -122.4324, ...DEFAULT_DELTA }}
      >
        {droppedPin && (
          <Marker
            coordinate={{ latitude: droppedPin.lat, longitude: droppedPin.lng }}
            pinColor="#4A8EF5"
          />
        )}

        {discoveredPlaces.map((place) => (
          <Marker
            key={place.place_id}
            coordinate={{ latitude: place.lat, longitude: place.lng }}
            tracksViewChanges={false}
          >
            <MarkerPin type={place.type} />
            <Callout tooltip={false}>
              <View style={styles.callout}>
                <Text style={styles.calloutName}>{place.name}</Text>
                <Text style={styles.calloutAddress} numberOfLines={2}>{place.address}</Text>
                <View style={styles.calloutMeta}>
                  <View style={[styles.calloutBadge, place.type === 'business' ? styles.calloutBusiness : styles.calloutResidential]}>
                    <Text style={styles.calloutBadgeText}>
                      {place.category ?? (place.type === 'business' ? 'Business' : 'Residential')}
                    </Text>
                  </View>
                </View>
                {place.phone && (
                  <Text style={styles.calloutDetail} numberOfLines={1}>{place.phone}</Text>
                )}
                {place.website && (
                  <Text style={styles.calloutDetail} numberOfLines={1}>{place.website}</Text>
                )}
              </View>
            </Callout>
          </Marker>
        ))}
      </MapView>

      {permissionDenied && (
        <View style={styles.permissionBanner}>
          <Text style={styles.permissionText}>Location permission denied</Text>
        </View>
      )}

      {activePoi && (
        <View style={styles.poiCard}>
          <View style={styles.poiContent}>
            <Text style={styles.poiName} numberOfLines={1}>{activePoi.name}</Text>
            <Text style={styles.poiCoords}>
              {activePoi.coordinate.latitude.toFixed(5)}, {activePoi.coordinate.longitude.toFixed(5)}
            </Text>
          </View>
          <TouchableOpacity onPress={() => setActivePoi(null)} style={styles.poiClose}>
            <Ionicons name="close" size={16} color="rgba(255,255,255,0.5)" />
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.controls}>
        <TouchableOpacity onPress={handleRecenter} disabled={!location}>
          <BlurView intensity={60} tint="dark" style={styles.controlButton}>
            <Ionicons name="locate" size={20} color={location ? '#4A8EF5' : 'rgba(255,255,255,0.3)'} />
          </BlurView>
        </TouchableOpacity>

        <TouchableOpacity onPress={handleSignOut}>
          <BlurView intensity={60} tint="dark" style={styles.controlButton}>
            <Ionicons name="log-out-outline" size={20} color="rgba(255,255,255,0.5)" />
          </BlurView>
        </TouchableOpacity>
      </View>

      <LeadBottomSheet />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    flex: 1,
  },
  controls: {
    position: 'absolute',
    bottom: 120,
    right: 16,
    gap: 10,
  },
  controlButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  permissionBanner: {
    position: 'absolute',
    top: 60,
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  permissionText: {
    color: '#fff',
    fontSize: 13,
  },
  callout: {
    width: 220,
    padding: 10,
    gap: 4,
  },
  calloutName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111',
  },
  calloutAddress: {
    fontSize: 12,
    color: '#555',
  },
  calloutBadge: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  calloutBusiness: {
    backgroundColor: 'rgba(74,142,245,0.15)',
  },
  calloutResidential: {
    backgroundColor: 'rgba(0,0,0,0.07)',
  },
  calloutBadgeText: {
    fontSize: 11,
    fontWeight: '500',
    color: '#333',
  },
  calloutMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  calloutDetail: {
    fontSize: 11,
    color: '#4A8EF5',
    marginTop: 3,
  },
  poiCard: {
    position: 'absolute',
    top: 60,
    left: 16,
    right: 72,
    backgroundColor: 'rgba(10,14,26,0.92)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  poiContent: {
    flex: 1,
    gap: 2,
  },
  poiName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  poiCoords: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.35)',
    fontVariant: ['tabular-nums'],
  },
  poiClose: {
    padding: 4,
  },
});
