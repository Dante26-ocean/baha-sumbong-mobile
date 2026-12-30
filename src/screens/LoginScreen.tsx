import {
  useRef,
  useState,
  type ComponentRef,
} from 'react';

import {
  ActivityIndicator,
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import {
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import { useAuth } from '../context/AuthContext';

type Action = 'admin' | 'google';

const navy = '#0D2440';
const sky = '#E7F0FA';

export default function LoginScreen() {
  const {
    loginAdmin,
    loginResident,
    busy,
  } = useAuth();

  const {
    top,
    bottom,
    left,
    right,
  } = useSafeAreaInsets();

  const { height } = useWindowDimensions();

  const passwordBox =
    useRef<ComponentRef<typeof TextInput>>(null);

  const [email, setEmail] = useState('');

  const [password, setPassword] = useState('');

  const [visible, setVisible] = useState(false);

  const [action, setAction] =
    useState<Action | null>(null);

  const disabled = busy || action !== null;

  // Sign in with the selected account type
  async function run(kind: Action) {
    if (disabled) return;

    const address = email.trim();

    if (
      kind === 'admin' &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)
    ) {
      Alert.alert(
        'Enter a valid administrator email.',
      );

      return;
    }

    if (kind === 'admin' && !password) {
      passwordBox.current?.focus();

      Alert.alert('Enter your password.');

      return;
    }

    Keyboard.dismiss();

    setVisible(false);
    setAction(kind);

    try {
      if (kind === 'google') {
        await loginResident();
      } else {
        await loginAdmin(address, password);
      }
    } catch {
      const messages = {
        admin:
          'Check your administrator email, password and connection.',

        google:
          'Check your connection and try Google sign-in again.',
      };

      Alert.alert(
        'Please try again',
        messages[kind],
      );
    } finally {
      setAction(null);
    }
  }

  return (
    <KeyboardAvoidingView
      style={s.page}
      behavior={
        Platform.OS === 'ios'
          ? 'padding'
          : undefined
      }
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.content}
      >
        {/* Cityscape background */}
        <Image
          source={require('../../assets/images/log_image.png')}
          style={s.city}
          resizeMode="cover"
          accessible={false}
        />

        <View
          style={{
            paddingTop: Math.max(
              top + 16,
              Math.min(96, height * 0.089),
            ),

            paddingHorizontal: Math.max(
              20,
              left,
              right,
            ),

            paddingBottom: Math.max(
              bottom + 24,
              Math.min(240, height * 0.24),
            ),
          }}
        >
          <View style={s.form}>
            {/* University logo */}
            <Image
              source={require('../../assets/images/USTP_VILLA_LOGO.jpg')}
              style={s.logo}
              accessibilityLabel="USTP Villanueva"
            />

            {/* Application title */}
            <Text
              style={s.title}
              accessibilityRole="header"
            >
              BahaSumbong: A Flood Prone Area &amp; Drainage Mapping System
            </Text>

            <Text style={s.subtitle}>
              Administrator
            </Text>

            <Text style={s.welcome}>
              Welcome back! Please log in to continue.
            </Text>

            {/* Administrator email */}
            <TextInput
              style={s.input}
              accessibilityLabel="Administrator email"
              placeholder="Administrator email"
              placeholderTextColor={navy}
              value={email}
              onChangeText={setEmail}
              editable={!disabled}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              keyboardType="email-address"
              returnKeyType="next"
              onSubmitEditing={() =>
                passwordBox.current?.focus()
              }
            />

            {/* Administrator password */}
            <View style={s.passwordRow}>
              <TextInput
                ref={passwordBox}
                style={[
                  s.input,
                  { paddingRight: 52 },
                ]}
                accessibilityLabel="Password"
                placeholder="Password"
                placeholderTextColor={navy}
                value={password}
                onChangeText={setPassword}
                editable={!disabled}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="current-password"
                secureTextEntry={!visible}
                returnKeyType="done"
                onSubmitEditing={() =>
                  void run('admin')
                }
              />

              <Pressable
                style={s.eye}
                accessibilityRole="button"
                accessibilityLabel={
                  visible
                    ? 'Hide password'
                    : 'Show password'
                }
                disabled={disabled}
                onPress={() =>
                  setVisible(v => !v)
                }
              >
                <Image
                  source={require('../../assets/images/login/eye.png')}
                  style={{
                    width: 18,
                    height: 11,
                  }}
                />
              </Pressable>
            </View>

            {/* Administrator login button */}
            <Pressable
              style={({ pressed }) => [
                s.button,
                (pressed || disabled) && s.dim,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Administrator login"
              disabled={disabled}
              onPress={() => void run('admin')}
            >
              {action === 'admin' ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text style={s.buttonText}>
                  Login
                </Text>
              )}
            </Pressable>

            {/* Divider */}
            <View style={s.divider}>
              <Image
                source={require('../../assets/images/login/left.png')}
                resizeMode="stretch"
                style={s.line}
              />

              <Text style={s.or}>or</Text>

              <Image
                source={require('../../assets/images/login/right.png')}
                resizeMode="stretch"
                style={s.line}
              />
            </View>

            {/* Resident Google login */}
            <Pressable
              style={({ pressed }) => [
                s.button,
                (pressed || disabled) && s.dim,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Resident sign-in with Google"
              disabled={disabled}
              onPress={() => void run('google')}
            >
              {action === 'google' ? (
                <ActivityIndicator color="white" />
              ) : (
                <>
                  <Image
                    source={require('../../assets/images/login/google.png')}
                    style={{
                      width: 20,
                      height: 20,
                    }}
                  />

                  <Text style={s.buttonText}>
                    Resident · Continue with Google
                  </Text>
                </>
              )}
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: sky,
  },

  content: {
    flexGrow: 1,
    justifyContent: 'center',
  },

  city: {
    position: 'absolute',
    bottom: 0,
    width: '100%',
    height: '31%',
  },

  form: {
    width: '95%',
    maxWidth: 420,
    alignSelf: 'center',
  },

  logo: {
    alignSelf: 'center',
    width: 104,
    height: 104,
    borderRadius: 14,
    backgroundColor: 'white',
  },

  title: {
    marginTop: 14,
    color: navy,
    textAlign: 'center',
    fontWeight: '500',
    fontSize: 18,
    lineHeight: 22,
  },

  subtitle: {
    marginTop: 13,
    textAlign: 'center',
    fontSize: 15,
    color: navy,
  },

  welcome: {
    alignSelf: 'center',
    textAlign: 'center',
    maxWidth: 240,
    color: navy,
    fontSize: 16,
    lineHeight: 20,
    marginVertical: 26,
  },

  input: {
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: navy,
    backgroundColor: sky,
    borderWidth: 1,
    borderColor: '#93A9BD',
    borderRadius: 6,
  },

  passwordRow: {
    marginTop: 14,
    marginBottom: 20,
  },

  eye: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },

  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
    padding: 10,
    gap: 8,
    backgroundColor: navy,
    borderRadius: 6,
    elevation: 5,
  },

  buttonText: {
    color: sky,
    fontSize: 14,
    textAlign: 'center',
    flexShrink: 1,
  },

  dim: {
    opacity: 0.7,
  },

  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 38,
    paddingHorizontal: 7,
  },

  line: {
    flex: 1,
    height: 1,
    width: 0,
  },

  or: {
    marginHorizontal: 6,
    fontSize: 12,
    color: navy,
  },
});