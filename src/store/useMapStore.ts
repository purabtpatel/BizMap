import { create } from 'zustand';
import { PlaceResult } from '../types';

interface Pin {
  lat: number;
  lng: number;
}

interface MapStore {
  droppedPin: Pin | null;
  activeMarkerId: string | null;
  discoveredPlaces: PlaceResult[];
  placesLoading: boolean;
  setDroppedPin: (pin: Pin | null) => void;
  setActiveMarkerId: (id: string | null) => void;
  setDiscoveredPlaces: (places: PlaceResult[]) => void;
  setPlacesLoading: (loading: boolean) => void;
}

export const useMapStore = create<MapStore>((set) => ({
  droppedPin: null,
  activeMarkerId: null,
  discoveredPlaces: [],
  placesLoading: false,
  setDroppedPin: (droppedPin) => set({ droppedPin }),
  setActiveMarkerId: (activeMarkerId) => set({ activeMarkerId }),
  setDiscoveredPlaces: (discoveredPlaces) => set({ discoveredPlaces }),
  setPlacesLoading: (placesLoading) => set({ placesLoading }),
}));
