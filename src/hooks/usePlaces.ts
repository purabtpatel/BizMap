import { useEffect } from 'react';
import { discoverPlaces } from '../lib/places';
import { useMapStore } from '../store/useMapStore';

export function usePlaces() {
  const droppedPin = useMapStore((s) => s.droppedPin);
  const setDiscoveredPlaces = useMapStore((s) => s.setDiscoveredPlaces);
  const setPlacesLoading = useMapStore((s) => s.setPlacesLoading);

  useEffect(() => {
    if (!droppedPin) {
      // Keep existing markers visible when pin is cleared
      setPlacesLoading(false);
      return;
    }

    setDiscoveredPlaces([]);
    setPlacesLoading(true);
    discoverPlaces(droppedPin.lat, droppedPin.lng)
      .then(setDiscoveredPlaces)
      .catch(() => setDiscoveredPlaces([]))
      .finally(() => setPlacesLoading(false));
  }, [droppedPin]);
}
