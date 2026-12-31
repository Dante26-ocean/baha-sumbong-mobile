import { fetch } from 'expo/fetch';
import { getIdToken } from '@react-native-firebase/auth';
import { useEffect, useRef, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import { collection, doc, onSnapshot, query, where } from '@react-native-firebase/firestore';
import { auth, db } from '../services/firebase';
import { ActionRow, Icon, dateText, ink, sky, blue, s } from '../screens/admin/ui';

const faq = [
  [
    'How do I submit a report?',
    'Open Create Report, select the location on the map and choose a problem type. Describe what happened, attach one to three photos and review the details before submitting.',
  ],
  [
    'Where can I track my report?',
    'Open My Reports and select a report to see its details. Pending means it is waiting for review. In Progress means work has started. Resolved means an administrator marked it complete. If rejected, open the report to read the reason.',
  ],
  [
    'What if my photo upload fails?',
    'Check your connection. Open My Reports to see whether the report was saved before trying again. If it is missing, try a smaller JPEG image.',
  ],
  [
    'How do I edit my profile?',
    'Open My profile and tap Edit Profile. Save your changes before leaving the screen.',
  ],
  [
    'Where do I find a support reply?',
    'Return to Help and Support and open Contact Us. Replies appear below your messages.',
  ],
];
const terms = [
  [
    'Academic use',
    'BahaSumbong is a classroom project for Tagoloan. It does not predict floods or dispatch emergency responders.',
  ],
  [
    'Submitting reports',
    'Use the correct location and category. Describe only what you observed. For demonstrations, use sample photos without identifiable people or personal documents.',
  ],
  [
    'Respecting privacy',
    'Only share content you have permission to use. Leave passwords, personal IDs and private contact details out of reports and support messages.',
  ],
  [
    'Account review',
    'Administrators review submissions and manage report status. A status change in this demonstration does not confirm that a public agency has taken action.',
  ],
];
const titles = {
  help: 'Help and Support',
  contact: 'Contact Us',
  terms: 'Terms and Conditions',
  about: 'About Us',
  inbox: 'Support Requests',
};
type Page = keyof typeof titles;
type Ticket = {
  id: string;
  residentId: string;
  message: string;
  created: number;
  reply?: string;
  answered: number;
};

function Composer({ ticket, uid }: { ticket?: Ticket; uid: string }) {
  const [text, change] = useState('');
  const [sending, busy] = useState(false);
  const [notice, setNotice] = useState('');
  const lock = useRef(false);
  const pending = useRef<{ message: string; id: string } | null>(null);
  const message = text.trim();
  const ready = message.length >= 10 && !sending;
  async function send() {
    if (!ready || lock.current || auth.currentUser?.uid !== uid) return;
    lock.current = true;
    busy(true);
    setNotice('Waiting for confirmation…');
    try {
      const user = auth.currentUser;
      const base = process.env.EXPO_PUBLIC_VERIFICATION_API_URL?.trim().replace(/\/+$/, '');
      if (!user || user.uid !== uid || !base || !/^https:\/\/[a-z0-9.-]+$/i.test(base))
        throw Error();
      const token = await getIdToken(user);
      if (auth.currentUser?.uid !== uid) throw Error();
      if (!ticket && pending.current?.message !== message)
        pending.current = { message, id: doc(collection(db, 'supportRequests')).id };
      const id = ticket?.id ?? pending.current?.id;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 105000);
      try {
        const response = await fetch(base + (ticket ? '/v1/admin/support/reply' : '/v1/support'), {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, message }),
          signal: controller.signal,
          redirect: 'error',
        });
        if (!response.ok || (await response.json())?.id !== id) throw Error();
        pending.current = null;
      } finally {
        clearTimeout(timer);
      }
      change('');
      setNotice(ticket ? 'Reply sent.' : 'Request sent. Check below for a reply.');
    } catch {
      setNotice('Delivery unconfirmed. Check your requests before trying again.');
    } finally {
      lock.current = false;
      busy(false);
    }
  }
  return (
    <View style={s.stack}>
      <Text style={s.heading}>{ticket ? 'Your reply' : 'How can we help?'}</Text>
      <TextInput
        accessibilityLabel={ticket ? 'Administrator reply' : 'Support message'}
        style={[
          s.card,
          s.body,
          { minHeight: 104, backgroundColor: 'white', textAlignVertical: 'top' },
        ]}
        multiline
        editable={!sending}
        maxLength={1000}
        value={text}
        placeholder={ticket ? 'Write your reply' : 'Describe the problem and what you tried'}
        placeholderTextColor="#506679"
        onChangeText={(v) => {
          change(v);
          setNotice('');
        }}
      />
      <Text style={s.muted}>Minimum 10 characters · {text.length}/1000</Text>
      <Pressable
        accessibilityRole="button"
        disabled={!ready}
        accessibilityState={{ disabled: !ready }}
        onPress={send}
        style={[
          s.center,
          { minHeight: 48, backgroundColor: ready ? ink : '#506679', borderRadius: 12 },
        ]}
      >
        <Text style={[s.heading, { color: 'white' }]}>
          {sending ? 'Sending…' : ticket ? 'Send reply' : 'Send request'}
        </Text>
      </Pressable>
      {!!notice && (
        <Text accessibilityLiveRegion="polite" style={s.body}>
          {notice}
        </Text>
      )}
    </View>
  );
}

function Requests({
  uid,
  admin,
  target,
  residentNames,
}: {
  residentNames?: ReadonlyMap<string, string>;
  uid: string;
  admin: boolean;
  target?: string;
}) {
  const [rows, setRows] = useState<Ticket[]>([]);
  const [state, status] = useState('Connecting…');
  const [attempt, retry] = useState(0);
  const [selected, pick] = useState('');
  useEffect(() => {
    const ref = collection(db, 'supportRequests');
    status('Connecting…');
    setRows([]);
    return onSnapshot(
      admin ? ref : query(ref, where('residentId', '==', uid)),
      { includeMetadataChanges: true },
      (snap) => {
        if (auth.currentUser?.uid !== uid) return;
        if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) {
          status('Waiting for confirmation…');
          return;
        }
        const items = snap.docs.map((record) => {
          const d = record.data();
          return {
            id: record.id,
            residentId: typeof d.residentId === 'string' ? d.residentId : '',
            message: String(d.message),
            created: d.createdAt?.toMillis?.() || 0,
            reply: d.status === 'answered' ? String(d.reply) : undefined,
            answered: d.repliedAt?.toMillis?.() || 0,
          };
        });
        setRows(
          items.sort(
            (a, b) => (admin ? Number(!!a.reply) - Number(!!b.reply) : 0) || b.created - a.created,
          ),
        );
        status('');
      },
      () => {
        setRows([]);
        status('Unable to load requests.');
      },
    );
  }, [admin, uid, attempt]);
  const visible = target ? rows.filter((t) => t.id === target) : rows;
  return (
    <>
      <Text style={s.body}>
        {target
          ? 'Selected support request'
          : admin
            ? 'Open requests appear first. Each request accepts one reply.'
            : 'Your message goes to BahaSumbong administrators. Check this page for replies. Leave out passwords, personal IDs and private contact details.'}
      </Text>
      {!admin && !target && (
        <View style={s.card}>
          <Composer uid={uid} />
        </View>
      )}
      <Text style={s.heading}>{admin ? 'Resident requests' : 'My requests'}</Text>
      {!!state && <Text style={s.body}>{state}</Text>}
      {state.startsWith('Unable') && (
        <ActionRow icon="refresh" title="Try again" onPress={() => retry((n) => n + 1)} />
      )}
      {!state && !visible.length && (
        <Text style={s.muted}>{target ? 'Request unavailable.' : 'No requests yet.'}</Text>
      )}
      {visible.map((t) => (
        <View key={t.id} style={s.card}>
          <Text style={[s.heading, { color: t.reply ? '#136341' : ink }]}>
            {t.reply ? 'Answered' : 'Open'}
          </Text>
          {admin && (
            <View style={{ backgroundColor: '#D7E7F6', padding: 12, borderRadius: 10, gap: 4 }}>
              <Text style={s.muted}>Sent by</Text>
              <Text style={s.heading} selectable>
                {residentNames?.get(t.residentId)?.trim() || 'Profile unavailable'}
              </Text>
              <Text style={s.body} selectable>
                {t.residentId ? 'Resident ID · ' + t.residentId : 'Resident ID unavailable'}
              </Text>
            </View>
          )}
          <Text style={s.muted}>{dateText(t.created)}</Text>
          <Text selectable style={s.body}>
            {t.message}
          </Text>
          {t.reply ? (
            <View style={{ padding: 12, gap: 6, borderRadius: 10, backgroundColor: 'white' }}>
              <Text style={s.heading}>Administrator reply</Text>
              <Text selectable style={s.body}>
                {t.reply}
              </Text>
              <Text style={s.muted}>{dateText(t.answered)}</Text>
            </View>
          ) : (
            admin &&
            (selected === t.id ? (
              <Composer ticket={t} uid={uid} />
            ) : (
              <ActionRow title="Reply" icon="reply" onPress={() => pick(t.id)} />
            ))
          )}
        </View>
      ))}
    </>
  );
}

export function SupportLinks({
  uid,
  full = false,
  target,
  dismiss,
  admin = false,
  residentNames,
}: {
  uid: string;
  full?: boolean;
  target?: string;
  dismiss?: () => void;
  admin?: boolean;
  residentNames?: ReadonlyMap<string, string>;
}) {
  const [page, open] = useState<Page | null>(target ? (admin ? 'inbox' : 'contact') : null);
  const [expanded, toggle] = useState(-1);
  const insets = useSafeAreaInsets();
  function back() {
    if (dismiss) {
      dismiss();
      return;
    }
    open(page === 'contact' || (!full && (page === 'terms' || page === 'about')) ? 'help' : null);
  }
  const termsLink = (
    <ActionRow icon="description" title={titles.terms} onPress={() => open('terms')} />
  );
  const aboutLink = <ActionRow icon="info" title={titles.about} onPress={() => open('about')} />;
  return (
    <>
      {!target && (
        <>
          {' '}
          {full && (
            <>
              <Text style={s.heading}>Support</Text>
              {termsLink}
            </>
          )}
          <ActionRow
            icon={admin ? 'forum' : 'help'}
            title={admin ? titles.inbox : titles.help}
            onPress={() => open(admin ? 'inbox' : 'help')}
          />
          {full && aboutLink}
        </>
      )}
      {page && (
        <Modal visible animationType="slide" statusBarTranslucent onRequestClose={back}>
          <StatusBar barStyle="light-content" />
          <KeyboardAvoidingView
            style={s.page}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <View
              style={[
                s.row,
                {
                  paddingTop: insets.top + 8,
                  paddingBottom: 14,
                  paddingHorizontal: 12,
                  backgroundColor: ink,
                  borderBottomLeftRadius: 18,
                  borderBottomRightRadius: 18,
                },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back"
                onPress={back}
                style={[s.center, { width: 46, height: 46 }]}
              >
                <Icon color="white" name="arrow_back" />
              </Pressable>
              <Text accessibilityRole="header" style={[s.title, s.flex, { color: 'white' }]}>
                {titles[page]}
              </Text>
            </View>
            <ScrollView
              key={page}
              overScrollMode="never"
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 32, gap: 14 }}
            >
              {page === 'help' && (
                <>
                  <ActionRow title={titles.contact} icon="forum" onPress={() => open('contact')} />
                  <Text style={s.title}>Frequently asked questions</Text>
                  {faq.map(([question, answer], i) => (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: expanded === i }}
                      key={question}
                      style={s.card}
                      onPress={() => toggle(expanded === i ? -1 : i)}
                    >
                      <View style={s.row}>
                        <Text style={[s.heading, s.flex]}>{question}</Text>
                        <Icon name={expanded === i ? 'expand_less' : 'expand_more'} color={blue} />
                      </View>
                      {expanded === i && <Text style={s.body}>{answer}</Text>}
                    </Pressable>
                  ))}
                  {!full && (
                    <>
                      {termsLink}
                      {aboutLink}
                    </>
                  )}
                </>
              )}
              {page === 'terms' &&
                terms.map(([heading, body]) => (
                  <View key={heading} style={s.card}>
                    <Text style={s.heading}>{heading}</Text>
                    <Text style={s.body}>{body}</Text>
                  </View>
                ))}
              {page === 'about' && (
                <View style={[s.card, s.center, { padding: 22, gap: 16 }]}>
                  <Image
                    source={require('../../assets/images/USTP_VILLA_LOGO.jpg')}
                    style={{ width: 96, height: 96, borderRadius: 18 }}
                    resizeMode="contain"
                  />
                  <Text style={s.title}>BahaSumbong</Text>
                  <Text style={[s.heading, { textAlign: 'center' }]}>
                    A Flood-Prone Area &amp; Drainage Mapping System
                  </Text>
                  <Text style={s.body}>
                    Residents can map flooding and drainage problems in Tagoloan, Misamis Oriental.
                    Administrators review reports and update their progress.
                  </Text>
                  <Text style={s.muted}>Mobile Programming · USTP Villanueva</Text>
                  {!!Constants.expoConfig?.version && (
                    <Text style={s.muted}>Version {Constants.expoConfig.version}</Text>
                  )}
                </View>
              )}
              {(page === 'contact' || page === 'inbox') && (
                <Requests residentNames={residentNames} uid={uid} admin={admin} target={target} />
              )}
            </ScrollView>
          </KeyboardAvoidingView>
        </Modal>
      )}
    </>
  );
}
