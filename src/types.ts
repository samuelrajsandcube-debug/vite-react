export interface Location {
  lat: number;
  lng: number;
}

export interface Destination {
  name: string;
  address: string;
  location: Location;
}

export interface AlarmSettings {
  radiusKm: number; // Notification radius in kilometers
  isActive: boolean;
}
