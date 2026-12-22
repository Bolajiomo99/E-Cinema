import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let token: Promise<string | null> | null = null;

// Asks once for permission and returns this phone's Expo push token, or null when alerts are
// off, on a simulator, or before the app is linked to its EAS project.
export function pushToken(): Promise<string | null> {
  token ??= (async () => {
    if (!Device.isDevice) return null;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    if (!projectId) return null;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Premieres and tickets',
        importance: Notifications.AndroidImportance.HIGH,
        lightColor: '#E3182D',
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return null;
    try {
      return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    } catch {
      return null;
    }
  })();
  return token;
}

// Script run inside the web view: hands the token to the site, which links it to the signed-in
// account. A 401 (signed out) is fine; it is sent again on the next page load.
export function registerScript(t: string) {
  const body = JSON.stringify({ token: t, platform: Platform.OS });
  return `(function(){try{if(sessionStorage.getItem('ec-push')===${JSON.stringify(t)})return;fetch('/api/app/push-token',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:${JSON.stringify(body)}}).then(function(r){if(r.ok)sessionStorage.setItem('ec-push',${JSON.stringify(t)})})}catch(e){}})();true;`;
}
