import { useEffect, useState } from 'react';
import { Image as ExpoImage } from 'expo-image';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ResidentProfile } from '../../services/residentAuth';

type Props = {
  profile: ResidentProfile;
  photoURL: string | null;
  busy: boolean;
  onSignOut: () => void;
};

const navy = '#0D2440';
const sky = '#E7F0FA';

function ResidentAvatar({ name, uri }: { name: string; uri: string | null }) {
  const [failed, setFailed] = useState(false);

  if (uri && uri.startsWith('https://') && !failed) {
    return (
      <Image
        source={{ uri }}
        style={s.avatar}
        accessible={false}
        onError={() => setFailed(true)}
      />
    );
  }

  const initial = Array.from(name)[0]?.toUpperCase() || 'R';
  return (
    <View style={s.avatar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={s.initial} maxFontSizeMultiplier={1.3}>{initial}</Text>
    </View>
  );
}

export default function AccountConfirmationScreen({
  profile, photoURL, busy, onSignOut,
}: Props) {
  const { top, bottom, left, right } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [preparing, setPreparing] = useState(false);
  const name = profile.displayName.trim() || 'Resident';
  const leftLabel = preparing ? 'Back' : 'Cancel';
  const rightLabel = preparing ? 'Sign out' : 'Next';

  useEffect(() => {
    if (!preparing || Platform.OS !== 'android') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy) setPreparing(false);
      return true;
    });
    return () => back.remove();
  }, [preparing, busy]);

  // The session observer controls access when the verification status changes.
  // Next changes the visible step without writing to Firestore.
  return (
    <ScrollView
      style={s.page}
      contentContainerStyle={[
        s.content,
        {
          paddingTop: Math.max(top + 16, Math.min(75, height * 0.086)),
          paddingBottom: Math.max(bottom + 12, Math.min(52, height * 0.06)),
          paddingHorizontal: Math.max(20, left, right),
        },
      ]}
    >
      <View style={s.column}>
        <Image
          source={require('../../../assets/images/USTP_VILLA_LOGO.jpg')}
          style={s.logo}
          resizeMode="cover"
          accessibilityLabel="USTP Villanueva"
        />
        <Text style={s.title}>
          BahaSumbong: A Flood Prone Area &amp; Drainage Mapping System
        </Text>

        {preparing ? (
          <View style={s.info}>
            <Text style={s.heading} accessibilityRole="header" accessibilityLiveRegion="polite">
              Identity verification
            </Text>
            <Text style={s.requirement}>
              Barangay Certificate of Residency
            </Text>
            <Text style={s.paragraph}>
              Prepare a clear photo of your certificate. Include the whole page
              and make sure your name and address are easy to read.
            </Text>
            <Text style={s.paragraph}>
              Your registration is still incomplete. No document has been submitted.
            </Text>
          </View>
        ) : (
          <View style={s.info}>
            <Text style={s.heading} accessibilityRole="header">
              You’re signing in to
            </Text>
            <Text style={s.brand}>BahaSumbong</Text>
            <View style={s.identity}>
              <ResidentAvatar key={photoURL} name={name} uri={photoURL} />
              <View style={s.details}>
                <Text style={s.name}>{name}</Text>
                <Text style={s.email}>{profile.email}</Text>
              </View>
            </View>
            <ExpoImage
              source={require('../../../assets/images/confirmation/account-line.svg')}
              contentFit="fill"
              style={s.divider}
              accessible={false}
            />
            <Text style={s.notice}>
              Review the <Text style={s.bold}>Terms and Conditions</Text> to understand
              {' '}how <Text style={s.bold}>BahaSumbong</Text> uses and protects your personal information.
            </Text>
          </View>
        )}

        <View style={s.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={leftLabel}
            accessibilityState={{ disabled: busy, busy: busy && !preparing }}
            accessibilityHint={preparing ? 'Return to account confirmation' : 'Sign out and return to login'}
            disabled={busy}
            hitSlop={7}
            style={({ pressed }) => [s.button, s.outline, (pressed || busy) && s.dim]}
            onPress={preparing ? () => setPreparing(false) : onSignOut}
          >
            {busy && !preparing ? <ActivityIndicator color={navy} /> : (
              <Text style={s.label}>{leftLabel}</Text>
            )}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={rightLabel}
            accessibilityState={{ disabled: busy, busy: busy && preparing }}
            accessibilityHint={preparing ? 'Return to login' : 'See how to prepare your certificate'}
            disabled={busy}
            hitSlop={7}
            style={({ pressed }) => [s.button, s.filled, (pressed || busy) && s.dim]}
            onPress={preparing ? onSignOut : () => setPreparing(true)}
          >
            {busy && preparing ? <ActivityIndicator color={sky} /> : (
              <Text style={[s.label, s.light]}>{rightLabel}</Text>
            )}
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: sky },
  content: { flexGrow: 1, alignItems: 'center' },
  column: { width: '100%', maxWidth: 358, flexGrow: 1 },
  logo: {
    alignSelf: 'center',
    marginLeft: 4,
    width: 104,
    height: 104,
    borderRadius: 14,
    backgroundColor: 'white',
  },
  title: {
    alignSelf: 'center',
    maxWidth: 354,
    marginTop: 14,
    color: navy,
    fontSize: 18,
    fontWeight: '500',
    lineHeight: 22,
    textAlign: 'center',
  },
  info: { width: '100%', maxWidth: 335, alignSelf: 'center' },
  heading: {
    marginTop: 36,
    textAlign: 'center',
    color: navy,
    fontSize: 18,
    lineHeight: 22,
  },
  brand: {
    marginTop: 5,
    color: navy,
    fontSize: 16,
    lineHeight: 19,
    fontWeight: '700',
    textAlign: 'center',
  },
  identity: {
    marginTop: 62,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9.5,
    gap: 10,
  },
  avatar: {
    width: 35,
    height: 35,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: navy,
  },
  initial: { fontSize: 16, fontWeight: '600', color: sky },
  details: { flex: 1, minWidth: 0, gap: 1 },
  name: { fontSize: 16, lineHeight: 19, color: navy },
  email: { fontSize: 14, lineHeight: 17, color: 'rgba(13,36,64,0.75)' },
  divider: {
    width: '100%',
    maxWidth: 334,
    height: 1,
    alignSelf: 'center',
    marginTop: 7,
    transform: [{ rotate: '0.17deg' }],
  },
  notice: {
    marginTop: 28,
    fontSize: 14,
    lineHeight: 17,
    letterSpacing: 0.7,
    color: 'rgba(13,36,64,0.9)',
  },
  bold: { fontWeight: '700' },
  requirement: {
    marginTop: 32,
    color: navy,
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '700',
  },
  paragraph: { marginTop: 14, color: navy, fontSize: 15, lineHeight: 22 },
  actions: {
    marginTop: 'auto',
    flexDirection: 'row',
    gap: 22,
    transform: [{ translateX: 2 }],
    paddingTop: 39,
    paddingBottom: 7,
  },
  button: {
    flex: 1,
    minHeight: 34,
    paddingVertical: 6,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    boxShadow: '2px 2px 2px rgba(0, 0, 0, 0.25)',
  },
  outline: { borderColor: navy, borderWidth: 1, backgroundColor: sky },
  filled: { borderColor: '#0866FF', borderWidth: 0.2, backgroundColor: navy },
  label: { color: navy, fontWeight: '500', fontSize: 12, lineHeight: 17 },
  light: { color: sky },
  dim: { opacity: 0.65 },
});
