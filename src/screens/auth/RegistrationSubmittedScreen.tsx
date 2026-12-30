import {
  ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text,
  useWindowDimensions, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = { busy: boolean; onSignOut: () => void };
const navy = '#0D2440';
const sky = '#E7F0FA';

export default function RegistrationSubmittedScreen({ busy, onSignOut }: Props) {
  const { top, bottom, left, right } = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const small = height < 850;
  const art = Math.min(small ? 180 : 221, Math.max(96, width - 112));
  return (
    <ScrollView style={s.page} contentContainerStyle={[s.content, {
      paddingTop: Math.max(top + 10, small ? 32 : 55),
      paddingBottom: Math.max(bottom + 12, small ? 26 : 65),
      paddingHorizontal: Math.max(20, left, right),
    }]}>
      <View style={s.column}>
        <Image
          source={require('../../../assets/images/USTP_VILLA_LOGO.jpg')}
          style={[s.logo, small && { width: 84, height: 84 }]}
          accessibilityLabel="USTP Villanueva"
        />
        <Text style={s.title}>BahaSumbong: A Flood Prone Area &amp; Drainage Mapping System</Text>
        <Text style={s.role}>Resident</Text>
        <Text style={s.message}>Your certificate is waiting for{ '\n' }administrator review.</Text>
        <View style={[s.card, small && { minHeight: 326 }]}>
          <View style={{ width: art, height: art * 216 / 221, borderRadius: 87, overflow: 'hidden' }}>
            <Image
              source={require('../../../assets/images/verification/submitted.png')}
              style={s.picture}
              resizeMode="contain"
              accessible={false}
            />
          </View>
          <Text style={s.heading} accessibilityRole="header" accessibilityLiveRegion="polite">
            Registration Submitted!
          </Text>
          <Text style={s.note}>
            Sign in again later to check your status. You can access the community once your account is approved.
          </Text>
        </View>
        <View style={s.footer}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to login page"
            accessibilityHint="Sign out and return to login"
            accessibilityState={{ disabled: busy, busy }}
            disabled={busy}
            onPress={onSignOut}
            hitSlop={3}
            style={({ pressed }) => [s.button, (pressed || busy) && { opacity: 0.65 }]}
          >
            {busy ? <ActivityIndicator color={sky} /> : <Text style={s.label}>Back to login page</Text>}
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: sky },
  content: { flexGrow: 1, alignItems: 'center' },
  column: { width: '100%', maxWidth: 354, alignItems: 'center', flexGrow: 1 },
  logo: { width: 104, height: 104, borderRadius: 14, marginLeft: 4, backgroundColor: 'white' },
  title: {
    width: '100%', marginTop: 14, fontSize: 18, fontWeight: '500',
    lineHeight: 22, textAlign: 'center', color: navy,
  },
  role: { marginTop: 13, fontSize: 15, color: navy, lineHeight: 18 },
  message: { marginTop: 31, fontSize: 16, lineHeight: 19, color: navy, textAlign: 'center' },
  card: {
    marginTop: 19, width: '100%', maxWidth: 352, minHeight: 382, borderRadius: 15,
    backgroundColor: sky, borderColor: 'rgba(13,36,64,0.27)', borderWidth: 0.5,
    alignItems: 'center', paddingTop: 21, paddingHorizontal: 14, paddingBottom: 22,
    boxShadow: '2px 2px 2px rgba(0,0,0,0.25)',
  },
  picture: { width: '104.2%', height: '106.64%', left: '-4.2%', top: '-6.64%' },
  heading: {
    marginTop: 13, fontSize: 20, fontWeight: '700', lineHeight: 24,
    letterSpacing: -0.2, textAlign: 'center', color: navy,
  },
  note: {
    marginTop: 8, maxWidth: 264, fontSize: 14, lineHeight: 17,
    letterSpacing: 0.14, textAlign: 'center', color: navy,
  },
  footer: { width: '100%', maxWidth: 353, marginTop: 'auto', paddingTop: 22 },
  button: {
    minHeight: 46, padding: 10, backgroundColor: navy, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center', boxShadow: '2px 2px 2px rgba(0,0,0,0.25)',
  },
  label: { color: sky, fontSize: 14, fontWeight: '500', lineHeight: 17, textAlign: 'center' },
});
