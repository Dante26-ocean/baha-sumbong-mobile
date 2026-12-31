import { SupportLinks } from '../../components/SupportCenter';
import { Notifications, UnreadBadge, useInbox } from '../../components/Notifications';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  nextStatus,
  manageReport,
  reviewAction,
  useAdminData,
  type Action,
  type Report,
  type Review,
} from '../../services/adminReview';
import { ActionRow, Back, Badge, blue, dateText, Icon, ink, labels, s, sky } from './ui';
import { ReportList, ReportManagement, initialFilters } from './ReportManagement';
import ReviewDetails from './ReviewDetails';
import { Dashboard, ReportMap, ReportRow } from './Analytics';

const tabs = [
  ['Home', 'home'],
  ['Reports', 'assignment'],
  ['Map', 'map'],
  ['My profile', 'person'],
] as const;
type Tab = (typeof tabs)[number][0];
type Page = Tab | 'Notifications' | 'Verification Requests' | 'User Details' | 'Report Details';
const filters = ['all', 'pending', 'approved', 'rejected'] as const;
type Props = {
  profile: { uid: string; email: string; displayName: string };
  busy: boolean;
  onSignOut: () => void;
};
export default function AdminScreen({ profile, busy, onSignOut }: Props) {
  const [ticket, setTicket] = useState('');
  const inbox = useInbox(profile.uid, 'admin');
  const [viaInbox, setViaInbox] = useState(false);
  const insets = useSafeAreaInsets();
  const [revision, refresh] = useState(0);
  const { residentNames, requests, reports, reviewState, reportState } = useAdminData(
    profile.uid,
    revision,
  );
  const [page, setPage] = useState<Page>('Home');
  const [source, setSource] = useState<Tab | 'Notifications'>('Home');
  const [drawer, menu] = useState(false);
  const [search, searchFor] = useState('');
  const [filter, setFilter] = useState<(typeof filters)[number]>('pending');
  const [archived, archive] = useState(false);
  const [overview, expand] = useState(false);
  const [selection, pick] = useState('');
  const [filtersForReports, changeFilters] = useState(initialFilters);
  const [reportId, choose] = useState('');
  const [saving, save] = useState(false);
  const lock = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const pending = requests.filter((r) => !r.archived && r.status === 'pending').length;
  const count = requests.filter((r) => r.archived).length;
  const query = search.toLowerCase().trim();
  const visible = requests.filter(
    (r) =>
      r.archived === archived &&
      (filter === 'all' || r.status === filter) &&
      [r.name, r.email, r.residentId].some((value) => value.toLowerCase().includes(query)),
  );
  const selected = requests.find((r) => r.certificateId === selection);
  const report = reports.find((r) => r.id === reportId);
  const back: Page =
    page === 'User Details'
      ? viaInbox
        ? 'Notifications'
        : 'Verification Requests'
      : page === 'Report Details'
        ? source
        : 'Home';
  useEffect(() => {
    const handler = BackHandler.addEventListener('hardwareBackPress', () => {
      if (saving) return true;
      if (page === 'Home') return false;
      setPage(back);
      return true;
    });
    return () => handler.remove();
  }, [page, back, saving]);

  function go(next: Page) {
    if (saving) return;
    menu(false);
    setPage(next);
  }
  function queue() {
    searchFor('');
    archive(false);
    setFilter('pending');
    go('Verification Requests');
  }
  function openReport(r: Report) {
    choose(r.id);
    setSource(
      page === 'Notifications'
        ? 'Notifications'
        : page === 'Map'
          ? 'Map'
          : page === 'Reports'
            ? 'Reports'
            : 'Home',
    );
    go('Report Details');
  }
  function confirm(row: Review, action: Exclude<Action, 'preview'>) {
    const verb = { approve: 'Accept', reject: 'Decline', archive: 'Archive', restore: 'Restore' }[
      action
    ];
    const effect = {
      approve: 'This resident will be able to access the community.',
      reject: 'This resident can submit another certificate.',
      archive: 'This moves the request out of Active. The resident’s status will stay the same.',
      restore: 'This moves the request back to Active without changing its status.',
    }[action];
    Alert.alert(verb + ' request?', row.name + '\n' + effect, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: verb,
        style: action === 'reject' ? 'destructive' : 'default',
        onPress: async () => {
          if (lock.current || !mounted.current) return;
          lock.current = true;
          save(true);
          try {
            await reviewAction(profile.uid, row, action);
            if (mounted.current) {
              setPage('Verification Requests');
              Alert.alert(
                'Request ' +
                  {
                    approve: 'approved',
                    reject: 'declined',
                    archive: 'archived',
                    restore: 'restored',
                  }[action],
              );
            }
          } catch (e) {
            if (mounted.current) {
              Alert.alert(
                'Change unconfirmed',
                e instanceof Error ? e.message : 'Refresh before retrying.',
              );
              refresh((n) => n + 1);
            }
          } finally {
            lock.current = false;
            if (mounted.current) save(false);
          }
        },
      },
    ]);
  }
  function advance(row: Report, reason?: string) {
    const status = reason === undefined ? nextStatus(row) : 'rejected';
    if (!status || saving || reportState) return;
    Alert.alert(
      reason ? 'Reject this report?' : 'Mark as ' + labels[status] + '?',
      reason
        ? row.title + '\n\n' + reason
        : row.title + '\nThe resident will see this status in My Reports.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: async () => {
            if (lock.current || !mounted.current) return;
            lock.current = true;
            save(true);
            try {
              await manageReport(profile.uid, row, null, undefined, reason);
              if (mounted.current) Alert.alert('Status updated', labels[status]);
            } catch (e) {
              if (mounted.current) {
                refresh((x) => x + 1);
                Alert.alert(
                  'Update not confirmed',
                  e instanceof Error ? e.message : 'Check the current report before retrying.',
                );
              }
            } finally {
              lock.current = false;
              if (mounted.current) save(false);
            }
          },
        },
      ],
    );
  }
  const activeTab =
    page === 'Report Details'
      ? source
      : page === 'User Details' || page === 'Verification Requests'
        ? 'Home'
        : page;
  return (
    <View style={[s.page, { paddingBottom: insets.bottom }]}>
      <StatusBar barStyle="light-content" />
      {/* Keep the safe area and header on one surface, outside pull-to-refresh. */}
      <View
        style={[
          s.row,
          s.nav,
          {
            paddingHorizontal: 6,
            paddingTop: insets.top + 15,
            paddingBottom: 21,
            borderBottomLeftRadius: 16,
            borderBottomRightRadius: 16,
            gap: 5,
          },
        ]}
      >
        <Pressable
          style={s.icon}
          accessibilityLabel="Open menu"
          disabled={saving}
          onPress={() => menu(true)}
        >
          <Icon name="menu" color={sky} size={28} />
        </Pressable>
        <Image
          style={{ width: 48, height: 48, borderRadius: 11 }}
          source={require('../../../assets/images/USTP_VILLA_LOGO.jpg')}
        />
        <Text
          style={[
            s.flex,
            s.white,
            { fontSize: 14, fontWeight: '600', paddingLeft: 3, lineHeight: 18 },
          ]}
        >
          Flood Prone Area &amp; Drainage Mapping System
        </Text>
        <Pressable
          style={[s.icon, { marginRight: 3 }]}
          accessibilityRole="button"
          accessibilityLabel={inbox.unread.length + ' unread notifications'}
          onPress={() => go('Notifications')}
        >
          <Icon name="notifications" color={sky} size={28} />
          <UnreadBadge count={inbox.unread.length} />
        </Pressable>
      </View>
      <ScrollView
        key={page}
        style={s.flex}
        overScrollMode="never"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={
          <RefreshControl refreshing={false} onRefresh={() => refresh((n) => n + 1)} />
        }
      >
        <View style={{ padding: 11, paddingTop: 17, gap: 13 }}>
          {page === 'Notifications' && (
            <>
              <Back label="Home" go={() => go('Home')} />
              <Text style={s.title}>Notifications</Text>
              {!!ticket && (
                <SupportLinks
                  residentNames={residentNames}
                  uid={profile.uid}
                  admin
                  target={ticket}
                  dismiss={() => setTicket('')}
                />
              )}
              <Notifications
                inbox={inbox}
                detail={(item) =>
                  item.kind === 'support_request'
                    ? 'Open the resident’s question.'
                    : item.kind === 'report'
                      ? (reports.find((r) => r.id === item.target)?.title ??
                        'Report ' + item.target)
                      : (requests.find((r) => r.residentId === item.target)?.name ??
                        'Verification request')
                }
                open={(item) => {
                  if (item.kind === 'support_request') {
                    setTicket(item.target);
                    return;
                  }
                  if (item.kind === 'report') {
                    const row = reports.find((r) => r.id === item.target);
                    if (row) openReport(row);
                    else
                      Alert.alert('Report unavailable', reportState || 'Check Community Reports.');
                    return;
                  }
                  const row = requests.find((r) => r.residentId === item.target);
                  if (!row || row.submitted !== item.created) {
                    Alert.alert(
                      'This submission is no longer current.',
                      reviewState || 'Check Verification Requests for the latest submission.',
                    );
                    return;
                  }
                  setViaInbox(true);
                  pick(row.certificateId);
                  go('User Details');
                }}
              />
            </>
          )}
          {page === 'Home' && !!reviewState && <Text style={s.muted}>{reviewState}</Text>}
          {page === 'Home' && (
            <Dashboard
              reports={reports}
              select={openReport}
              expand={() => go('Map')}
              all={() => go('Reports')}
              review={queue}
              pending={pending}
              state={reportState}
            />
          )}
          {page === 'Home' && (
            <SupportLinks residentNames={residentNames} uid={profile.uid} admin />
          )}
          {page === 'Verification Requests' && (
            <>
              <Back label="Home" go={() => go('Home')} />
              <View style={[s.row, s.field, { paddingVertical: 2 }]}>
                <Icon name="search" />
                <TextInput
                  value={search}
                  onChangeText={searchFor}
                  placeholder="Search verification requests…"
                  placeholderTextColor="#566B81"
                  accessibilityLabel="Search verification requests"
                  autoCapitalize="none"
                  style={[s.flex, { height: 42, fontSize: 14, color: ink }]}
                />
              </View>
              <View style={[s.row, { flexWrap: 'wrap' }]}>
                {filters.map((f) => (
                  <Pressable
                    key={f}
                    onPress={() => setFilter(f)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: filter === f }}
                    style={[s.btn, { flexBasis: '45%', elevation: 2 }]}
                  >
                    <Text style={s.body}>{f === 'all' ? 'All' : labels[f]}</Text>
                    {filter === f && (
                      <View
                        style={{
                          position: 'absolute',
                          bottom: 0,
                          height: 3,
                          width: '85%',
                          backgroundColor: ink,
                          borderRadius: 2,
                        }}
                      />
                    )}
                  </Pressable>
                ))}
              </View>
              <View style={[s.row, { gap: 6 }]}>
                {[false, true].map((a) => (
                  <Pressable
                    accessibilityRole="tab"
                    accessibilityState={{ selected: archived === a }}
                    key={String(a)}
                    onPress={() => archive(a)}
                    style={[s.btn, archived === a && s.nav]}
                  >
                    <Icon
                      name={a ? 'archive' : 'folder'}
                      size={17}
                      color={archived === a ? sky : ink}
                    />
                    <Text style={[s.body, { fontSize: 12 }, archived === a && s.white]}>
                      {a
                        ? 'Archived (' + count + ')'
                        : 'Active (' + (requests.length - count) + ')'}
                    </Text>
                  </Pressable>
                ))}
                <Pressable
                  style={[s.field, s.icon]}
                  accessibilityLabel="Refresh"
                  onPress={() => refresh((n) => n + 1)}
                >
                  <Icon name="refresh" />
                </Pressable>
              </View>
              <Text style={s.muted}>
                {reviewState ||
                  visible.length + ' matching request' + (visible.length === 1 ? '' : 's')}
              </Text>
              <Pressable
                style={s.card}
                onPress={() => expand(!overview)}
                accessibilityRole="button"
                accessibilityState={{ expanded: overview }}
              >
                <View style={s.row}>
                  <Icon name="info" />
                  <Text style={[s.flex, s.body]}>Verification Request Overview</Text>
                  <Icon name={overview ? 'expand_less' : 'expand_more'} />
                </View>
                {overview &&
                  filters.slice(1).map(
                    (f) =>
                      f !== 'all' && (
                        <Text style={s.body} key={f}>
                          {labels[f]} ·{' '}
                          {requests.filter((r) => r.archived === archived && r.status === f).length}
                        </Text>
                      ),
                  )}
              </Pressable>
              {visible.map((row) => (
                <View key={row.certificateId} style={s.card}>
                  <Pressable
                    accessibilityRole="button"
                    style={s.row}
                    onPress={() => {
                      setViaInbox(false);
                      pick(row.certificateId);
                      go('User Details');
                    }}
                  >
                    <View
                      style={[
                        s.center,
                        {
                          width: 42,
                          height: 54,
                          alignSelf: 'flex-start',
                          backgroundColor: '#D1E1EC',
                          borderRadius: 8,
                        },
                      ]}
                    >
                      <Icon name="account_circle" size={35} />
                    </View>
                    <View style={[s.flex, { gap: 5 }]}>
                      <Text style={s.heading}>{row.name}</Text>
                      <Text style={s.body}>{row.email}</Text>
                      <Text style={[s.muted, { fontSize: 11 }]}>User ID: {row.residentId}</Text>
                      <Text style={s.muted}>{dateText(row.submitted)}</Text>
                      <Badge status={row.status} />
                    </View>
                    <Icon name="chevron_right" size={18} />
                  </Pressable>
                  <View style={s.line} />
                  <Pressable
                    disabled={saving}
                    style={[s.field, s.row, { alignSelf: 'flex-end' }]}
                    onPress={() => confirm(row, archived ? 'restore' : 'archive')}
                  >
                    <Icon name={archived ? 'unarchive' : 'archive'} size={18} />
                    <Text style={s.body}>{archived ? 'Restore' : 'Archive'} Request</Text>
                  </Pressable>
                </View>
              ))}
              {!reviewState && !visible.length && (
                <Text style={s.body}>No requests match these filters.</Text>
              )}
            </>
          )}
          {page === 'User Details' &&
            (selected ? (
              <ReviewDetails
                backLabel={viaInbox ? 'Notifications' : 'Verification Requests'}
                key={selection}
                item={selected}
                operator={profile.uid}
                saving={saving}
                go={() => go(viaInbox ? 'Notifications' : 'Verification Requests')}
                decide={(row, accept) => confirm(row, accept ? 'approve' : 'reject')}
              />
            ) : (
              <>
                <Back
                  label={viaInbox ? 'Notifications' : 'Verification Requests'}
                  go={() => go(viaInbox ? 'Notifications' : 'Verification Requests')}
                />
                <Text style={s.body}>
                  {reviewState || 'The submission changed. Open the latest request.'}
                </Text>
              </>
            ))}
          {(page === 'Map' || page === 'Reports') && (
            <>
              <Text style={s.title}>{page === 'Map' ? 'Community Map' : 'Community Reports'}</Text>
              {!!reportState && <Text style={s.muted}>{reportState}</Text>}
              {page === 'Map' && <ReportMap reports={reports} select={openReport} />}
              {page === 'Reports' ? (
                <ReportList
                  rows={reports}
                  filters={filtersForReports}
                  set={changeFilters}
                  select={openReport}
                />
              ) : (
                <>
                  {!reports.length && !reportState && <Text style={s.body}>No reports yet.</Text>}
                  {reports.map((r) => (
                    <ReportRow item={r} key={r.id} select={() => openReport(r)} />
                  ))}
                </>
              )}
            </>
          )}
          {page === 'Report Details' && (
            <>
              <Back label={source} go={() => go(source)} />
              <Text style={s.title}>Report Details</Text>
              {!!reportState && <Text style={s.muted}>{reportState}</Text>}
              {report ? (
                <ReportManagement
                  key={report.id}
                  uid={profile.uid}
                  item={report}
                  disabled={saving || !!reportState}
                  act={(reason) => advance(report, reason)}
                />
              ) : (
                <Text style={s.body}>Report unavailable.</Text>
              )}
            </>
          )}
          {page === 'My profile' && (
            <>
              <Text style={s.title}>My profile</Text>
              <View style={s.card}>
                <Text style={s.heading}>{profile.displayName}</Text>
                <Text style={s.badge}>Administrator</Text>
                <Text style={s.body}>{profile.email}</Text>
                <Text selectable style={s.muted}>
                  User ID: {profile.uid}
                </Text>
              </View>
              <SupportLinks residentNames={residentNames} uid={profile.uid} admin />
              <ActionRow icon="logout" title="Sign out" onPress={onSignOut} />
            </>
          )}
        </View>
      </ScrollView>
      <View style={[s.row, { borderTopWidth: 1, borderColor: '#9EB0C0', paddingTop: 7 }]}>
        {tabs.map(([title, icon]) => (
          <Pressable
            style={[s.flex, s.center, { gap: 2 }]}
            key={title}
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === title }}
            onPress={() => go(title)}
          >
            <Icon name={icon} size={24} />
            <Text style={{ fontSize: 11, color: ink }}>{title}</Text>
            <View
              style={{
                height: 2,
                width: 34,
                backgroundColor: title === activeTab ? ink : 'transparent',
              }}
            />
          </Pressable>
        ))}
      </View>
      {drawer && (
        <Modal transparent onRequestClose={() => menu(false)} animationType="fade">
          <View style={{ flex: 1, backgroundColor: '#00102677', flexDirection: 'row' }}>
            <View
              style={[
                s.stack,
                { paddingTop: insets.top + 22, width: '81%', backgroundColor: sky, padding: 14 },
              ]}
            >
              <Text style={s.title}>Administrator</Text>
              <ActionRow
                icon="notifications"
                title="Notifications"
                onPress={() => go('Notifications')}
              />
              <ActionRow icon="home" title="Home" onPress={() => go('Home')} />
              <ActionRow icon="verified_user" title="Verification Requests" onPress={queue} />
              <ActionRow icon="person" title="My profile" onPress={() => go('My profile')} />
              <ActionRow
                icon="logout"
                title="Sign out"
                onPress={() => {
                  menu(false);
                  onSignOut();
                }}
              />
            </View>
            <Pressable style={s.flex} accessibilityLabel="Close menu" onPress={() => menu(false)} />
          </View>
        </Modal>
      )}
      {(busy || saving) && (
        <View style={[s.center, { position: 'absolute', inset: 0, backgroundColor: '#E7F0FACC' }]}>
          <ActivityIndicator size="large" color={blue} />
          <Text style={s.body}>{saving ? 'Saving…' : 'Signing out…'}</Text>
        </View>
      )}
    </View>
  );
}
