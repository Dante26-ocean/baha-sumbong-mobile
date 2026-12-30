import { SupportLinks } from '../../components/SupportCenter';
import { useState, useRef, useEffect } from 'react';
import {
  View,
  Modal,
  Text,
  Pressable,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
} from 'react-native';
import { Image } from 'expo-image';
import * as Picker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { s, Icon, ActionRow, Badge, ink } from '../admin/ui';
import { Art } from './Art';
import { type ResidentProfile } from '../../services/residentAuth';
import { photoFile } from '../../services/residentReports';
import {
  type ProfileData,
  avatar,
  saveProfile,
  useOwnProfile,
} from '../../services/residentProfile';

function Portrait({ uri }: { uri: string }) {
  return (
    <View
      style={[
        s.center,
        {
          width: 104,
          height: 104,
          borderRadius: 52,
          backgroundColor: '#CFDFEE',
          borderWidth: 3,
          borderColor: 'white',
          overflow: 'hidden',
          elevation: 3,
        },
      ]}
    >
      {uri ? (
        <Image
          source={{ uri }}
          cachePolicy="none"
          contentFit="cover"
          style={{ width: 98, height: 98, borderRadius: 49 }}
        />
      ) : (
        <Art name="profile" size={60} />
      )}
    </View>
  );
}
function Editor({
  profile,
  original,
  picture,
  close,
}: {
  profile: ResidentProfile;
  original: ProfileData;
  picture: string;
  close: () => void;
}) {
  const { top, bottom } = useSafeAreaInsets();
  const [name, setName] = useState(original.displayName);
  const [phone, setPhone] = useState(original.phoneNumber);
  const [location, setLocation] = useState(original.location);
  const [uri, select] = useState('');
  const [saving, save] = useState(false);
  const lock = useRef(false);
  const changed =
    name !== original.displayName ||
    phone !== original.phoneNumber ||
    location !== original.location ||
    !!uri;
  function cancel() {
    if (lock.current) return;
    if (!changed) return close();
    Alert.alert('Discard changes?', 'Your saved profile will stay the same.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: close },
    ]);
  }
  async function pick(camera: boolean) {
    if (lock.current) return;
    lock.current = true;
    try {
      if (camera && !(await Picker.requestCameraPermissionsAsync()).granted)
        return Alert.alert('Allow camera access or choose a gallery photo.');
      const options: Picker.ImagePickerOptions = {
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.82,
        exif: false,
      };
      const result = camera
        ? await Picker.launchCameraAsync(options)
        : await Picker.launchImageLibraryAsync(options);
      if (result.canceled) return;
      const image = result.assets[0];
      if (image.width * image.height > 25000000)
        return Alert.alert('Choose a photo up to 25 megapixels.');
      photoFile(image.uri);
      select(image.uri);
    } catch (e) {
      Alert.alert('Photo unavailable', e instanceof Error ? e.message : 'Choose another photo.');
    } finally {
      lock.current = false;
    }
  }
  async function submit() {
    if (lock.current || !changed) return;
    lock.current = true;
    save(true);
    try {
      await saveProfile(profile.uid, original, {
        displayName: name,
        phoneNumber: phone,
        location,
        uri,
      });
      close();
      Alert.alert('Profile saved');
    } catch (e) {
      Alert.alert(
        'Update not confirmed',
        e instanceof Error ? e.message : 'Check your profile before retrying.',
      );
    } finally {
      lock.current = false;
      save(false);
    }
  }
  return (
    <Modal visible onRequestClose={cancel} animationType="slide">
      <StatusBar barStyle="light-content" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.page}>
        <View
          style={[
            s.row,
            {
              backgroundColor: ink,
              paddingTop: top + 12,
              paddingBottom: 15,
              paddingHorizontal: 14,
              borderBottomLeftRadius: 16,
              borderBottomRightRadius: 16,
            },
          ]}
        >
          <Pressable accessibilityLabel="Back to profile" onPress={cancel} style={s.icon}>
            <Art name="back" size={14} height={23} />
          </Pressable>
          <View style={[s.flex, s.center]}>
            <Text style={[s.title, s.white]}>My Profile</Text>
            <Text style={[s.body, s.white]}>Update your personal information</Text>
          </View>
          <View style={s.icon} />
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          overScrollMode="never"
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: bottom + 26 }}
        >
          <View style={[s.center, { gap: 10 }]}>
            <Portrait uri={uri || picture} />
            <Pressable
              disabled={saving}
              hitSlop={7}
              style={s.row}
              onPress={() =>
                Alert.alert('Change Photo', 'Choose a photo up to 3 MB.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Camera', onPress: () => void pick(true) },
                  { text: 'Gallery', onPress: () => void pick(false) },
                ])
              }
            >
              <Icon name="photo_camera" size={19} />
              <Text style={s.link}>Change Photo</Text>
            </Pressable>
            {!!uri && (
              <Pressable onPress={() => select('')} disabled={saving}>
                <Text style={s.muted}>Undo photo change</Text>
              </Pressable>
            )}
          </View>
          <View style={[s.card, { borderRadius: 17, padding: 15 }]}>
            <Text style={s.heading}>Personal Information</Text>
            <Text style={s.body}>Full Name</Text>
            <TextInput
              accessibilityLabel="Full Name"
              style={[s.field, s.body]}
              editable={!saving}
              autoCapitalize="words"
              maxLength={100}
              value={name}
              onChangeText={setName}
            />
            <Text style={s.body}>Role</Text>
            <Text style={[s.field, s.body, { backgroundColor: '#D3E2F0' }]}>Resident</Text>
            <Text style={s.body}>Email</Text>
            <Text selectable style={[s.field, s.body, { backgroundColor: '#D3E2F0' }]}>
              {profile.email}
            </Text>
            <Text style={s.body}>Phone number (optional)</Text>
            <TextInput
              accessibilityLabel="Phone number"
              editable={!saving}
              keyboardType="phone-pad"
              style={[s.field, s.body]}
              value={phone}
              maxLength={25}
              onChangeText={setPhone}
              placeholder="Add phone number"
              placeholderTextColor="#506679"
            />
            <Text style={s.body}>Location (optional)</Text>
            <TextInput
              accessibilityLabel="Location"
              editable={!saving}
              style={[s.field, s.body]}
              value={location}
              maxLength={100}
              onChangeText={setLocation}
              placeholder="Barangay or municipality"
              placeholderTextColor="#506679"
            />
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={!changed || saving}
            style={[s.field, s.nav, s.center, { minHeight: 50, opacity: changed ? 1 : 0.55 }]}
            onPress={() => void submit()}
          >
            <Text style={[s.heading, s.white]}>{saving ? 'Saving…' : 'Save Changes'}</Text>
          </Pressable>
          <Pressable onPress={cancel} disabled={saving} style={[s.center, { minHeight: 44 }]}>
            <Text style={s.heading}>Cancel</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
export function ProfilePanel({
  profile,
  busy,
  onSignOut,
  reports,
}: {
  profile: ResidentProfile;
  busy: boolean;
  onSignOut: () => void;
  reports: () => void;
}) {
  const { data, notice, reload } = useOwnProfile(profile.uid);
  const [original, edit] = useState<ProfileData | null>(null);
  const [photo, show] = useState('');
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const photoId = data?.photoId;
  useEffect(() => {
    show('');
    fail(false);
    if (!photoId) return;
    const controller = new AbortController();
    void avatar(profile.uid, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) show(value);
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [profile.uid, photoId, attempt]);
  return (
    <>
      <View style={[s.card, s.center, { borderRadius: 18, paddingVertical: 22 }]}>
        <Portrait uri={photo} />
        {failed ? (
          <Pressable onPress={() => retry((v) => v + 1)}>
            <Text style={s.link}>Retry photo</Text>
          </Pressable>
        ) : (
          !!photoId && !photo && <ActivityIndicator color={ink} />
        )}
        <Text style={[s.title, { textAlign: 'center' }]}>
          {data?.displayName || profile.displayName}
        </Text>
        <View style={s.row}>
          <Text style={s.body}>Resident</Text>
          <Badge status="approved" />
        </View>
        <Text selectable style={s.body}>
          {profile.email}
        </Text>
        {!!data?.phoneNumber && (
          <Text selectable style={s.body}>
            {data.phoneNumber}
          </Text>
        )}
        {!!data?.location && <Text style={s.body}>{data.location}</Text>}
      </View>
      <Text style={s.heading}>Account</Text>
      {notice ? (
        <Pressable onPress={reload} style={s.field}>
          <Text style={s.muted}>{notice}</Text>
        </Pressable>
      ) : (
        data && <ActionRow icon="edit" title="Edit Profile" onPress={() => edit(data)} />
      )}
      <ActionRow icon="assignment" title="My Reports" onPress={reports} />
      <SupportLinks uid={profile.uid} full />
      <Pressable
        disabled={busy}
        style={[s.card, s.row]}
        onPress={() =>
          Alert.alert('Log out?', 'Sign out from your resident account?', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Log Out', onPress: onSignOut },
          ])
        }
      >
        <Icon name="logout" color="#800000" />
        <Text style={[s.heading, { color: '#800000' }]}>{busy ? 'Signing out…' : 'Log Out'}</Text>
      </Pressable>
      {original && (
        <Editor profile={profile} original={original} picture={photo} close={() => edit(null)} />
      )}
    </>
  );
}
