// Where the person is right now, to look for stores around them and adapt the look to the place.
import * as Location from 'expo-location';

export type Place = {
  /** e.g. "Le Marais, Paris, France". */
  label: string;
  city: string;
  region: string;
  /** Two-letter country code, e.g. "FR". */
  country: string;
  timezone: string;
};

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([promise, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);
}

/**
 * The place the phone is in, or null when location is off, refused or unavailable.
 * Asks for permission the first time. Only the city level is kept, never the exact position.
 */
export async function currentPlace(): Promise<Place | null> {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return null;
    const position =
      (await Location.getLastKnownPositionAsync({ maxAge: 30 * 60_000 })) ??
      (await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), 10_000));
    if (!position) return null;
    const [address] = await Location.reverseGeocodeAsync(position.coords);
    if (!address) return null;
    const city = address.city ?? address.subregion ?? address.region ?? '';
    const label = [address.district, city, address.country].filter(Boolean).join(', ');
    if (!label) return null;
    return {
      label,
      city,
      region: address.region ?? '',
      country: (address.isoCountryCode ?? '').toUpperCase(),
      timezone: address.timezone ?? '',
    };
  } catch {
    return null;
  }
}
