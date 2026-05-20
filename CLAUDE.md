@AGENTS.md

# BizMap — Developer Guide

Door-to-door sales lead tracker. Reps discover businesses + residential addresses on nearest streets, mark them with status labels, and build optimized routes.

---

## Tech Stack

| Concern | Choice |
|---------|--------|
| Framework | Expo (SDK 51+) + React Native + TypeScript |
| Navigation | Expo Router (file-based) |
| Maps | `react-native-maps` + Google Maps provider |
| Places | Google Places API (Nearby Search + Geocoding) |
| Auth + DB | Supabase (Auth + PostgreSQL via RLS) |
| State | Zustand |

---

## Project Structure

```
BizMap/
├── app/
│   ├── _layout.tsx              # Root layout — auth gate lives here
│   ├── (auth)/
│   │   ├── sign-in.tsx
│   │   └── sign-up.tsx
│   └── (tabs)/
│       ├── _layout.tsx
│       ├── map.tsx              # Main map screen
│       ├── leads.tsx            # List of user's tagged leads
│       └── route.tsx            # Planned route builder
├── src/
│   ├── components/
│   │   ├── MapView/
│   │   ├── MarkerPin/           # Color/icon varies by status
│   │   └── LeadBottomSheet/     # Tap marker → status picker
│   ├── hooks/
│   │   ├── useLocation.ts       # expo-location wrapper
│   │   ├── usePlaces.ts         # Google Places API calls
│   │   ├── useLeads.ts          # Supabase lead CRUD
│   │   └── useRoute.ts          # Planned stops + Directions API optimize
│   ├── store/
│   │   └── useMapStore.ts       # Zustand — dropped pin, active marker
│   ├── lib/
│   │   ├── supabase.ts          # Supabase client init
│   │   └── places.ts            # Google Places + Geocoding wrappers
│   └── types/
│       └── index.ts             # Lead, Status, PlaceResult types
├── supabase/
│   └── migrations/
│       └── 001_leads.sql
└── .env
```

---

## Lead Statuses

| Status | Color | Meaning |
|--------|-------|---------|
| `planned` | Purple (numbered badge) | Queued in current route |
| `no_answer` | Yellow | Knocked, no response |
| `not_interested` | Red | Declined |
| `follow_up` | Blue | Warm lead, return later |
| `converted` | Green | Closed / sold |
| `do_not_contact` | Dark gray | Opt-out |
| *(none)* | White/gray | Unvisited |

---

## Database Schema

```sql
-- supabase/migrations/001_leads.sql
create table leads (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid references auth.users not null,
  place_id     text not null,           -- Google Places ID or geocode hash
  place_name   text not null,
  address      text not null,
  lat          double precision not null,
  lng          double precision not null,
  type         text check (type in ('business', 'residential')) not null,
  status       text check (status in (
                 'planned','no_answer','not_interested',
                 'follow_up','converted','do_not_contact'
               )) not null,
  notes        text,
  route_order  int,                     -- null = not in current route
  team_id      uuid,                    -- null until Phase 7
  updated_at   timestamptz default now()
);

alter table leads enable row level security;

create policy "users own their leads"
  on leads for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
```

---

## Street-Based Discovery Logic

**Do not** use pure radius search — it returns locations in a circle regardless of roads.

1. Reverse-geocode user point (or dropped pin) → extract street name(s)
2. Query Google Places Nearby Search biased to those street names
3. Sort results by road-network distance (Google Directions API), not Euclidean
4. Separately query Google Geocoding API for residential addresses on the same street segment

---

## Route Planning

- Mark lead as `planned` → added to route queue
- Route screen: drag-to-reorder list (`react-native-draggable-flatlist`)
- Auto-optimize: `GET https://maps.googleapis.com/maps/api/directions/json?optimize:true&waypoints=...`
- Persist order in `route_order` column
- Navigate CTA deep-links to native Maps:
  - Android: `https://www.google.com/maps/dir/?api=1&waypoints=lat,lng|lat,lng`
  - iOS: check if Google Maps installed → Google URL, else Apple Maps URL scheme

---

## Environment Variables

```
# .env
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
EXPO_PUBLIC_GOOGLE_MAPS_KEY=
```

Google Maps key must be restricted in Google Cloud Console:
- **Android**: restrict by SHA-1 fingerprint + package name
- **iOS**: restrict by iOS bundle ID

---

## Phases

### Phase 1 — Foundation
- [ ] Init Expo project, configure Expo Router
- [ ] Supabase client setup
- [ ] Auth screens (sign-in, sign-up, sign-out)
- [ ] Protected route wrapper in `_layout.tsx`

**Done when**: app boots, user can auth, sees tab navigation.

### Phase 2 — Map Core
- [ ] `react-native-maps` with Google Maps provider
- [ ] `expo-location` for user location permission + coordinates
- [ ] Long-press to drop pin, tap to clear
- [ ] Recenter button

**Done when**: map renders, user location dot shows, dropped pin works.

### Phase 3 — Lead Discovery
- [ ] Google Places Nearby Search from pin/location
- [ ] Street-based filtering (reverse-geocode → street bias)
- [ ] Residential address lookup via Geocoding API
- [ ] Business + residential markers visually distinct
- [ ] Bottom sheet list of results

**Done when**: user sees nearby locations on the closest street as map markers.

### Phase 4 — Lead Status System
- [ ] Run `001_leads.sql` migration in Supabase dashboard
- [ ] Status enum + marker color/icon mapping
- [ ] Tap marker → bottom sheet with status picker
- [ ] Save/update lead in Supabase
- [ ] Markers refresh after status change

**Done when**: tap location → set status → color changes → persists on reload across devices.

### Phase 5 — Route Planning
- [ ] `planned` status creates numbered markers
- [ ] Route tab: drag-to-reorder stop list
- [ ] Auto-optimize via Directions API
- [ ] Persist `route_order` to Supabase
- [ ] Navigate button → deep-link native Maps

**Done when**: rep queues stops, optimizes, opens turn-by-turn in Maps app.

### Phase 6 — Polish
- [ ] Status filter on map
- [ ] Marker clustering for dense areas
- [ ] Saved/recent pins
- [ ] Loading states, error handling
- [ ] App icon + splash screen

### Phase 7 — Team Sharing (deferred)
- [ ] `teams` table in Supabase
- [ ] Update RLS for team-scoped lead visibility
- [ ] Optional: Node.js local server + Cloudflare Tunnel for complex team logic

---

## Running the App

```bash
# Start dev server
npx expo start

# Open on Android emulator
a

# Open on iOS simulator (Mac only)
i

# Open Expo Go on physical device — scan QR code
```

## Key Dependencies

```bash
npx expo install expo-router expo-location react-native-maps \
  @supabase/supabase-js zustand react-native-draggable-flatlist \
  @gorhom/bottom-sheet react-native-gesture-handler react-native-reanimated
```
