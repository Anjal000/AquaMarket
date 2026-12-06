import { Platform } from 'react-native';
import Constants from 'expo-constants';

const supportsNativePush = Platform.OS === 'android' && Constants.executionEnvironment !== 'storeClient';

export async function configurePushDisplay() {
  if (!supportsNativePush) return;
  const notifications = await import('expo-notifications');
  notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

export async function getPushToken() {
  if (!supportsNativePush) throw Error('Remote push requires a native AquaMarket Android build.');
  const notifications = await import('expo-notifications');
  await notifications.setNotificationChannelAsync('orders', {
    name: 'Order updates',
    importance: notifications.AndroidImportance.DEFAULT,
  });
  const existing = await notifications.getPermissionsAsync();
  const permission = existing.granted ? existing : await notifications.requestPermissionsAsync();
  if (!permission.granted) throw Error('Notification permission denied');
  return (await notifications.getDevicePushTokenAsync()).data;
}
