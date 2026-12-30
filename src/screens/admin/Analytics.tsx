import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import type { Report } from '../../services/adminReview';
import { ActionRow, Badge, blue, dateText, Icon, ink, labels, s, sky } from './ui';

const colors = {
  pending: '#D67B09',
  in_progress: '#2D5D92',
  resolved: '#169C50',
  rejected: '#CC2728',
};
const statuses = Object.keys(colors) as Report['status'][];
type Props = { reports: Report[]; select: (r: Report) => void };

function mapped(r: Report) {
  return (
    Number.isFinite(r.lat) &&
    Number.isFinite(r.lng) &&
    Math.abs(r.lat) <= 85.0511 &&
    Math.abs(r.lng) <= 180
  );
}
export function ReportRow({ item, select }: { item: Report; select?: () => void }) {
  return (
    <Pressable
      onPress={select}
      disabled={!select}
      style={[s.card, s.row]}
      accessibilityRole={select ? 'button' : undefined}
    >
      <View
        style={[s.icon, { backgroundColor: '#D3E4F1', borderRadius: 7, alignSelf: 'flex-start' }]}
      >
        <Icon name="assignment" />
      </View>
      <View style={[s.flex, { gap: 6 }]}>
        <Text style={s.heading}>{item.problem}</Text>
        <Text style={s.muted}>
          {mapped(item)
            ? 'Coordinates: ' + item.lat.toFixed(6) + ', ' + item.lng.toFixed(6)
            : 'Location unavailable'}
        </Text>
        <Text style={s.muted}>{dateText(item.created)}</Text>
        <Badge status={item.status} />
        {!!select && <Text style={s.link}>View Report Details →</Text>}
      </View>
      {!!select && <Icon name="chevron_right" size={19} />}
    </Pressable>
  );
}

function location(lat: number, lng: number) {
  return {
    x: (lng + 180) / 360,
    y: (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2,
  };
}
const tagoloan = location(8.5391, 124.7538);
const tileHeaders = {
  'User-Agent': 'BahaSumbongMobile/1.0 (https://github.com/Dante26-ocean/baha-sumbong-mobile)',
};
export function ReportMap({ reports, select, expand }: { expand?: () => void } & Props) {
  const points = reports.filter(mapped);
  const [zoom, setZoom] = useState(12);
  const [center, move] = useState(tagoloan);
  const [size, resize] = useState({ width: 0, height: 0 });
  const [failed, setFailed] = useState(false);
  const n = 2 ** zoom;
  const pixels = n * 256;
  const left = center.x * pixels - size.width / 2;
  const top = center.y * pixels - size.height / 2;
  const tiles = [];
  const pan = (x: number, y: number) =>
    move({
      x: Math.max(0, Math.min(1, center.x + (x * 135) / pixels)),
      y: Math.max(0, Math.min(1, center.y + (y * 135) / pixels)),
    });
  if (size.width > 0) {
    for (
      let x = Math.max(0, Math.floor(left / 256));
      x < Math.min(n, Math.ceil((left + size.width) / 256));
      x++
    ) {
      for (
        let y = Math.max(0, Math.floor(top / 256));
        y < Math.min(n, Math.ceil((top + size.height) / 256));
        y++
      ) {
        const uri = 'https://tile.openstreetmap.org/' + zoom + '/' + x + '/' + y + '.png';
        tiles.push(
          <Image
            key={uri}
            cachePolicy="disk"
            source={{ uri, headers: tileHeaders }}
            onError={() => setFailed(true)}
            style={{
              position: 'absolute',
              left: x * 256 - left,
              top: y * 256 - top,
              width: 256,
              height: 256,
            }}
          />,
        );
      }
    }
  }
  return (
    <View style={s.stack}>
      <View
        style={{
          height: expand ? 220 : 360,
          borderRadius: 10,
          overflow: 'hidden',
          borderWidth: 2,
          borderColor: blue,
          backgroundColor: '#cee2ee',
        }}
      >
        <View style={s.flex} onLayout={(event) => resize(event.nativeEvent.layout)}>
          {tiles}
          {points.map((r) => {
            const point = location(r.lat, r.lng);
            const x = point.x * pixels - left,
              y = point.y * pixels - top;
            if (x < 0 || x > size.width || y < 0 || y > size.height) return null;
            return (
              <Pressable
                key={r.id}
                onPress={() => select(r)}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={r.problem + ', ' + labels[r.status]}
                style={{
                  position: 'absolute',
                  left: x - 10,
                  top: y - 10,
                  width: 21,
                  height: 21,
                  borderRadius: 12,
                  borderWidth: 2,
                  borderColor: 'white',
                  backgroundColor: colors[r.status],
                }}
              />
            );
          })}
          <View
            style={{
              position: 'absolute',
              top: 9,
              left: 9,
              backgroundColor: 'white',
              borderRadius: 6,
            }}
          >
            {[1, -1].map((d) => (
              <Pressable
                accessibilityLabel={d > 0 ? 'Zoom in' : 'Zoom out'}
                style={s.icon}
                key={d}
                onPress={() => {
                  setFailed(false);
                  setZoom((z) => Math.max(4, Math.min(18, z + d)));
                }}
              >
                <Icon name={d > 0 ? 'add' : 'remove'} />
              </Pressable>
            ))}
          </View>
          <Pressable
            accessibilityLabel={expand ? 'Expand map' : 'Center map'}
            style={[
              s.icon,
              { position: 'absolute', right: 9, top: 9, backgroundColor: sky, borderRadius: 6 },
            ]}
            onPress={
              expand ??
              (() => {
                move(tagoloan);
                setZoom(12);
                setFailed(false);
              })
            }
          >
            <Icon name={expand ? 'open_in_full' : 'my_location'} color={blue} />
          </Pressable>
          <Text
            style={{
              position: 'absolute',
              right: 0,
              bottom: 0,
              backgroundColor: '#FFFFFFEB',
              color: ink,
              padding: 4,
              fontSize: 12,
            }}
            accessibilityRole="link"
            onPress={() =>
              void Linking.openURL('https://www.openstreetmap.org/copyright').catch(() => {})
            }
          >
            © OpenStreetMap contributors
          </Text>
        </View>
      </View>
      {failed && (
        <Text style={s.muted}>
          Some map tiles are unavailable. Report details are still listed.
        </Text>
      )}
      {!expand && (
        <View style={[s.row, s.center]}>
          {(['arrow_back', 'arrow_upward', 'arrow_downward', 'arrow_forward'] as const).map(
            (icon, i) => (
              <Pressable
                key={icon}
                accessibilityLabel={['West', 'North', 'South', 'East'][i]}
                style={s.btn}
                onPress={() => pan([-1, 0, 0, 1][i], [0, -1, 1, 0][i])}
              >
                <Icon name={icon} />
              </Pressable>
            ),
          )}
        </View>
      )}
      <View style={s.row}>
        <Text style={[s.muted, s.flex]}>{points.length} mapped reports</Text>
        {!!expand && (
          <Text style={s.link} onPress={expand}>
            View on map →
          </Text>
        )}
      </View>
      <View style={[s.row, { justifyContent: 'center', flexWrap: 'wrap' }]}>
        {statuses.map((k) => (
          <Text key={k} style={s.muted}>
            <Text style={{ color: colors[k] }}>● </Text>
            {labels[k]}
          </Text>
        ))}
      </View>
    </View>
  );
}

// Clip a rotating half disc to draw up to 180 degrees, then rotate that arc into place.
function Arc({ angle, start, color }: { angle: number; start: number; color: string }) {
  return (
    <View
      style={{
        position: 'absolute',
        width: 140,
        height: 140,
        transform: [{ rotate: start + 'deg' }],
      }}
    >
      <View style={{ marginLeft: 70, width: 70, height: 140, overflow: 'hidden' }}>
        <View
          style={{
            width: 140,
            height: 140,
            marginLeft: -70,
            transform: [{ rotate: angle + 'deg' }],
          }}
        >
          <View
            style={{
              width: 70,
              height: 140,
              backgroundColor: color,
              borderTopLeftRadius: 70,
              borderBottomLeftRadius: 70,
            }}
          />
        </View>
      </View>
    </View>
  );
}
function monthIndex(ms: number) {
  const local = new Date(ms + 28800000);
  return local.getUTCFullYear() * 12 + local.getUTCMonth();
}
function Analytics({ reports }: { reports: Report[] }) {
  const total = reports.length;
  const counts = statuses.map((k) => reports.filter((r) => r.status === k).length);
  const current = monthIndex(new Date().getTime());
  const months = Array.from({ length: 6 }, (_, i) => {
    const m = current - 5 + i;
    const label =
      'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[m % 12] +
      ' ' +
      String(Math.floor(m / 12)).slice(-2);
    return {
      label,
      count: reports.filter((r) => r.created > 0 && monthIndex(r.created) === m).length,
    };
  });
  const max = Math.max(1, ...months.map((m) => m.count));
  const types = new Map<string, number>();
  reports.forEach((r) => types.set(r.problem, (types.get(r.problem) ?? 0) + 1));
  const ranked = [...types.entries()].sort((a, b) => b[1] - a[1]);
  return (
    <>
      <View style={s.card}>
        <View style={s.row}>
          <Icon name="donut_large" />
          <Text style={s.heading}>Report Status Distribution</Text>
        </View>
        <View
          style={[
            s.center,
            {
              alignSelf: 'center',
              height: 140,
              width: 140,
              borderRadius: 70,
              backgroundColor: '#CFDEEB',
              marginVertical: 18,
            },
          ]}
        >
          {statuses.map((key, i) => {
            const start =
              (360 * counts.slice(0, i).reduce((a, b) => a + b, 0)) / Math.max(1, total);
            const angle = (360 * counts[i]) / Math.max(1, total);
            return (
              counts[i] > 0 && (
                <View key={key} style={{ position: 'absolute', width: 140, height: 140 }}>
                  <Arc angle={Math.min(180, angle)} start={start} color={colors[key]} />
                  {angle > 180 && (
                    <Arc angle={angle - 180} start={start + 180} color={colors[key]} />
                  )}
                </View>
              )
            );
          })}
          <View
            style={[s.center, { width: 102, height: 102, backgroundColor: sky, borderRadius: 51 }]}
          >
            <Text style={[s.title, { fontSize: 26 }]}>{total}</Text>
            <Text style={s.muted}>Total Reports</Text>
          </View>
        </View>
        {statuses.map((k, i) => (
          <View
            key={k}
            style={[
              s.row,
              { borderBottomWidth: i === 3 ? 0 : 1, borderColor: '#C5D4E0', paddingBottom: 6 },
            ]}
          >
            <Text style={{ color: colors[k] }}>●</Text>
            <View style={s.flex}>
              <Text style={s.body}>{labels[k]}</Text>
              <Text style={s.muted}>{(total ? (counts[i] * 100) / total : 0).toFixed(1)}%</Text>
            </View>
            <Text style={s.heading}>{counts[i]}</Text>
          </View>
        ))}
      </View>
      <View style={s.card}>
        <View style={s.row}>
          <Icon name="bar_chart" />
          <Text style={[s.heading, s.flex]}>Monthly Report Submissions</Text>
        </View>
        <Text style={s.muted}>Reports submitted during the last six calendar months.</Text>
        <View style={[s.row, { height: 165, alignItems: 'flex-end', gap: 3 }]}>
          {months.map((m) => (
            <View style={[s.flex, { alignItems: 'center', gap: 4 }]} key={m.label}>
              <Text style={s.body}>{m.count}</Text>
              <View
                style={{
                  width: '62%',
                  height: Math.max(1, (m.count * 108) / max),
                  backgroundColor: m.count ? '#2D5D92' : '#99AEC2',
                  borderTopLeftRadius: 4,
                  borderTopRightRadius: 4,
                }}
              />
              <Text numberOfLines={1} adjustsFontSizeToFit style={[s.muted, { fontSize: 10 }]}>
                {m.label}
              </Text>
            </View>
          ))}
        </View>
        <View style={s.line} />
        <View style={s.row}>
          <Text style={[s.body, s.flex]}>Reports in this period</Text>
          <Text style={s.heading}>{months.reduce((sum, m) => sum + m.count, 0)}</Text>
        </View>
      </View>
      <View style={s.card}>
        <View style={s.row}>
          <Icon name="analytics" />
          <Text style={[s.heading, s.flex]}>Most Common Reported Problem Types</Text>
        </View>
        {!total && <Text style={s.muted}>No reports yet.</Text>}
        {ranked.slice(0, 5).map(([type, count]) => (
          <View key={type} style={{ gap: 6 }}>
            <View style={s.row}>
              <Text style={[s.body, s.flex]}>{type}</Text>
              <Text style={s.heading}>{count}</Text>
            </View>
            <View style={{ backgroundColor: '#D3E1ED', borderRadius: 6 }}>
              <View
                style={{
                  height: 13,
                  width: ((100 * count) / ranked[0][1] + '%') as `${number}%`,
                  backgroundColor: '#2D5D92',
                  borderRadius: 6,
                }}
              />
            </View>
          </View>
        ))}
      </View>
    </>
  );
}
export function Dashboard({
  reports,
  select,
  expand,
  all,
  review,
  state,
  pending,
}: Props & {
  expand: () => void;
  all: () => void;
  review: () => void;
  state: string;
  pending: number;
}) {
  return (
    <>
      <Text style={[s.title, { fontSize: 18 }]}>Community Report Analytics</Text>
      <Text style={s.body}>Administrator Dashboard</Text>
      <ActionRow
        icon="verified_user"
        title={'Verification Requests (' + pending + ' pending)'}
        onPress={review}
      />
      {state ? (
        <Text style={s.muted}>{state}</Text>
      ) : (
        <>
          <ReportMap reports={reports} select={select} expand={expand} />
          <Text style={[s.muted, { alignSelf: 'flex-end' }]}>
            <Text style={{ color: '#149C50' }}>● </Text>Real-time
          </Text>
          <Analytics reports={reports} />
          <View style={s.card}>
            <View style={s.row}>
              <Icon name="assignment" />
              <Text style={[s.heading, s.flex]}>Recent Reports</Text>
              <Text onPress={all} style={s.link}>
                View All →
              </Text>
            </View>
            {!reports.length && <Text style={s.muted}>No reports yet.</Text>}
            {reports.slice(0, 5).map((r) => (
              <ReportRow key={r.id} item={r} select={() => select(r)} />
            ))}
          </View>
        </>
      )}
    </>
  );
}
