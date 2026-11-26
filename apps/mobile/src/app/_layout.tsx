import { CormorantGaramond_600SemiBold } from '@expo-google-fonts/cormorant-garamond/600SemiBold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Sora_600SemiBold } from '@expo-google-fonts/sora/600SemiBold';
import NetInfo from '@react-native-community/netinfo';
import {
  focusManager,
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { I18nProvider } from '@/i18n';
import { ConsultationAnswersProvider } from '@/lib/consultations';
import { MyEventsCleaner } from '@/lib/events';
import { PollAnswersProvider } from '@/lib/polls';
import { SavedProvider } from '@/lib/saved';
import { SessionProvider } from '@/lib/session';
import { useTheme } from '@/theme';

void SplashScreen.preventAutoHideAsync();

// A cache de dados sabe quando há rede (volta a pedir ao reconectar) e quando a app
// volta ao primeiro plano.
onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((state) => setOnline(state.isConnected !== false)),
);

function useAppFocus() {
  useEffect(() => {
    const sub = AppState.addEventListener('change', (status) => {
      if (Platform.OS !== 'web') focusManager.setFocused(status === 'active');
    });
    return () => sub.remove();
  }, []);
}

export default function RootLayout() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 60_000, retry: 1 } },
      }),
  );
  const [fontsLoaded, fontError] = useFonts({
    Sora_600SemiBold,
    Inter_400Regular,
    Inter_600SemiBold,
    CormorantGaramond_600SemiBold,
  });
  const { name, colors } = useTheme();
  useAppFocus();

  // Sem as fontes (erro raro), a app abre na mesma com as do sistema.
  const ready = fontsLoaded || fontError !== null;
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <I18nProvider>
          <SessionProvider>
            <SavedProvider>
              <PollAnswersProvider>
                <ConsultationAnswersProvider>
                  <StatusBar style={name === 'dark' ? 'light' : 'dark'} />
                  <MyEventsCleaner />
                  <Stack
                    screenOptions={{
                      headerShown: false,
                      contentStyle: { backgroundColor: colors['bg-primary'] },
                    }}
                  />
                </ConsultationAnswersProvider>
              </PollAnswersProvider>
            </SavedProvider>
          </SessionProvider>
        </I18nProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
