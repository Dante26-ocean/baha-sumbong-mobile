import { useState, useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { fetchPhoto, type MyReport } from '../../services/residentReports';
import { Badge, blue, border, dateText, Icon, ink, labels, s } from '../admin/ui';
import { Art } from './Art';
import { LocationMap, coords } from './LocationMap';

function Photo({
  uid,
  id,
  index = 0,
  small = false,
}: {
  uid: string;
  id: string;
  index?: number;
  small?: boolean;
}) {
  const [uri, setUri] = useState('');
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    setUri('');
    setFailed(false);
    void fetchPhoto(uid, id, index, small, ctl.signal)
      .then((image) => {
        if (!ctl.signal.aborted) setUri(image);
      })
      .catch(() => {
        if (!ctl.signal.aborted) setFailed(true);
      });
    return () => ctl.abort();
  }, [uid, id, index, small, attempt]);
  const size = small ? { height: 49, width: 52 } : { height: 270 };
  if (uri && !failed)
    return (
      <Image
        accessibilityLabel={'Report photo ' + (index + 1)}
        style={[size, { borderRadius: 8, backgroundColor: '#D6E6F3' }]}
        source={{ uri }}
        cachePolicy="none"
        contentFit={small ? 'cover' : 'contain'}
        onError={() => setFailed(true)}
      />
    );
  if (small)
    return (
      <View style={[size, s.center, { backgroundColor: '#D6E6F3', borderRadius: 8 }]}>
        <Art name="list" size={19} />
      </View>
    );
  return (
    <Pressable
      style={[s.center, s.field, { minHeight: 70 }]}
      disabled={!failed}
      onPress={() => retry((n) => n + 1)}
    >
      <Text style={s.body}>{failed ? 'Photo unavailable · Retry' : 'Loading photo…'}</Text>
    </Pressable>
  );
}

type Props = {
  uid: string;
  rows: MyReport[];
  open: (r: MyReport) => void;
  all?: () => void;
  notice: string;
  reload: () => void;
};
export function MyReports({ uid, rows, open, all, notice, reload }: Props) {
  const [filter, choose] = useState('all');
  const [limit, more] = useState(8);
  const list = rows.filter((r) => filter === 'all' || filter === r.status);
  const options = [
    'all',
    'pending',
    'in_progress',
    'resolved',
    ...(rows.some((r) => r.status === 'rejected') ? ['rejected' as const] : []),
  ] as const;
  return (
    <View style={all ? [s.card, { padding: 10, borderRadius: 18, elevation: 2 }] : s.stack}>
      {all ? (
        <View style={s.row}>
          <Art name="recent" size={13} height={17} />
          <Text style={[s.heading, s.flex, { fontSize: 15 }]}>Your recent reports</Text>
          <Pressable style={s.row} hitSlop={9} onPress={all}>
            <Text style={s.link}>View All</Text>
            <Art name="arrow" size={13} />
          </Pressable>
        </View>
      ) : (
        <View style={[s.row, { flexWrap: 'wrap', gap: 5 }]}>
          {options.map((k) => (
            <Pressable
              key={k}
              onPress={() => {
                choose(k);
                more(8);
              }}
              style={[
                s.field,
                { flexGrow: 1, alignItems: 'center', paddingHorizontal: 6 },
                filter === k && s.nav,
              ]}
            >
              <Text style={[{ fontSize: 13, color: ink }, filter === k && s.white]}>
                {k === 'all' ? 'All' : labels[k]}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {!!notice && (
        <Pressable onPress={reload}>
          <Text style={s.muted}>{notice}</Text>
        </Pressable>
      )}
      {!notice && !list.length && (
        <View style={[s.center, { minHeight: 83 }]}>
          <Text style={s.body}>
            {rows.length
              ? 'No reports with this status.'
              : 'You haven’t submitted any reports yet.'}
          </Text>
        </View>
      )}
      {list.slice(0, all ? 2 : limit).map((r, i) => (
        <Pressable
          key={r.id}
          accessibilityRole="button"
          onPress={() => open(r)}
          style={[
            s.row,
            { gap: 7 },
            all ? { borderTopWidth: 1, borderColor: border, paddingTop: 9 } : s.card,
          ]}
        >
          {i < 2 && r.count > 0 ? (
            <Photo small uid={uid} id={r.id} />
          ) : (
            <View style={[s.icon, { backgroundColor: '#D4E4F2', borderRadius: 6 }]}>
              <Art name="list" size={18} />
            </View>
          )}
          <View style={s.flex}>
            <Text numberOfLines={2} style={[s.heading, { fontSize: 14 }]}>
              {r.title}
            </Text>
            <Text numberOfLines={1} style={{ fontSize: 12, color: ink }}>
              {r.address}
            </Text>
            <Text style={{ fontSize: 11, color: '#476179' }}>{dateText(r.created)}</Text>
          </View>
          <View style={{ alignItems: 'center' }}>
            <Badge status={r.status} />
          </View>
          <Icon name="chevron_right" size={14} />
        </Pressable>
      ))}
      {!all && list.length > limit && (
        <Pressable style={s.field} onPress={() => more(limit + 8)}>
          <Text style={{ color: blue, textAlign: 'center' }}>Show more</Text>
        </Pressable>
      )}
    </View>
  );
}
export function ReportDetails({ item: r, uid }: { item: MyReport; uid: string }) {
  const [index, select] = useState(0);
  return (
    <View style={s.stack}>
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
        <Text style={s.body}>
          {r.problem}
          {r.level ? ' · ' + r.level : ''}
        </Text>
        <Text style={s.muted}>{dateText(r.created)}</Text>
        <Text style={s.body}>{r.description}</Text>
        <Text selectable style={s.muted}>
          Report ID · {r.id}
        </Text>
      </View>
      <Text style={s.heading}>Location</Text>
      <Text style={s.body}>{r.address}</Text>
      <Text selectable style={s.muted}>
        {coords(r)}
      </Text>
      <LocationMap rows={[]} point={r} height={200} />
      {r.count > 0 && (
        <>
          <Text style={s.heading}>Photos</Text>
          <Photo key={index} id={r.id} uid={uid} index={index} />
          {r.count > 1 && (
            <View style={s.row}>
              {Array.from({ length: r.count }, (_, i) => (
                <Pressable key={i} onPress={() => select(i)} style={[s.btn, i === index && s.nav]}>
                  <Text style={[s.body, i === index && s.white]}>Photo {i + 1}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </>
      )}
    </View>
  );
}
