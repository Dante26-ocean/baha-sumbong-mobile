import { useEffect, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { collection, doc, onSnapshot, writeBatch } from '@react-native-firebase/firestore';
import { auth, db } from '../services/firebase';
import { s, blue, ink, Icon, dateText } from '../screens/admin/ui';

const titles = {
  rejected: 'Report rejected',
  support_request: 'New support request',
  support_reply: 'Support reply received',
  approved: 'Account approved',
  in_progress: 'Report in progress',
  resolved: 'Report resolved',
  verification: 'New verification request',
  resubmission: 'Verification resubmitted',
  report: 'New community report',
};
export type Notice = {
  id: string;
  kind: keyof typeof titles;
  target: string;
  created: number;
  read: boolean;
};
export function useInbox(uid: string, role: 'admin' | 'resident') {
  const inbox = role === 'admin' ? 'adminNotices' : 'residentNotices';
  const [rows, set] = useState<Notice[]>([]);
  const [message, status] = useState('Loading notifications…');
  const [revision, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    const current = () => active && auth.currentUser?.uid === uid;
    status('Loading notifications…');
    set([]);
    const stop = onSnapshot(
      collection(db, 'users', uid, inbox),
      { includeMetadataChanges: true },
      (snap) => {
        if (!current()) return;
        if (snap.metadata.fromCache) {
          status('Waiting for a connection…');
          return;
        }
        const next: Notice[] = [];
        for (const entry of snap.docs) {
          const r = entry.data();
          if (!Object.prototype.hasOwnProperty.call(titles, r.kind) || typeof r.target !== 'string')
            continue;
          next.push({
            id: entry.id,
            kind: r.kind,
            target: r.target,
            read: r.read === true,
            created: r.createdAt?.toMillis?.() ?? 0,
          });
        }
        set(next.sort((a, b) => b.created - a.created || a.id.localeCompare(b.id)));
        status('');
      },
      () => {
        if (current()) {
          set([]);
          status('Notifications unavailable. Check your connection or account.');
        }
      },
    );
    return () => {
      active = false;
      stop();
    };
  }, [uid, inbox, revision]);
  const unread = rows.filter((r) => !r.read);
  async function mark(items: Notice[]) {
    try {
      for (let offset = 0; offset < items.length; offset += 100) {
        if (auth.currentUser?.uid !== uid || message) return;
        const batch = writeBatch(db);
        for (const item of items.slice(offset, offset + 100))
          batch.update(doc(db, 'users', uid, inbox, item.id), { read: true });
        await batch.commit();
      }
    } catch {
      if (auth.currentUser?.uid === uid)
        Alert.alert('Could not mark as read', 'Check your connection and try again.');
    }
  }
  return { rows, unread, message, mark, retry: () => refresh((n) => n + 1) };
}
export function UnreadBadge({ count }: { count: number }) {
  return count > 0 ? (
    <Text
      style={{
        position: 'absolute',
        top: -2,
        right: -3,
        borderRadius: 11,
        overflow: 'hidden',
        paddingHorizontal: 4,
        paddingVertical: 2,
        minWidth: 19,
        textAlign: 'center',
        fontWeight: '700',
        fontSize: 11,
        color: 'white',
        backgroundColor: '#BE2525',
      }}
    >
      {count > 99 ? '99+' : count}
    </Text>
  ) : null;
}
type Props = {
  inbox: ReturnType<typeof useInbox>;
  detail: (item: Notice) => string;
  open: (item: Notice) => void;
};
export function Notifications({ inbox, detail, open }: Props) {
  const { rows, unread, mark, message, retry } = inbox;
  const [only, filter] = useState(false);
  const [count, show] = useState(15);
  const visible = only ? unread : rows;
  return (
    <View style={s.stack}>
      <View style={[s.row, { justifyContent: 'space-between', flexWrap: 'wrap' }]}>
        <Text style={s.heading}>{unread.length} unread</Text>
        {unread.length > 0 && !message && (
          <Pressable accessibilityRole="button" hitSlop={6} onPress={() => void mark(unread)}>
            <Text style={s.link}>Mark all as read</Text>
          </Pressable>
        )}
      </View>
      <View style={s.row}>
        {[false, true].map((selected) => (
          <Pressable
            key={String(selected)}
            accessibilityRole="button"
            accessibilityState={{ selected: only === selected }}
            style={[s.btn, only === selected && s.nav]}
            onPress={() => {
              filter(selected);
              show(15);
            }}
          >
            <Text style={[s.body, only === selected && s.white]}>
              {selected ? 'Unread' : 'All'}
            </Text>
          </Pressable>
        ))}
      </View>
      {!!message && (
        <Pressable style={s.field} onPress={retry}>
          <Text style={s.body}>{message}</Text>
          <Text style={s.link}>Retry</Text>
        </Pressable>
      )}
      {!message && !visible.length && (
        <View style={[s.card, s.center, { paddingVertical: 30 }]}>
          <Icon name="notifications" size={30} />
          <Text style={s.heading}>{only ? 'You’re all caught up.' : 'No notifications yet.'}</Text>
        </View>
      )}
      {visible.slice(0, count).map((item) => (
        <View
          key={item.id}
          style={[s.card, !item.read && { backgroundColor: '#F6FAFF', borderColor: '#83AFDF' }]}
        >
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              if (!item.read) void mark([item]);
              open(item);
            }}
            style={s.row}
          >
            <View style={[s.icon, { backgroundColor: '#D4E6F8', borderRadius: 20 }]}>
              <Icon
                name={
                  item.kind === 'support_request' || item.kind === 'support_reply'
                    ? 'forum'
                    : item.kind === 'approved' || item.kind === 'resolved'
                      ? 'check_circle'
                      : item.kind === 'verification' || item.kind === 'resubmission'
                        ? 'person'
                        : 'assignment'
                }
                color={item.read ? ink : blue}
              />
            </View>
            <View style={[s.flex, { gap: 5 }]}>
              <Text style={[s.heading, item.read && { fontWeight: '500' }]}>
                {titles[item.kind]}
              </Text>
              <Text style={s.body} numberOfLines={2}>
                {detail(item)}
              </Text>
              <Text style={s.muted}>{dateText(item.created)}</Text>
            </View>
            {!item.read && (
              <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: blue }} />
            )}
            <Icon name="chevron_right" size={17} />
          </Pressable>
          {!item.read && !message && (
            <Pressable
              accessibilityRole="button"
              style={{ alignSelf: 'flex-end', padding: 5 }}
              hitSlop={5}
              onPress={() => void mark([item])}
            >
              <Text style={s.link}>Mark as read</Text>
            </Pressable>
          )}
        </View>
      ))}
      {visible.length > count && (
        <Pressable style={s.field} onPress={() => show((n) => n + 15)}>
          <Text style={[s.link, { textAlign: 'center' }]}>Show more</Text>
        </Pressable>
      )}
    </View>
  );
}
