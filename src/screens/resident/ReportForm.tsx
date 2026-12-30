import { useRef, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import * as Picker from 'expo-image-picker';
import { Image } from 'expo-image';
import {
  type Draft,
  type MyReport,
  levels,
  problems,
  photoFile,
  prefix,
} from '../../services/residentReports';
import { border, blue, ink, s, sky } from '../admin/ui';
import { LocationMap, LocationSearch, coords } from './LocationMap';
import { Art } from './Art';

type Props = {
  rows: MyReport[];
  step: number;
  draft: Draft;
  patch: (fields: Partial<Draft>) => void;
  back: () => void;
  next: () => void;
  saving: boolean;
};
const icons = ['flood', 'blocked', 'damage', 'overflow', 'other'] as const;
const hints = [
  'A street or area is flooded',
  'A drain is blocked',
  'A drain or gutter is damaged',
  'Water is overflowing',
  'Another drainage issue',
];
const titles = ['Location', 'Problem Type', 'Details', 'Add Photos'];
export function ReportForm({ step, rows, draft: d, patch, back, next, saving }: Props) {
  const picking = useRef(false);
  const [mapKey, setMapKey] = useState(0);
  const remaining = 1000 - prefix(d).length;
  function advance() {
    if (step === 0 && (!d.point || !d.address.trim()))
      return Alert.alert('Choose a location', 'Tap the map and enter the address.');
    if (step === 1 && !d.problem) return Alert.alert('Select a problem type.');
    if (
      step === 2 &&
      (!d.title.trim() ||
        !d.level ||
        d.description.trim().length < 10 ||
        d.description.length > remaining)
    )
      return Alert.alert(
        'Check the details',
        'Include a title, a problem level and a description of 10 to ' + remaining + ' characters.',
      );
    if (step === 3 && !d.photos.length) return Alert.alert('Add at least one photo.');
    next();
  }
  async function pick(camera: boolean) {
    if (picking.current || saving || d.photos.length >= 3) return;
    picking.current = true;
    try {
      if (camera && !(await Picker.requestCameraPermissionsAsync()).granted)
        return Alert.alert(
          'Camera permission needed',
          'Enable camera access in Settings or choose a gallery photo.',
        );
      const options: Picker.ImagePickerOptions = {
        mediaTypes: ['images'],
        quality: 0.8,
        exif: false,
        allowsEditing: false,
      };
      const result = camera
        ? await Picker.launchCameraAsync(options)
        : await Picker.launchImageLibraryAsync(options);
      if (result.canceled) return;
      const item = result.assets[0];
      if (!item || item.width * item.height > 25000000)
        return Alert.alert('Choose a photo up to 25 megapixels.');
      photoFile(item.uri);
      if (d.photos.includes(item.uri)) return Alert.alert('This photo is already attached.');
      patch({ photos: [...d.photos, item.uri] });
    } catch (e) {
      Alert.alert(
        'Unable to add photo',
        e instanceof Error ? e.message : 'Please try another photo.',
      );
    } finally {
      picking.current = false;
    }
  }
  return (
    <View style={{ gap: 17 }}>
      <View style={[s.row, { gap: 0, paddingHorizontal: 8 }]}>
        {titles.map((title, i) => (
          <View key={title} style={[s.row, { gap: 0 }, i < 3 && s.flex]}>
            <View
              style={[
                s.center,
                {
                  width: 35,
                  height: 35,
                  borderRadius: 18,
                  backgroundColor: i <= step ? ink : sky,
                  borderWidth: 1,
                  borderColor: i <= step ? ink : border,
                },
              ]}
            >
              <Text style={[s.heading, i <= step && s.white]}>{i + 1}</Text>
            </View>
            {i < 3 && (
              <View style={{ flex: 1, height: 2, backgroundColor: i < step ? ink : border }} />
            )}
          </View>
        ))}
      </View>
      <Text style={s.title}>
        Step {step + 1}: {titles[step]}
      </Text>
      {step === 0 && (
        <>
          <Text style={s.heading}>Where is the problem?</Text>
          <LocationSearch
            rows={rows}
            onSelect={(point, address) => {
              setMapKey((x) => x + 1);
              patch({ point, address: address.slice(0, 40) });
            }}
          />
          <LocationMap
            key={mapKey}
            point={d.point}
            rows={[]}
            height={268}
            choose={(point) => patch({ point })}
          />
          <Text style={s.muted}>
            {d.point
              ? 'Selected pin · ' + coords(d.point)
              : 'Tap the map to drop a pin. Use the arrows to move the map.'}
          </Text>
          <View style={s.row}>
            <Text style={[s.heading, s.flex]}>Address *</Text>
            <Text style={s.muted}>{d.address.length}/40</Text>
          </View>
          <TextInput
            accessibilityLabel="Address"
            placeholder="Enter a street or landmark"
            style={[s.field, s.body]}
            placeholderTextColor="#53677A"
            value={d.address}
            maxLength={40}
            onChangeText={(address) => patch({ address })}
          />
        </>
      )}
      {step === 1 && (
        <>
          <Text style={s.body}>What type of problem are you reporting?</Text>
          {problems.map((problem, i) => (
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: d.problem === problem }}
              onPress={() => patch({ problem })}
              key={problem}
              style={[
                s.card,
                s.row,
                { minHeight: 64 },
                d.problem === problem && { backgroundColor: '#D1E5F9', borderColor: blue },
              ]}
            >
              <View style={[s.center, { width: 32 }]}>
                <Art name={icons[i]} size={27} />
                {!i && <Art name="waves" size={27} height={5} />}
              </View>
              <View style={s.flex}>
                <Text style={s.heading}>{problem}</Text>
                <Text style={s.muted}>{hints[i]}</Text>
              </View>
              <View
                style={{
                  borderRadius: 10,
                  width: 18,
                  height: 18,
                  borderWidth: 2,
                  borderColor: ink,
                  backgroundColor: d.problem === problem ? ink : sky,
                }}
              />
            </Pressable>
          ))}
        </>
      )}
      {step === 2 && (
        <>
          <View style={s.row}>
            <Text style={[s.heading, s.flex]}>Problem title *</Text>
            <Text style={s.muted}>{d.title.length}/40</Text>
          </View>
          <TextInput
            accessibilityLabel="Problem title"
            value={d.title}
            placeholder="e.g. Rising water near the bridge"
            placeholderTextColor="#53677A"
            style={[s.field, s.body]}
            maxLength={40}
            onChangeText={(title) => patch({ title: title.replace(/[\r\n]/g, ' ') })}
          />
          <Text style={s.heading}>Problem level *</Text>
          <View style={s.row}>
            {levels.map((level, i) => (
              <Pressable
                key={level}
                accessibilityRole="radio"
                accessibilityState={{ checked: d.level === level }}
                onPress={() => patch({ level })}
                style={[
                  s.card,
                  s.flex,
                  s.center,
                  { paddingHorizontal: 2, gap: 3 },
                  d.level === level && { backgroundColor: '#D1E5F9', borderColor: blue },
                ]}
              >
                <View
                  style={{
                    width: 14,
                    height: 14,
                    borderRadius: 7,
                    backgroundColor: ['#218042', '#E69A16', '#B73636'][i],
                  }}
                />
                <Text style={{ color: ink, fontWeight: '600', fontSize: 13 }}>{level}</Text>
                <Text style={{ fontSize: 11, color: '#486078', textAlign: 'center' }}>
                  {['Low', 'Needs attention', 'Urgent'][i]}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={s.row}>
            <Text style={[s.heading, s.flex]}>Description *</Text>
            <Text style={s.muted}>
              {d.description.length}/{remaining}
            </Text>
          </View>
          <TextInput
            accessibilityLabel="Description"
            multiline
            placeholder="Describe the problem in detail…"
            placeholderTextColor="#53677A"
            value={d.description}
            onChangeText={(description) => patch({ description })}
            style={[s.field, s.body, { minHeight: 125, textAlignVertical: 'top' }]}
            maxLength={remaining}
          />
          <Text style={s.muted}>
            Use at least 10 characters. The title, level and description share a 1,000-character
            limit.
          </Text>
        </>
      )}
      {step === 3 && (
        <>
          <Text style={s.heading}>Add photos of the problem *</Text>
          <Text style={s.body}>
            Choose 1–3 photos, up to 3 MB each. Avoid faces, IDs and private information.
          </Text>
          {d.photos.length < 3 && (
            <View style={s.row}>
              {[true, false].map((camera) => (
                <Pressable
                  key={String(camera)}
                  disabled={saving}
                  onPress={() => void pick(camera)}
                  style={[s.card, s.center, s.flex, { minHeight: 105 }]}
                >
                  {camera ? (
                    <Art name="take" size={34} />
                  ) : (
                    <View>
                      <Art name="gallery" size={24} />
                      <View style={{ position: 'absolute', top: 7, left: -4 }}>
                        <Art name="upload" size={29} height={17} />
                      </View>
                    </View>
                  )}
                  <Text style={[s.body, { fontWeight: '600' }]}>
                    {camera ? 'Take photo' : 'Upload photo'}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
          <View style={s.row}>
            {d.photos.map((uri, i) => (
              <Pressable
                accessibilityLabel={'Remove photo ' + (i + 1)}
                key={uri}
                style={s.flex}
                disabled={saving}
                onPress={() => patch({ photos: d.photos.filter((x) => x !== uri) })}
              >
                <Image
                  source={{ uri }}
                  style={{ width: '100%', height: 128, borderRadius: 10 }}
                  cachePolicy="none"
                  contentFit="cover"
                />
                <View
                  style={[
                    s.center,
                    {
                      position: 'absolute',
                      right: 5,
                      top: 5,
                      borderRadius: 15,
                      backgroundColor: ink,
                      width: 28,
                      height: 28,
                    },
                  ]}
                >
                  <Text style={s.white}>✕</Text>
                </View>
              </Pressable>
            ))}
          </View>
          <View style={s.card}>
            <Text style={s.heading}>{d.title}</Text>
            <Text style={s.body}>
              {d.problem} · {d.level}
            </Text>
            <Text style={s.body}>{d.address}</Text>
            <Text style={s.muted}>{d.point && coords(d.point)}</Text>
            <Text style={s.body}>{d.description}</Text>
          </View>
          <Text style={s.muted}>
            For academic demonstration only. This does not contact emergency services.
          </Text>
        </>
      )}
      <View style={s.row}>
        <Pressable style={s.btn} disabled={saving} onPress={back}>
          <Text style={s.heading}>{step ? 'Back' : 'Cancel'}</Text>
        </Pressable>
        <Pressable style={[s.btn, s.nav]} disabled={saving} onPress={advance}>
          <Text style={[s.heading, s.white]}>
            {saving ? 'Submitting…' : step === 3 ? 'Submit' : 'Next'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
