import { useEffect, useRef, useState } from 'react';
import { Image as ExpoImage } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '../../context/AuthContext';
import { submitCertificate, SubmissionError } from '../../services/verificationSubmission';

type Props = { uid: string; busy: boolean; onBack: () => void };
type Source = 'camera' | 'gallery';

const navy = '#0D2440';
const sky = '#E7F0FA';
const certificate = 'Barangay Certificate of Residency';
const options: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  allowsMultipleSelection: false,
  allowsEditing: false,
  quality: 1,
  base64: false,
  exif: false,
};

function cameraDenied(canAskAgain: boolean) {
  if (canAskAgain) {
    Alert.alert('Camera access needed', 'Allow camera access to take a photo, or choose one from your gallery.');
    return;
  }
  Alert.alert('Camera access is off', 'Allow camera access in Settings, or choose a photo from your gallery.', [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Open Settings',
      onPress: () => {
        void Linking.openSettings().catch(() => Alert.alert('Could not open Settings.'));
      },
    },
  ]);
}

function SourceIcon({ source }: { source: Source }) {
  if (source === 'camera') {
    return (
      <ExpoImage
        source={require('../../../assets/images/verification/camera.svg')}
        style={s.camera}
        contentFit="contain"
        accessible={false}
      />
    );
  }
  return (
    <View style={s.folder}>
      <ExpoImage
        source={require('../../../assets/images/verification/folder-back.svg')}
        style={s.folderBack}
        contentFit="fill"
        accessible={false}
      />
      <ExpoImage
        source={require('../../../assets/images/verification/folder-front.svg')}
        style={s.folderFront}
        contentFit="fill"
        accessible={false}
      />
    </View>
  );
}

export default function IdentityVerificationScreen({ uid, busy, onBack }: Props) {
  const { retry } = useAuth();
  const { top, bottom, left, right } = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const compact = height < 850;
  const [photo, setPhoto] = useState<string | null>(null);
  const [picking, setPicking] = useState<Source | null>(null);
  const locked = useRef(false);
  const mounted = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const upload = useRef<AbortController | null>(null);
  const disabled = busy || picking !== null || submitting;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      upload.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy && !locked.current) onBack();
      return true;
    });
    return () => listener.remove();
  }, [busy, onBack]);

  async function pick(source: Source) {
    if (busy || locked.current) return;
    locked.current = true;
    setPicking(source);
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!mounted.current) return;
        if (!permission.granted) {
          cameraDenied(permission.canAskAgain);
          return;
        }
      }

      const result = source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      if (!mounted.current || result.canceled) return;

      const asset = result.assets[0];
      if (result.assets.length !== 1 || !asset?.uri ||
          (asset.type && asset.type !== 'image') ||
          (asset.mimeType && !asset.mimeType.startsWith('image/')) ||
          asset.fileSize === 0 ||
          (Platform.OS !== 'web' && !/^(file|content):\/\//i.test(asset.uri))) {
        Alert.alert('Choose one photo', 'Choose a single image of your certificate.');
        return;
      }

      // Leave the previous preview intact if a replacement cannot be read.
      const size = await new Promise<{ width: number; height: number }>((resolve, reject) => {
        Image.getSize(asset.uri, (width, height) => resolve({ width, height }), reject);
      });
      if (!mounted.current) return;
      if (size.width <= 0 || size.height <= 0) throw new Error('Invalid photo dimensions');
      setPhoto(asset.uri);
    } catch {
      if (mounted.current) {
        Alert.alert('Could not open the photo', 'Try taking another photo or choosing a different image.');
      }
    } finally {
      locked.current = false;
      if (mounted.current) setPicking(null);
    }
  }

  async function submit() {
    if (disabled || locked.current || !mounted.current) return;
    if (!photo) {
      Alert.alert('Photo required', 'Take or choose one photo of your certificate first.');
      return;
    }
    locked.current = true;
    setSubmitting(true);
    const controller = new AbortController();
    upload.current = controller;
    const timer = setTimeout(() => controller.abort(), 90000);
    try {
      await submitCertificate(uid, photo, controller.signal);
      if (mounted.current) retry();
    } catch (error) {
      if (mounted.current) {
        Alert.alert('Submission not confirmed', error instanceof SubmissionError
          ? error.message
          : 'Check your connection and registration status before trying again.');
      }
    } finally {
      clearTimeout(timer);
      upload.current = null;
      locked.current = false;
      if (mounted.current) setSubmitting(false);
    }
  }

  function photoButton(source: Source) {
    const camera = source === 'camera';
    const label = camera ? 'Take Photo' : 'Choose Photo';
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={camera ? 'Open the camera' : 'Select one image from your gallery'}
        accessibilityState={{ disabled, busy: picking === source }}
        disabled={disabled}
        onPress={() => void pick(source)}
        style={({ pressed }) => [
          s.tile, compact && s.smallTile,
          { transform: [{ translateX: camera ? -4 : -2.5 }] },
          (pressed || disabled) && s.dim,
        ]}
      >
        <View style={s.icon}>
          {picking === source ? <ActivityIndicator color={navy} /> : <SourceIcon source={source} />}
        </View>
        <Text style={s.tileText}>
          {label}{'\n'}(<Text style={s.bold}>Barangay Certificate{'\n'}of Residency</Text>)
        </Text>
      </Pressable>
    );
  }

  return (
    <ScrollView
      style={s.page}
      contentContainerStyle={[
        s.content,
        {
          paddingTop: Math.max(top + 8, compact ? 26 : 44),
          paddingBottom: Math.max(bottom + 10, compact ? 20 : 52),
          paddingHorizontal: Math.max(20, left, right),
        },
      ]}
    >
      <View style={s.column}>
        <View style={[s.header, width >= 390 && s.headerOffset]}>
          <Image
            source={require('../../../assets/images/USTP_VILLA_LOGO.jpg')}
            style={[s.logo, compact && s.smallLogo]}
            resizeMode="cover"
            accessibilityLabel="USTP Villanueva"
          />
          <Text style={s.title}>BahaSumbong: A Flood Prone Area &amp; Drainage Mapping System</Text>
          <Text style={s.instruction}>
            {photo ? 'Check that the whole page is clear\nand easy to read' : 'Take a photo or choose one\nfrom your gallery'}
          </Text>
          <Text style={s.heading} accessibilityRole="header">{certificate}</Text>
        </View>

        <View style={[s.panel, compact && s.smallPanel]}>
          {photo ? (
            <>
              <ExpoImage
                key={photo}
                source={{ uri: photo }}
                style={[s.preview, compact && s.smallPreview]}
                contentFit="contain"
                cachePolicy="none"
                accessible
                accessibilityLabel="Certificate preview"
                onError={() => {
                  setPhoto(current => current === photo ? null : current);
                  Alert.alert('Unable to preview this photo', 'Choose a different image.');
                }}
              />
              <View style={s.choices}>
                {(['camera', 'gallery', 'remove'] as const).map(action => (
                  <Pressable
                    key={action}
                    disabled={disabled}
                    accessibilityRole="button"
                    accessibilityState={{ disabled }}
                    style={({ pressed }) => [s.change, (pressed || disabled) && s.dim]}
                    onPress={() => action === 'remove' ? setPhoto(null) : void pick(action)}
                  >
                    <Text style={s.label}>
                      {action === 'camera' ? 'Retake' : action === 'gallery' ? 'Replace' : 'Remove'}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={s.note} accessibilityLiveRegion="polite">
                {picking ? 'Opening photo…' : 'Submit sends this photo for administrator review. Maximum 8 MB.'}
              </Text>
            </>
          ) : (
            <>
              {photoButton('camera')}
              {photoButton('gallery')}
            </>
          )}
        </View>

        <View style={s.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled }}
            accessibilityHint="Return to account confirmation and clear the preview"
            disabled={disabled}
            hitSlop={7}
            onPress={onBack}
            style={({ pressed }) => [s.button, s.outline, (pressed || disabled) && s.dim]}
          >
            <Text style={s.label}>Back</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled }}
            accessibilityHint="Send this certificate for administrator review"
            disabled={disabled}
            hitSlop={7}
            onPress={() => void submit()}
            style={({ pressed }) => [s.button, s.filled, (pressed || disabled) && s.dim]}
          >
            <Text style={[s.label, s.light]}>{submitting ? 'Submitting…' : 'Submit'}</Text>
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
  header: { width: '100%', maxWidth: 354, alignSelf: 'center', alignItems: 'center' },
  headerOffset: { transform: [{ translateX: -7 }] },
  logo: { width: 104, height: 104, borderRadius: 14, backgroundColor: 'white' },
  smallLogo: { width: 84, height: 84 },
  title: {
    width: '100%', marginTop: 14, color: navy, fontSize: 18,
    fontWeight: '500', lineHeight: 22, textAlign: 'center',
  },
  instruction: { marginTop: 16, textAlign: 'center', color: navy, fontSize: 18, lineHeight: 22 },
  heading: {
    marginTop: 18, color: navy, fontSize: 16, lineHeight: 19,
    fontWeight: '700', textAlign: 'center',
  },
  panel: {
    width: '100%', maxWidth: 286, alignSelf: 'center', alignItems: 'center',
    transform: [{ translateX: -4 }], backgroundColor: 'rgba(8,102,255,0.2)',
    marginTop: 7, paddingTop: 29, paddingBottom: 25, paddingHorizontal: 14,
    gap: 33, borderRadius: 23,
  },
  smallPanel: { paddingTop: 20, paddingBottom: 20, gap: 22 },
  tile: {
    width: '100%', maxWidth: 192, minHeight: 181, paddingTop: 61, paddingBottom: 12,
    alignItems: 'center', borderRadius: 5, borderWidth: 0.5, borderStyle: 'dashed',
    borderColor: navy, backgroundColor: sky, boxShadow: '2px 2px 2px rgba(0,0,0,0.25)',
  },
  smallTile: { minHeight: 154, paddingTop: 43 },
  icon: { height: 30, alignItems: 'center', justifyContent: 'center', marginBottom: 9 },
  camera: { width: 41.84, height: 29.15 },
  folder: { width: 34.5, height: 27.5, marginLeft: 7 },
  folderBack: { position: 'absolute', left: 0, bottom: 0, width: 28.5, height: 27.5 },
  folderFront: { position: 'absolute', left: 0, bottom: 0, width: 34.5, height: 20.5 },
  tileText: { color: navy, fontSize: 12, lineHeight: 15, letterSpacing: -0.12, textAlign: 'center' },
  bold: { fontWeight: '700' },
  preview: { width: '100%', height: 255, backgroundColor: sky, borderRadius: 6 },
  smallPreview: { height: 215 },
  choices: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  change: {
    minWidth: 72, minHeight: 44, borderRadius: 8, backgroundColor: sky,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6,
  },
  note: { color: navy, textAlign: 'center', fontSize: 13, lineHeight: 17 },
  actions: {
    marginTop: 'auto', flexDirection: 'row', gap: 22, transform: [{ translateX: 2 }],
    paddingTop: 22, paddingBottom: 7,
  },
  button: {
    flex: 1, minHeight: 34, paddingVertical: 6, paddingHorizontal: 8,
    alignItems: 'center', justifyContent: 'center', borderRadius: 10,
    boxShadow: '2px 2px 2px rgba(0,0,0,0.25)',
  },
  outline: { borderColor: navy, borderWidth: 1, backgroundColor: sky },
  filled: { borderColor: '#0866FF', borderWidth: 0.2, backgroundColor: navy },
  label: { color: navy, fontWeight: '500', fontSize: 12, lineHeight: 17 },
  light: { color: sky },
  dim: { opacity: 0.65 },
});
