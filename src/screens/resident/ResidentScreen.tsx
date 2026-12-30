import { SupportLinks } from '../../components/SupportCenter';
import { Notifications, UnreadBadge, useInbox } from '../../components/Notifications';
import { ProfilePanel } from './ProfilePanel';
import { CommunityMap } from './CommunityMap';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  BackHandler,
  Image,
  Keyboard,
  Pressable,
  ScrollView,
  StatusBar,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ResidentProfile } from '../../services/residentAuth';
import {
  blank,
  newReportId,
  sendReport,
  useMyReports,
  type Draft,
  type MyReport,
  type Point,
} from '../../services/residentReports';
import { ActionRow, border, Icon, ink, s, sky } from '../admin/ui';
import { Art } from './Art';
import { LocationMap, LocationSearch, Legend, coords } from './LocationMap';
import { ReportForm } from './ReportForm';
import { MyReports, ReportDetails } from './MyReports';

const titles = {
  home: 'Home',
  map: 'Community Map',
  form: 'Report a Problem',
  list: 'My Reports',
  profile: 'My Profile',
  detail: 'Report Details',
  success: 'Report a Problem',
  menu: 'Menu',
  updates: 'Notifications',
};
type Page = keyof typeof titles;
const tabs = [
  ['home', 'home', 'Home'],
  ['form', 'create', 'Reports'],
  ['map', 'map', 'Map'],
  ['profile', 'profile', 'My Profile'],
] as const;
type Props = { profile: ResidentProfile; busy: boolean; onSignOut: () => void };
export default function ResidentScreen({ profile, busy, onSignOut }: Props) {
  const { uid } = profile;
  const [ticket, setTicket] = useState('');
  const inbox = useInbox(uid, 'resident');
  const { rows, notice, reload } = useMyReports(uid);
  const [page, show] = useState<Page>('home');
  const [from, returnTo] = useState<Page>('home');
  const [selected, select] = useState('');
  const [focus, setFocus] = useState<{ point: Point; address: string } | null>(null);
  const [savedId, selectSaved] = useState('');
  const [mapOrigin, origin] = useState<'home' | 'list'>('home');
  const [draft, update] = useState<Draft>(blank);
  const [step, change] = useState(0);
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const submission = useRef('');
  const { top, bottom } = useSafeAreaInsets();
  const item = rows.find((r) => r.id === selected);
  function navigate(target: Page) {
    if (lock.current || busy || target === page) return;
    Keyboard.dismiss();
    if (target === 'map' && page !== 'detail') origin(page === 'list' ? 'list' : 'home');
    const apply = () => {
      if (target === 'form') {
        change(0);
        submission.current = '';
        update({
          ...blank,
          point: focus?.point ?? null,
          address: focus?.address.slice(0, 40) ?? '',
        });
      } else if (page === 'form') update(blank);
      show(target);
    };
    if (page === 'form' && (draft.point || draft.address || step))
      Alert.alert('Discard this draft?', 'Your unsent changes will be lost.', [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: apply },
      ]);
    else apply();
  }
  function back() {
    if (lock.current) return;
    if (page === 'form' && step > 0) change(step - 1);
    else navigate(page === 'map' ? mapOrigin : page === 'detail' ? from : 'home');
  }
  useEffect(() => {
    const handler = BackHandler.addEventListener('hardwareBackPress', () => {
      if (page === 'home') return false;
      back();
      return true;
    });
    return () => handler.remove();
  });
  function open(r: MyReport) {
    returnTo(page);
    select(r.id);
    navigate('detail');
  }
  async function next() {
    if (lock.current) return;
    Keyboard.dismiss();
    if (step < 3) {
      change(step + 1);
      return;
    }
    lock.current = true;
    setSaving(true);
    try {
      if (!submission.current) submission.current = newReportId();
      await sendReport(uid, submission.current, draft);
      select(submission.current);
      update(blank);
      setFocus(null);
      show('success');
    } catch (e) {
      Alert.alert(
        'Submission not confirmed',
        e instanceof Error ? e.message : 'Check My Reports before retrying.',
      );
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }
  const listProps = { rows, uid, notice, reload, open };
  const home = page === 'home';
  const active =
    page === 'detail' && from === 'map'
      ? 'map'
      : page === 'detail' || page === 'list' || page === 'success'
        ? 'form'
        : page;
  return (
    <View style={s.page}>
      <StatusBar barStyle="light-content" />
      <View
        style={{
          backgroundColor: ink,
          paddingTop: top + 10,
          paddingBottom: 13,
          paddingHorizontal: 16,
          gap: 15,
          borderBottomLeftRadius: 16,
          borderBottomRightRadius: 16,
        }}
      >
        {home || page === 'map' ? (
          <>
            <View style={[s.row, { minHeight: 70 }]}>
              <Pressable
                accessibilityLabel="Open menu"
                style={s.icon}
                onPress={() => navigate('menu')}
              >
                <Icon name="menu" size={30} color={sky} />
              </Pressable>
              <Image
                source={require('../../../assets/images/USTP_VILLA_LOGO.jpg')}
                style={{ width: 60, height: 60, borderRadius: 14 }}
              />
              <Text style={[s.white, s.flex, { fontWeight: '600', fontSize: 17, lineHeight: 21 }]}>
                Flood Prone Area &amp; Drainage Mapping System
              </Text>
              <Pressable
                accessibilityLabel={inbox.unread.length + ' unread notifications'}
                style={s.icon}
                onPress={() => navigate('updates')}
              >
                <Art name="bell" size={25} height={29} />
                <UnreadBadge count={inbox.unread.length} />
              </Pressable>
            </View>
            {home && (
              <LocationSearch
                dark
                rows={rows}
                onSelect={(point, address) => {
                  selectSaved('');
                  setFocus({ point, address });
                }}
              />
            )}
          </>
        ) : (
          <View style={[s.row, { minHeight: 49 }]}>
            <Pressable accessibilityLabel="Back" disabled={saving} style={s.icon} onPress={back}>
              <Art name="back" size={14} height={23} />
            </Pressable>
            <Text style={[s.flex, s.white, s.title, { textAlign: 'center', color: 'white' }]}>
              {titles[page]}
            </Text>
            <View style={s.icon} />
          </View>
        )}
      </View>
      <ScrollView
        key={page + step}
        style={s.flex}
        contentContainerStyle={{ gap: 20, padding: 15, paddingBottom: 26 }}
        keyboardShouldPersistTaps="handled"
        overScrollMode="never"
        bounces={false}
      >
        {home && (
          <>
            <View
              style={[
                s.card,
                {
                  paddingHorizontal: 8,
                  paddingVertical: 13,
                  gap: 17,
                  borderRadius: 19,
                  elevation: 2,
                },
              ]}
            >
              <LocationMap
                key={focus ? coords(focus.point) : 'start'}
                rows={rows}
                open={open}
                point={focus?.point ?? null}
                choose={(point) => {
                  selectSaved('');
                  setFocus({ point, address: '' });
                }}
              />
              {focus && (
                <View style={s.row}>
                  <Text style={[s.flex, s.muted]}>{focus.address || coords(focus.point)}</Text>
                  <Pressable hitSlop={8} onPress={() => setFocus(null)}>
                    <Text style={s.link}>Clear pin</Text>
                  </Pressable>
                </View>
              )}
              <View style={s.line} />
              <Legend rows={rows} />
              <Pressable
                style={[s.row, s.center, { minHeight: 38 }]}
                onPress={() => navigate('map')}
              >
                <Icon name="map" color="#0866ED" size={19} />
                <Text style={s.link}>Open Community Map →</Text>
              </Pressable>
              <View style={[s.row, { marginHorizontal: 4 }]}>
                {(['form', 'list'] as const).map((target) => {
                  const create = target === 'form';
                  return (
                    <Pressable
                      key={target}
                      onPress={() => navigate(target)}
                      style={[
                        s.btn,
                        { minHeight: 64, paddingHorizontal: 6, paddingVertical: 7 },
                        create && s.nav,
                      ]}
                    >
                      <Art name={create ? 'camera' : 'list'} size={create ? 23 : 17} height={21} />
                      <View style={s.flex}>
                        <Text
                          style={[
                            { color: ink, fontWeight: '700', fontSize: 13 },
                            create && s.white,
                          ]}
                        >
                          {titles[target]}
                        </Text>
                        <Text style={[{ color: ink, fontSize: 11 }, create && s.white]}>
                          {create ? 'Submit a new report' : 'View the reports you have submitted'}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <MyReports {...listProps} all={() => navigate('list')} />
          </>
        )}
        {page === 'map' && (
          <CommunityMap
            {...listProps}
            focus={focus}
            setFocus={setFocus}
            savedId={savedId}
            selectSaved={selectSaved}
            back={back}
            backLabel={mapOrigin === 'list' ? 'My Reports' : 'Home'}
            create={() => navigate('form')}
          />
        )}
        {page === 'menu' && (
          <ActionRow
            icon="notifications"
            title="Notifications"
            onPress={() => navigate('updates')}
          />
        )}
        {page === 'menu' && (
          <ActionRow icon="assignment" title="My Reports" onPress={() => navigate('list')} />
        )}
        {page === 'menu' &&
          tabs.map(([target, , label]) => (
            <ActionRow
              key={target}
              icon={
                target === 'home'
                  ? 'home'
                  : target === 'form'
                    ? 'add_circle'
                    : target === 'map'
                      ? 'map'
                      : 'person'
              }
              title={target === 'form' ? titles.form : label}
              onPress={() => navigate(target)}
            />
          ))}
        {page === 'menu' && <SupportLinks uid={profile.uid} />}
        {page === 'form' && (
          <ReportForm
            step={step}
            rows={rows}
            draft={draft}
            saving={saving}
            back={back}
            next={() => void next()}
            patch={(fields) => {
              submission.current = '';
              update((prev) => ({ ...prev, ...fields }));
            }}
          />
        )}
        {page === 'success' && (
          <View style={[s.center, { gap: 18, paddingTop: 24 }]}>
            <Art name="success" size={200} />
            <Text style={s.title}>Report Submitted!</Text>
            <Text style={[s.body, { textAlign: 'center' }]}>
              Thank you for helping our community. Your report is pending administrator review.
            </Text>
            <Text selectable style={s.muted}>
              Report ID · {selected}
            </Text>
            <Pressable
              style={[s.field, s.center, s.nav, { width: '100%', minHeight: 48 }]}
              onPress={() => navigate('list')}
            >
              <Text style={[s.heading, s.white]}>View My Reports</Text>
            </Pressable>
            <Pressable
              style={[s.field, s.center, { width: '100%', minHeight: 48 }]}
              onPress={() => navigate('home')}
            >
              <Text style={s.heading}>Back to Home</Text>
            </Pressable>
          </View>
        )}
        {page === 'list' && (
          <ActionRow title="View on Community Map" icon="map" onPress={() => navigate('map')} />
        )}
        {page === 'list' && <MyReports {...listProps} />}
        {page === 'updates' && (
          <>
            {' '}
            {!!ticket && (
              <SupportLinks uid={profile.uid} target={ticket} dismiss={() => setTicket('')} />
            )}
            <Notifications
              inbox={inbox}
              detail={(item) =>
                item.kind === 'support_reply'
                  ? 'View the administrator’s reply.'
                  : item.kind === 'approved'
                    ? 'You can now submit and track community reports.'
                    : (rows.find((row) => row.id === item.target)?.title ?? 'Report ' + item.target)
              }
              open={(item) => {
                if (item.kind === 'support_reply') {
                  setTicket(item.target);
                  return;
                }
                if (item.kind === 'approved') {
                  navigate('profile');
                  return;
                }
                const row = rows.find((r) => r.id === item.target);
                if (row) open(row);
                else
                  Alert.alert(
                    'Report unavailable',
                    notice || 'Check My Reports for the latest information.',
                  );
              }}
            />
          </>
        )}
        {page === 'detail' &&
          (item ? (
            <ReportDetails item={item} uid={uid} />
          ) : (
            <Text style={s.body}>{notice || 'This report is unavailable.'}</Text>
          ))}
        {page === 'profile' && (
          <ProfilePanel
            profile={profile}
            busy={busy}
            onSignOut={onSignOut}
            reports={() => navigate('list')}
          />
        )}
      </ScrollView>
      <View
        style={{
          flexDirection: 'row',
          backgroundColor: sky,
          borderTopWidth: 1,
          borderColor: border,
          paddingBottom: bottom,
        }}
      >
        {tabs.map(([target, name, label]) => (
          <Pressable
            key={target}
            accessibilityRole="tab"
            accessibilityState={{ selected: active === target }}
            disabled={saving}
            onPress={() => navigate(target)}
            style={[s.center, s.flex, { minHeight: 64, paddingTop: 6, gap: 3 }]}
          >
            {name === 'map' ? <Icon name="map" size={25} /> : <Art name={name} size={25} />}
            <Text
              style={{ color: ink, fontSize: 12, fontWeight: active === target ? '700' : '400' }}
            >
              {label}
            </Text>
            <View
              style={{
                width: 38,
                height: 2,
                backgroundColor: active === target ? ink : 'transparent',
              }}
            />
          </Pressable>
        ))}
      </View>
    </View>
  );
}
