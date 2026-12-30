import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { type MyReport, type Point } from '../../services/residentReports';
import { Back, Badge, blue, dateText, Icon, s } from '../admin/ui';
import { LocationMap, Legend, coords, LocationSearch } from './LocationMap';

type Pin = { point: Point; address: string } | null;
type Props = {
  rows: MyReport[];
  notice: string;
  reload: () => void;
  savedId: string;
  selectSaved: (id: string) => void;
  focus: Pin;
  setFocus: (pin: Pin) => void;
  backLabel: string;
  back: () => void;
  create: () => void;
  open: (report: MyReport) => void;
};
export function CommunityMap({
  rows,
  notice,
  reload,
  savedId,
  selectSaved,
  focus,
  setFocus,
  backLabel,
  back,
  create,
  open,
}: Props) {
  const [revision, reset] = useState(0);
  const mapped = rows.filter(
    (r) =>
      Number.isFinite(r.lat) &&
      Number.isFinite(r.lng) &&
      Math.abs(r.lat) <= 85 &&
      Math.abs(r.lng) <= 180,
  );
  const index = mapped.findIndex((r) => r.id === savedId);
  const selected = mapped[index];
  function choose(point: Point, address = '') {
    selectSaved('');
    setFocus({ point, address });
  }
  function saveSelection(r: MyReport) {
    selectSaved(r.id);
    reset((v) => v + 1);
  }
  function clear() {
    selectSaved('');
    setFocus(null);
    reset((v) => v + 1);
  }
  return (
    <View style={{ gap: 14 }}>
      <Back label={backLabel} go={back} />
      <Text style={s.title}>Community Flood &amp; Drainage Map</Text>
      <Text style={s.body}>
        Explore Tagoloan, Misamis Oriental. Tap a colored marker to see your report or tap an empty
        spot to place a new pin.
      </Text>
      <LocationSearch
        key={revision}
        rows={mapped}
        onSelect={(point, address) => {
          choose(point, address);
          reset((v) => v + 1);
        }}
      />
      <LocationMap
        key={revision}
        rows={mapped}
        height={310}
        point={focus?.point ?? null}
        centerOn={selected}
        open={saveSelection}
        selectedId={selected?.id}
        choose={(p) => choose(p)}
      />
      <Legend rows={mapped} />
      <View style={s.row}>
        <Text style={[s.heading, s.flex]}>My Saved Report Locations</Text>
        <Pressable onPress={clear} hitSlop={6} style={[s.row, { minHeight: 38, gap: 4 }]}>
          <Icon name="my_location" color={blue} size={17} />
          <Text style={s.link}>Reset map</Text>
        </Pressable>
      </View>
      {!!notice && (
        <Pressable onPress={reload}>
          <Text style={s.muted}>{notice} · Retry</Text>
        </Pressable>
      )}
      <Text style={s.body}>Reports with coordinates · {mapped.length}</Text>
      {mapped.length > 0 && (
        <View style={[s.card, { borderRadius: 16 }]}>
          <Text style={s.heading}>Selected Saved Report</Text>
          {selected ? (
            <View style={s.stack}>
              <View style={s.row}>
                <Text style={[s.heading, s.flex]}>{selected.title}</Text>
                <Badge status={selected.status} />
              </View>
              <Text style={s.body}>
                {selected.problem}
                {selected.address ? ' · ' + selected.address : ''}
              </Text>
              <Text selectable style={s.muted}>
                {coords(selected)}
              </Text>
              <Text style={s.muted}>{dateText(selected.created)}</Text>
              <Text style={s.muted} selectable>
                Report ID · {selected.id}
              </Text>
              <Pressable
                onPress={() => open(selected)}
                style={[s.row, s.center, { minHeight: 44 }]}
              >
                <Text style={s.link}>View Report Details</Text>
                <Icon name="chevron_right" color={blue} size={18} />
              </Pressable>
            </View>
          ) : (
            <Text style={s.muted}>
              Tap a marker or browse your reports, including ones that share a location.
            </Text>
          )}
          <View style={s.row}>
            {selected && mapped.length > 1 && (
              <Pressable
                style={s.btn}
                onPress={() => saveSelection(mapped[(index + mapped.length - 1) % mapped.length])}
              >
                <Text style={s.body}>Previous</Text>
              </Pressable>
            )}
            {selected && (
              <Text style={s.muted}>
                {index + 1} of {mapped.length}
              </Text>
            )}
            {(!selected || mapped.length > 1) && (
              <Pressable
                style={s.btn}
                onPress={() => saveSelection(mapped[(index + 1) % mapped.length])}
              >
                <Text style={s.body}>{selected ? 'Next' : 'Show latest report'}</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
      <View style={[s.card, { borderRadius: 16 }]}>
        <View style={s.row}>
          <Icon name="location_on" color={blue} />
          <Text style={[s.heading, s.flex]}>Selected New Report Location</Text>
        </View>
        {focus ? (
          <>
            {!!focus.address && <Text style={s.body}>{focus.address}</Text>}
            <Text selectable style={s.body}>
              {coords(focus.point)}
            </Text>
            <View style={s.row}>
              <Pressable style={s.btn} onPress={() => setFocus(null)}>
                <Text style={s.body}>Clear pin</Text>
              </Pressable>
              <Pressable style={[s.btn, s.nav, { flex: 2 }]} onPress={create}>
                <Text style={[s.body, s.white]}>Report a Problem</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <Text style={s.muted}>Tap the map to place a blue pin for a new report.</Text>
        )}
      </View>
    </View>
  );
}
