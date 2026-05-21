export type LeadStatus =
  | 'planned'
  | 'no_answer'
  | 'not_interested'
  | 'follow_up'
  | 'converted'
  | 'do_not_contact';

export type LeadType = 'business' | 'residential';

export interface Lead {
  id: string;
  user_id: string;
  place_id: string;
  place_name: string;
  address: string;
  lat: number;
  lng: number;
  type: LeadType;
  status: LeadStatus;
  notes?: string;
  route_order?: number;
  team_id?: string;
  updated_at: string;
}

export interface PlaceResult {
  place_id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  type: LeadType;
  category?: string;
  phone?: string;
  website?: string;
}
