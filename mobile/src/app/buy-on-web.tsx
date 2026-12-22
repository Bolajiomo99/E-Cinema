import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, font } from '@/lib/theme';

// Seats, plans and gifts aren't sold inside the app (see SELL_DIGITAL_IN_APP in lib/site.ts).
// App Store rules outside the US don't allow a button or link to the website here, so this
// only explains where tickets come from.
export default function BuyOnWeb() {
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Tickets aren't sold in the app</Text>
      <Text style={styles.body}>
        Seats, plans and gifts you already have show up here as soon as you sign in with the same account. Your tickets,
        watch rooms and parties all work in the app.
      </Text>
      <Pressable accessibilityRole="button" style={({ pressed }) => [styles.button, pressed && { opacity: 0.8 }]} onPress={() => router.back()}>
        <Text style={styles.buttonText}>OK</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 24, paddingTop: 32, gap: 14, backgroundColor: colors.card },
  title: { color: colors.text, fontSize: 22, fontWeight: '700', fontFamily: font },
  body: { color: colors.muted, fontSize: 15, lineHeight: 22, fontFamily: font },
  button: { marginTop: 8, backgroundColor: colors.red, paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700', fontFamily: font },
});
