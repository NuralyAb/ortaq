import { Platform } from 'react-native';
import Constants from 'expo-constants';

function getDevUrl(): string {
  if (Platform.OS === 'web') return 'http://localhost:3000';

  // Real device via Expo Go — use computer's local IP
  // Android emulator uses 10.0.2.2 to reach host machine
  const isEmulator = !Constants.isDevice;

  if (Platform.OS === 'android') {
    return isEmulator ? 'http://10.0.2.2:3000' : 'http://10.212.0.98:3000';
  }

  // iOS real device
  return 'http://10.212.0.98:3000';
}

export const API_BASE_URL = __DEV__
  ? getDevUrl()
  : 'https://your-production-url.com';
