import '../global.css';
import React, { useEffect } from 'react';
import { Slot, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import * as Sentry from '@sentry/react-native';
import * as Updates from 'expo-updates';
import { PostHogProvider } from 'posthog-react-native';
import { useSession } from '../lib/auth-client';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';

const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN;
const POSTHOG_KEY = process.env.EXPO_PUBLIC_POSTHOG_KEY;
const POSTHOG_HOST = process.env.EXPO_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com';

if (SENTRY_DSN) {
  Sentry.init({
    dsn: SENTRY_DSN,
    enableAutoPerformanceTracing: false,
    tracesSampleRate: 0,
  });
}

// Check for OTA updates silently on app launch
async function checkForUpdates() {
  if (__DEV__) return;
  try {
    const update = await Updates.checkForUpdateAsync();
    if (update.isAvailable) {
      await Updates.fetchUpdateAsync();
      await Updates.reloadAsync();
    }
  } catch (e) {
    // Silently fail — update will be retried on next launch
    console.warn('OTA update check failed:', e);
  }
}

function AuthGate() {
  const { data: session, isPending } = useSession();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isPending) return;

    const inAuthGroup = segments[0] === '(auth)';

    if (!session && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (session && inAuthGroup) {
      router.replace('/(app)');
    }
  }, [session, isPending, segments, router]);

  if (isPending) {
    return <LoadingSpinner message="Loading..." />;
  }

  return <Slot />;
}

function RootLayout() {
  useEffect(() => {
    checkForUpdates();
  }, []);

  return (
    <View style={{ flex: 1 }} className="bg-background">
      <StatusBar style="dark" />
      <AuthGate />
    </View>
  );
}

function RootLayoutWithProviders() {
  if (POSTHOG_KEY) {
    return (
      <PostHogProvider
        apiKey={POSTHOG_KEY}
        options={{
          host: POSTHOG_HOST,
          enableSessionReplay: true,
        }}
        autocapture={{
          captureScreens: true,
        }}
      >
        <RootLayout />
      </PostHogProvider>
    );
  }

  return <RootLayout />;
}

export default Sentry.wrap(RootLayoutWithProviders);
