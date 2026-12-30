import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AndroidSymbol } from 'expo-symbols';
import { reviewAction, type Review } from '../../services/adminReview';
import { Back, Badge, dateText, Icon, ink, labels, s } from './ui';

type Props = {
  item: Review;
  backLabel?: string;
  operator: string;
  go: () => void;
  saving: boolean;
  decide: (item: Review, accept: boolean) => void;
};
export default function ReviewDetails({ item, operator, go, saving, decide, backLabel }: Props) {
  const [photo, setPhoto] = useState('');
  const [error, setError] = useState('');
  const [retry, reload] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [open, show] = useState(false);
  const [loaded, ready] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');
  const insets = useSafeAreaInsets();
  const [area, resize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const sub = AppState.addEventListener('change', (value) => {
      setForeground(value === 'active');
      if (value !== 'active') {
        show(false);
        setPhoto('');
        ready(false);
      }
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!foreground) return;
    const cancel = new AbortController();
    setPhoto('');
    setError('');
    ready(false);
    reviewAction(operator, item, 'preview', cancel.signal)
      .then((uri) => {
        if (!cancel.signal.aborted) setPhoto(uri);
      })
      .catch((e) => {
        if (!cancel.signal.aborted)
          setError(e instanceof Error ? e.message : 'Could not load the certificate.');
      });
    return () => cancel.abort();
  }, [operator, item, foreground, retry]);
  const fields: [AndroidSymbol, string, string][] = [
    ['person', 'Full Name', item.name],
    ['group', 'Role', 'Resident'],
    ['mail', 'Email', item.email],
    ['call', 'Phone number', item.phone || 'Not provided'],
    ['description', 'Document Type', 'Barangay Certificate of Residency'],
    ['calendar_month', 'Submitted', dateText(item.submitted)],
    ['help', 'Request Status', labels[item.status]],
  ];
  return (
    <View style={s.stack}>
      <Back label={backLabel ?? 'Verification Requests'} go={go} />
      <Text style={s.title}>User Details</Text>
      <View style={s.card}>
        <View style={s.row}>
          <Icon name="account_circle" size={62} />
          <View style={[s.flex, { gap: 6 }]}>
            <Text style={s.heading}>{item.name}</Text>
            <View style={[s.row, { flexWrap: 'wrap' }]}>
              <Text style={s.badge}>Resident</Text>
              <Badge status={item.status} />
            </View>
          </View>
        </View>
        {fields.map(([icon, label, value]) => (
          <View key={label} style={s.row}>
            <Icon name={icon} size={20} />
            <View style={[s.flex, { gap: 4 }]}>
              <Text style={s.muted}>{label}</Text>
              <Text
                selectable
                style={[s.field, s.body, label === 'Role' && { backgroundColor: '#D0DFED' }]}
              >
                {value}
              </Text>
            </View>
          </View>
        ))}
      </View>
      <View style={[s.row, { alignItems: 'flex-start', marginTop: 10 }]}>
        <View style={s.flex}>
          {error ? (
            <Pressable onPress={() => reload((n) => n + 1)} style={s.card}>
              <Text style={s.body}>{error}</Text>
              <Text style={s.link}>Retry</Text>
            </Pressable>
          ) : (
            <Pressable
              disabled={!loaded}
              accessibilityLabel="Enlarge certificate"
              accessibilityRole="button"
              onPress={() => {
                setZoom(1);
                show(true);
              }}
              style={[s.field, s.center, { aspectRatio: 0.8, backgroundColor: 'white' }]}
            >
              {!!photo && (
                <Image
                  source={{ uri: photo }}
                  cachePolicy="none"
                  contentFit="contain"
                  onLoad={() => ready(true)}
                  onError={() => setError('Could not display the certificate.')}
                  style={{ width: '100%', height: '100%' }}
                />
              )}
              {!loaded ? (
                <ActivityIndicator style={{ position: 'absolute' }} color={ink} />
              ) : (
                <View
                  style={[
                    s.icon,
                    s.nav,
                    { position: 'absolute', bottom: 4, right: 4, borderRadius: 22 },
                  ]}
                >
                  <Icon name="zoom_in" color="white" />
                </View>
              )}
            </Pressable>
          )}
          <Text style={[s.muted, { marginTop: 6 }]}>Barangay Certificate of Residency</Text>
        </View>
        <View style={[s.flex, s.stack]}>
          <Text style={s.heading}>Manual review</Text>
          <Text style={s.body}>
            Tap the certificate to enlarge it. Check the resident’s name, address and document
            details.
          </Text>
          {item.archived && <Text style={s.muted}>Restore this request to review it.</Text>}
        </View>
      </View>
      {item.status === 'pending' && !item.archived && (
        <View style={[s.row, { marginVertical: 12, opacity: loaded && !saving ? 1 : 0.5 }]}>
          {([false, true] as const).map((accept) => (
            <Pressable
              accessibilityRole="button"
              key={String(accept)}
              disabled={!loaded || !!error || saving}
              style={[
                s.btn,
                {
                  backgroundColor: accept ? '#105331' : '#FFE1E0',
                  borderColor: accept ? '#105331' : '#E7A9A6',
                },
              ]}
              onPress={() => decide(item, accept)}
            >
              <Icon name={accept ? 'check' : 'cancel'} color={accept ? 'white' : '#851712'} />
              <Text style={[s.heading, { color: accept ? 'white' : '#851712' }]}>
                {accept ? 'Accept' : 'Decline'}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {open && !!photo && (
        <Modal visible onRequestClose={() => show(false)}>
          <View
            style={{
              flex: 1,
              backgroundColor: ink,
              paddingTop: insets.top,
              paddingBottom: insets.bottom,
            }}
          >
            <View style={[s.row, { padding: 10 }]}>
              <Text style={[s.heading, s.white, s.flex]}>Certificate</Text>
              {[-1, 1, 0].map((delta) => (
                <Pressable
                  key={delta}
                  accessibilityRole="button"
                  style={s.icon}
                  accessibilityLabel={delta === 0 ? 'Close' : delta > 0 ? 'Zoom in' : 'Zoom out'}
                  onPress={() =>
                    delta === 0 ? show(false) : setZoom((n) => Math.max(1, Math.min(5, n + delta)))
                  }
                >
                  <Icon name={delta === 0 ? 'close' : delta > 0 ? 'add' : 'remove'} color="white" />
                </Pressable>
              ))}
            </View>
            <View style={s.flex} onLayout={(e) => resize(e.nativeEvent.layout)}>
              <ScrollView nestedScrollEnabled>
                <ScrollView horizontal nestedScrollEnabled>
                  <Image
                    source={{ uri: photo }}
                    cachePolicy="none"
                    contentFit="contain"
                    style={{ width: area.width * zoom, height: area.height * zoom }}
                  />
                </ScrollView>
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}
