import { Linking, Platform } from 'react-native';
import { LatLng } from './places';

/** Turn-by-turn directions in Apple Maps (Google Maps on Android). */
export function openDirections(to: LatLng, label?: string) {
  const ll = `${to.latitude},${to.longitude}`;
  const q = label ? `&q=${encodeURIComponent(label)}` : '';
  const url = Platform.OS === 'ios' ? `maps://?daddr=${ll}&dirflg=d${q}` : Platform.OS === 'android' ? `google.navigation:q=${ll}` : `https://maps.apple.com/?daddr=${ll}&dirflg=d${q}`;
  return Linking.openURL(url).catch(() => Linking.openURL(`https://maps.apple.com/?daddr=${ll}`));
}
