import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { type Report, manageReport, nextStatus } from '../../services/adminReview';
import { LocationMap, coords } from '../resident/LocationMap';
import { s, ink, sky, Icon, labels, dateText, Badge } from './ui';

type Filters = { query: string; status: 'all' | Report['status'] };
export const initialFilters: Filters = { query: '', status: 'all' };
export function ReportList({
  rows,
  select,
  filters,
  set,
}: {
  rows: Report[];
  select: (r: Report) => void;
  filters: Filters;
  set: (value: Filters) => void;
}) {
  const statuses = [
    'all',
    'pending',
    'in_progress',
    'resolved',
    ...(rows.some((r) => r.status === 'rejected') ? ['rejected' as const] : []),
  ] as const;
  const text = filters.query.trim().toLowerCase();
  const found = rows.filter(
    (r) =>
      (filters.status === 'all' || r.status === filters.status) &&
      [r.title, r.problem, r.name, r.location, r.id].some((x) => x.toLowerCase().includes(text)),
  );
  return (
    <>
      <View style={[s.row, s.field]}>
        <Icon name="search" />
        <TextInput
          style={[s.flex, s.body, { padding: 0 }]}
          maxLength={128}
          placeholder="Search reports or residents…"
          placeholderTextColor="#506679"
          value={filters.query}
          onChangeText={(query) => set({ ...filters, query })}
        />
        {!!filters.query && (
          <Pressable
            accessibilityLabel="Clear search"
            hitSlop={8}
            onPress={() => set({ ...filters, query: '' })}
          >
            <Icon name="close" />
          </Pressable>
        )}
      </View>
      <View style={[s.row, { flexWrap: 'wrap', gap: 5 }]}>
        {statuses.map((status) => (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: filters.status === status }}
            key={status}
            style={[
              s.field,
              s.center,
              { paddingHorizontal: 6, flexGrow: 1, minHeight: 42 },
              filters.status === status && s.nav,
            ]}
            onPress={() => set({ ...filters, status })}
          >
            <Text style={[{ color: ink, fontSize: 13 }, filters.status === status && s.white]}>
              {status === 'all' ? 'All' : labels[status]}
            </Text>
          </Pressable>
        ))}
      </View>
      {!found.length && (
        <Text style={s.body}>{rows.length ? 'No matching reports.' : 'No reports yet.'}</Text>
      )}
      {found.map((r) => (
        <Pressable
          key={r.id}
          accessibilityRole="button"
          style={[s.card, s.row]}
          onPress={() => select(r)}
        >
          <View style={[s.flex, { gap: 5 }]}>
            <Text style={s.heading}>{r.title}</Text>
            <Text style={s.body}>{r.name}</Text>
            <Text style={s.body}>{r.location || coords(r)}</Text>
            <Text style={s.muted}>{dateText(r.created)}</Text>
            <Badge status={r.status} />
          </View>
          <Icon name="chevron_right" />
        </Pressable>
      ))}
    </>
  );
}

function Evidence({ uid, item, index }: { uid: string; item: Report; index: number }) {
  const [image, show] = useState('');
  const [failed, fail] = useState(false);
  const [retry, again] = useState(0);
  const [large, expand] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    show('');
    fail(false);
    void manageReport(uid, item, index, c.signal)
      .then((uri) => {
        if (!c.signal.aborted) show(uri);
      })
      .catch(() => {
        if (!c.signal.aborted) fail(true);
      });
    return () => c.abort();
  }, [uid, item.id, index, retry]);
  if (failed)
    return (
      <Pressable style={[s.field, s.center]} onPress={() => again((n) => n + 1)}>
        <Text style={s.link}>Photo unavailable · Retry</Text>
      </Pressable>
    );
  if (!image)
    return (
      <View style={[s.row, s.center, { padding: 12 }]}>
        <ActivityIndicator color={ink} />
        <Text style={s.body}>Loading photo…</Text>
      </View>
    );
  return (
    <>
      <Pressable accessibilityLabel="Enlarge report photo" onPress={() => expand(true)}>
        <Image
          style={{ height: 215, borderRadius: 10, backgroundColor: '#D8E6F1' }}
          contentFit="contain"
          cachePolicy="none"
          source={{ uri: image }}
          onError={() => fail(true)}
        />
        <Text style={[s.link, { textAlign: 'center', padding: 8 }]}>View full photo</Text>
      </Pressable>
      {large && (
        <Modal visible animationType="fade" onRequestClose={() => expand(false)}>
          <View style={{ flex: 1, backgroundColor: ink, paddingTop: 44, paddingBottom: 32 }}>
            <Pressable
              accessibilityLabel="Close photo"
              onPress={() => expand(false)}
              style={[s.row, { alignSelf: 'flex-end', padding: 14 }]}
            >
              <Icon name="close" color={sky} />
              <Text style={s.white}>Close</Text>
            </Pressable>
            <Image style={s.flex} source={{ uri: image }} cachePolicy="none" contentFit="contain" />
          </View>
        </Modal>
      )}
    </>
  );
}
export function ReportManagement({
  item: r,
  uid,
  disabled,
  act,
}: {
  item: Report;
  uid: string;
  disabled: boolean;
  act: (reason?: string) => void;
}) {
  const [index, pick] = useState(0);
  const next = nextStatus(r);
  const [rejecting, show] = useState(false);
  const [reason, edit] = useState('');
  const ready = !disabled && /[\p{L}\p{N}]/u.test(reason);
  return (
    <>
      <View style={s.card}>
        <Text style={s.title}>{r.title}</Text>
        <Badge status={r.status} />
        {r.status === 'rejected' && (
          <View style={[s.card, { backgroundColor: '#FFF2F1' }]}>
            <Text style={[s.heading, { color: '#922421' }]}>Reason for rejection</Text>
            <Text selectable style={s.body}>
              {r.rejectionReason || 'No reason recorded for this older report.'}
            </Text>
          </View>
        )}
        <Text style={s.body}>{r.name}</Text>
        <Text style={s.muted}>{dateText(r.created)}</Text>
        <Text selectable style={s.muted}>
          Report ID · {r.id}
        </Text>
      </View>
      <View style={s.card}>
        <Text style={s.heading}>Report information</Text>
        <Text style={s.body}>
          {r.problem}
          {r.level ? ' · ' + r.level + ' priority' : ''}
        </Text>
        <Text style={s.heading}>Description</Text>
        <Text selectable style={s.body}>
          {r.description}
        </Text>
        <Text style={s.heading}>Location</Text>
        {!!r.location && (
          <Text selectable style={s.body}>
            {r.location}
          </Text>
        )}
        <Text selectable style={s.muted}>
          {coords(r)}
        </Text>
        {Math.abs(r.lat) <= 85 && Math.abs(r.lng) <= 180 && (
          <LocationMap point={r} rows={[]} height={195} />
        )}
      </View>
      <View style={s.card}>
        <Text style={s.heading}>Evidence</Text>
        {r.photos > 0 ? (
          <>
            <Evidence key={index} uid={uid} item={r} index={index} />
            {r.photos > 1 && (
              <View style={s.row}>
                {Array.from({ length: r.photos }, (_, i) => (
                  <Pressable key={i} style={[s.btn, index === i && s.nav]} onPress={() => pick(i)}>
                    <Text style={[s.body, index === i && s.white]}>Photo {i + 1}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        ) : (
          <Text style={s.muted}>No photos attached.</Text>
        )}
      </View>
      {next && !rejecting && (
        <Pressable
          accessibilityRole="button"
          disabled={disabled}
          style={[
            s.field,
            s.center,
            {
              minHeight: 51,
              backgroundColor: next === 'resolved' ? '#145531' : ink,
              opacity: disabled ? 0.5 : 1,
            },
          ]}
          onPress={() => act()}
        >
          <Text style={[s.heading, s.white]}>
            {next === 'resolved' ? 'Mark as Resolved' : 'Mark as In Progress'}
          </Text>
        </Pressable>
      )}

      {r.status === 'pending' &&
        (rejecting ? (
          <View style={s.card}>
            <Text style={s.heading}>Reason for rejection (required)</Text>
            <Text style={s.body}>
              Explain what needs correcting. The resident will see this reason.
            </Text>
            <TextInput
              style={[s.field, s.body, { minHeight: 105, textAlignVertical: 'top' }]}
              accessibilityLabel="Reason for rejection"
              maxLength={500}
              multiline
              editable={!disabled}
              value={reason}
              onChangeText={edit}
              placeholder="For example, this duplicates an earlier report."
              placeholderTextColor="#506679"
            />
            <Text style={s.muted}>Include a letter or number · {reason.length}/500</Text>
            <Pressable
              accessibilityRole="button"
              disabled={!ready}
              onPress={() => act(reason.trim())}
              style={[s.field, s.center, { backgroundColor: '#972727', opacity: ready ? 1 : 0.5 }]}
            >
              <Text style={[s.heading, s.white]}>Reject report</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={disabled}
              onPress={() => {
                show(false);
                edit('');
              }}
              style={[s.field, s.center]}
            >
              <Text style={s.heading}>Cancel</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={() => show(true)}
            style={[s.field, s.center, { minHeight: 50, backgroundColor: '#FFEBEB' }]}
          >
            <Text style={[s.heading, { color: '#922421' }]}>Reject report</Text>
          </Pressable>
        ))}
    </>
  );
}
