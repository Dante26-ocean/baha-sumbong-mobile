import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function IndexScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>
          BahaSumbong: A Flood Prone Area &amp; Drainage Mapping System
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#E7F0FA',
  },

  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },

  title: {
    width: '100%',
    maxWidth: 354,
    fontSize: 18,
    fontWeight: '500',
    lineHeight: 22,
    color: '#0D2440',
    textAlign: 'center',
  },
});