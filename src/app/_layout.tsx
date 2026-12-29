import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />

      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: {
            backgroundColor: '#E7F0FA',
          },
        }}
      >
        <Stack.Screen name="index" />
      </Stack>
    </>
  );
}