import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useStore } from './store';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: false, shouldShowList: true }),
  });
}

/**
 * Registers for push so ops hear about new rides and chauffeurs about assignments
 * while the app is closed. Needs a physical device and an EAS project ID
 * (`npx eas-cli init` writes it to app.json).
 */
export function usePushNotifications() {
  const { user, registerPushToken } = useStore();
  useEffect(() => {
    if (!user?.name || Platform.OS === 'web' || !Device.isDevice) return;
    (async () => {
      const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
      if (!projectId) { console.warn('[push] No EAS projectId; run `npx eas-cli init` to enable push notifications.'); return; }
      let { status } = await Notifications.getPermissionsAsync();
      if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
      if (status !== 'granted') return;
      const token = await Notifications.getExpoPushTokenAsync({ projectId });
      registerPushToken(token.data);
    })().catch((e) => console.warn('[push]', e?.message));
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const d = r.notification.request.content.data as any;
      if (d?.thread) router.push({ pathname: '/chat', params: { thread: d.thread } });
      else if (d?.tripId) router.push(user.role === 'admin' ? { pathname: '/ops/trip/[id]', params: { id: d.tripId } } : user.role === 'driver' ? { pathname: '/driver/trip/[id]', params: { id: d.tripId } } : { pathname: '/trip/[id]', params: { id: d.tripId } });
    });
    return () => sub.remove();
  }, [user?.id, user?.name]);
}
