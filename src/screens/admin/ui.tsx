import { Pressable, StyleSheet, Text } from 'react-native';
import { SymbolView, type AndroidSymbol } from 'expo-symbols';

export const ink = '#0D2440',
  sky = '#E7F0FA',
  blue = '#0866ED',
  border = '#A6BACA';
export const labels = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  resolved: 'Resolved',
  in_progress: 'In Progress',
};
export function dateText(ms: number) {
  return ms
    ? new Date(ms).toLocaleString('en-PH', {
        timeZone: 'Asia/Manila',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      })
    : 'Unavailable';
}
export function Icon({
  name,
  size = 23,
  color = ink,
}: {
  name: AndroidSymbol;
  size?: number;
  color?: string;
}) {
  return <SymbolView name={{ android: name, web: name }} tintColor={color} size={size} />;
}
export function Badge({ status }: { status: keyof typeof labels }) {
  const colors =
    status === 'pending'
      ? ['#FFEDBC', '#784405']
      : status === 'rejected'
        ? ['#FFE2E1', '#8C1410']
        : status === 'in_progress'
          ? ['#CEE4FF', '#154B81']
          : ['#D8F8E6', '#11552E'];
  return (
    <Text style={[s.badge, { backgroundColor: colors[0], color: colors[1] }]}>
      {labels[status]}
    </Text>
  );
}
export function ActionRow({
  icon,
  title,
  onPress,
}: {
  icon: AndroidSymbol;
  title: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[s.card, s.row, { minHeight: 56 }]}
    >
      <Icon name={icon} />
      <Text style={[s.body, s.flex]}>{title}</Text>
      <Icon name="chevron_right" />
    </Pressable>
  );
}
export function Back({ label, go }: { label: string; go: () => void }) {
  return (
    <Pressable style={[s.row, { minHeight: 42 }]} onPress={go} accessibilityRole="button">
      <Icon name="chevron_left" />
      <Text style={s.body}>Back to {label}</Text>
    </Pressable>
  );
}
export const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: sky },
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  stack: { gap: 12 },
  card: {
    borderRadius: 13,
    borderWidth: 1,
    borderColor: border,
    padding: 12,
    backgroundColor: sky,
    gap: 10,
  },
  title: { color: ink, fontWeight: '700', fontSize: 21 },
  heading: { color: ink, fontSize: 16, fontWeight: '700' },
  body: { color: ink, fontSize: 14, lineHeight: 20 },
  muted: { color: '#506679', fontSize: 12, lineHeight: 18 },
  link: { color: blue, fontSize: 14, fontWeight: '500' },
  badge: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 16,
    fontSize: 12,
    fontWeight: '600',
    alignSelf: 'flex-start',
    backgroundColor: '#C3DBFC',
    color: '#214C7B',
  },
  line: { height: 1, backgroundColor: '#B7C9D6' },
  field: { borderWidth: 1, borderRadius: 8, borderColor: border, padding: 9 },
  icon: { height: 40, width: 40, alignItems: 'center', justifyContent: 'center' },
  btn: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: border,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: sky,
    flexDirection: 'row',
    gap: 5,
  },
  nav: { backgroundColor: ink, borderColor: ink },
  white: { color: 'white' },
});
