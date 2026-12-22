import { Platform } from 'react-native';

// Same colours as the website (web/app/globals.css).
export const colors = {
  bg: '#0A0A0C',
  card: '#16161B',
  line: '#26262E',
  text: '#F4F4F6',
  muted: '#8E8E99',
  red: '#E3182D',
};

export const font = Platform.select({ ios: 'System', default: undefined });
