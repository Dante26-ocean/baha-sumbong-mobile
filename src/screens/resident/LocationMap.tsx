import { useState } from 'react';
import { Alert, Keyboard, Linking, Pressable, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { type MyReport, type Point } from '../../services/residentReports';
import { blue, border, ink, labels, s, sky } from '../admin/ui';
import { Art } from './Art';

export const tagoloan = { lat: 8.5391, lng: 124.7538 };
const colors = {
  pending: '#6A0000',
  in_progress: '#CBD200',
  resolved: '#218042',
  rejected: '#D63335',
};
const headers = {
  'User-Agent': 'BahaSumbongMobile/1.0 (https://github.com/Dante26-ocean/baha-sumbong-mobile)',
};
export const coords = (p: Point) => p.lat.toFixed(6) + ', ' + p.lng.toFixed(6);
export function LocationSearch({
  rows,
  onSelect,
  dark = false,
}: {
  rows: MyReport[];
  onSelect: (p: Point, address: string) => void;
  dark?: boolean;
}) {
  const [value, setValue] = useState('');
  function find() {
    const key = value.toLowerCase().trim();
    const pair = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/.exec(key);
    const match = rows.find((r) => key && r.address.toLowerCase().includes(key));
    let result: Point | undefined;
    let address = '';
    if (pair && Math.abs(+pair[1]) <= 85 && Math.abs(+pair[2]) <= 180)
      result = { lat: +pair[1], lng: +pair[2] };
    else if (key && 'tagoloan'.startsWith(key)) {
      result = tagoloan;
      address = 'Tagoloan';
    } else if (match) {
      result = { lat: match.lat, lng: match.lng };
      address = match.address;
    }
    if (!result) {
      Alert.alert(
        'Find a location',
        'Enter Tagoloan, an address from your reports, or coordinates such as 8.5391, 124.7538. You can also tap the map.',
      );
      return;
    }
    Keyboard.dismiss();
    onSelect(result, address);
    setValue(address || coords(result));
  }
  return (
    <View
      style={[
        s.row,
        {
          borderWidth: 1,
          borderColor: dark ? sky : border,
          borderRadius: 8,
          paddingHorizontal: 8,
          backgroundColor: dark ? '#3A5068' : sky,
          minHeight: 41,
        },
      ]}
    >
      <Pressable
        onPress={find}
        accessibilityRole="button"
        accessibilityLabel="Find location"
        hitSlop={8}
      >
        <Art name={dark ? 'search' : 'find'} size={20} />
      </Pressable>
      <TextInput
        accessibilityLabel="Search locations"
        placeholder={dark ? 'Search Locations....' : 'Search or drop a pin on the map'}
        value={value}
        onChangeText={setValue}
        returnKeyType="search"
        onSubmitEditing={find}
        maxLength={300}
        placeholderTextColor={dark ? sky : '#52687D'}
        style={{ flex: 1, color: dark ? 'white' : ink, paddingVertical: 6, fontSize: 15 }}
      />
    </View>
  );
}

function project(p: Point, n: number) {
  return {
    x: ((p.lng + 180) * n) / 360,
    y:
      ((1 - Math.asinh(Math.tan((Math.max(-85, Math.min(85, p.lat)) * Math.PI) / 180)) / Math.PI) *
        n) /
      2,
  };
}
export function Legend({ rows }: { rows: MyReport[] }) {
  return (
    <View style={[s.row, { justifyContent: 'space-evenly', flexWrap: 'wrap' }]}>
      {(Object.keys(colors) as MyReport['status'][])
        .filter((k) => k !== 'rejected' || rows.some((r) => r.status === k))
        .map((k) => (
          <View key={k} style={[s.row, { gap: 5 }]}>
            <View
              style={{
                backgroundColor: colors[k],
                width: 11,
                height: 11,
                borderRadius: 6,
                borderColor: '#0002',
                borderWidth: 1,
              }}
            />
            <Text style={{ fontSize: 12, color: ink }}>{labels[k]}</Text>
          </View>
        ))}
    </View>
  );
}
type Props = {
  rows: MyReport[];
  point: Point | null;
  choose?: (p: Point) => void;
  open?: (report: MyReport) => void;
  height?: number;
  selectedId?: string;
  centerOn?: Point;
};
export function LocationMap({
  rows,
  point,
  choose,
  open,
  selectedId,
  centerOn,
  height = 232,
}: Props) {
  const [width, measure] = useState(0);
  const [zoom, setZoom] = useState(13);
  const [failed, setFailed] = useState(false);
  const [revision, retry] = useState(0);
  const [offset, pan] = useState({ x: 0, y: 0 });
  const size = 256 * 2 ** zoom;
  const center = project(centerOn ?? point ?? tagoloan, size);
  const left = center.x - width / 2 + offset.x,
    top = center.y - height / 2 + offset.y;
  const tiles = [];
  for (let x = Math.floor(left / 256); x * 256 < left + width && width > 0; x++) {
    for (let y = Math.floor(top / 256); y * 256 < top + height; y++) {
      if (y < 0 || y >= 2 ** zoom) continue;
      const uri =
        'https://tile.openstreetmap.org/' +
        zoom +
        '/' +
        ((x + 2 ** zoom) % 2 ** zoom) +
        '/' +
        y +
        '.png';
      tiles.push(
        <Image
          key={uri + revision}
          source={{ uri, headers }}
          onError={() => setFailed(true)}
          cachePolicy="disk"
          style={{
            position: 'absolute',
            width: 257,
            height: 257,
            left: Math.round(256 * x - left),
            top: Math.round(256 * y - top),
          }}
        />,
      );
    }
  }
  function at(p: Point) {
    const { x, y } = project(p, size);
    return { left: x - left - 14, top: y - top - 14 };
  }
  function move(x: number, y: number) {
    if (!choose) return;
    const lng = ((left + x) * 360) / size - 180;
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (top + y)) / size))) * 180) / Math.PI;
    if (Math.abs(lat) <= 85) {
      pan({ x: 0, y: 0 });
      choose({ lat: +lat.toFixed(6), lng: +(((lng + 540) % 360) - 180).toFixed(6) });
    }
  }
  function scale(d: number) {
    const next = Math.min(18, Math.max(5, zoom + d));
    const factor = 2 ** (next - zoom);
    pan({ x: offset.x * factor, y: offset.y * factor });
    setZoom(next);
  }
  return (
    <View
      style={{
        height,
        borderWidth: 1.5,
        borderColor: blue,
        borderRadius: 10,
        overflow: 'hidden',
        backgroundColor: '#CEE3EF',
      }}
      onLayout={(e) => measure(e.nativeEvent.layout.width - 3)}
    >
      <View pointerEvents="none" style={{ position: 'absolute', inset: 0 }}>
        {tiles}
      </View>
      <Pressable
        accessibilityLabel="Tap the map to set the problem location"
        disabled={!choose}
        style={{ position: 'absolute', inset: 0 }}
        onPress={(e) => {
          // Native touch coordinates and browser pointer offsets use the same map origin.
          const event = e.nativeEvent as typeof e.nativeEvent & {
            offsetX?: number;
            offsetY?: number;
          };
          const x = event.locationX ?? event.offsetX;
          const y = event.locationY ?? event.offsetY;
          if (Number.isFinite(x) && Number.isFinite(y)) move(x, y);
        }}
      />
      {open &&
        rows.map((r) => (
          <Pressable
            key={r.id}
            accessibilityRole="button"
            accessibilityState={{ selected: r.id === selectedId }}
            accessibilityLabel={r.title + ' ' + labels[r.status]}
            onPress={() => open(r)}
            style={[s.center, { position: 'absolute', width: 28, height: 28 }, at(r)]}
          >
            <View
              style={{
                width: selectedId === r.id ? 25 : 19,
                height: selectedId === r.id ? 25 : 19,
                borderRadius: 14,
                backgroundColor: colors[r.status],
                borderColor: selectedId === r.id ? ink : 'white',
                borderWidth: 2,
                elevation: 3,
              }}
            />
          </Pressable>
        ))}
      {point && (
        <View
          pointerEvents="none"
          style={[
            s.center,
            {
              position: 'absolute',
              width: 28,
              height: 28,
              borderRadius: 14,
              backgroundColor: '#0866FF33',
            },
            at(point),
          ]}
        >
          <View
            style={{
              backgroundColor: blue,
              width: 16,
              height: 16,
              borderRadius: 8,
              borderWidth: 2,
              borderColor: 'white',
            }}
          />
        </View>
      )}
      <View
        style={{ position: 'absolute', left: 7, top: 7, backgroundColor: 'white', borderRadius: 7 }}
      >
        {[1, -1].map((n) => (
          <Pressable
            key={n}
            accessibilityLabel={n > 0 ? 'Zoom in' : 'Zoom out'}
            style={[s.center, { width: 36, height: 36 }]}
            onPress={() => scale(n)}
          >
            <Text style={{ color: ink, fontSize: 24 }}>{n > 0 ? '+' : '−'}</Text>
          </Pressable>
        ))}
      </View>
      <View
        style={{
          position: 'absolute',
          right: 6,
          top: 6,
          flexDirection: 'row',
          backgroundColor: 'white',
          borderRadius: 7,
        }}
      >
        {(['←', '↑', '↓', '→'] as const).map((a, i) => (
          <Pressable
            key={a}
            accessibilityLabel={'Move ' + ['west', 'north', 'south', 'east'][i]}
            onPress={() =>
              pan({
                x: offset.x + [-width / 3, 0, 0, width / 3][i],
                y: offset.y + [0, -height / 3, height / 3, 0][i],
              })
            }
            style={[s.center, { width: 30, height: 34 }]}
          >
            <Text style={{ color: ink, fontSize: 17 }}>{a}</Text>
          </Pressable>
        ))}
      </View>
      {failed && (
        <Pressable
          style={{
            position: 'absolute',
            bottom: 22,
            left: 5,
            padding: 6,
            backgroundColor: 'white',
          }}
          onPress={() => {
            setFailed(false);
            retry((x) => x + 1);
          }}
        >
          <Text style={s.muted}>Map tiles unavailable · Retry</Text>
        </Pressable>
      )}
      <Text
        accessibilityRole="link"
        onPress={() =>
          void Linking.openURL('https://www.openstreetmap.org/copyright').catch(() =>
            Alert.alert('Could not open browser'),
          )
        }
        style={{
          position: 'absolute',
          bottom: 0,
          right: 0,
          backgroundColor: '#FFFFFFED',
          color: ink,
          fontSize: 11,
          padding: 2,
        }}
      >
        © OpenStreetMap contributors
      </Text>
    </View>
  );
}
