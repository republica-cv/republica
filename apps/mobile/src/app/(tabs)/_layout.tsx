import { Tabs } from 'expo-router';
import { FileText, House, MessagesSquare, Search, UserRound } from 'lucide-react-native';
import { useTranslations } from 'use-intl';
import { fonts, useTheme } from '@/theme';

/**
 * Tabs inferiores (docs/mobile.md): Início · Propostas · Ágora · Pesquisa · Perfil.
 * Os mesmos ícones da navegação da web.
 */
export default function TabsLayout() {
  const t = useTranslations('mobile.tabs');
  const { colors } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTitleStyle: { fontFamily: fonts.heading, color: colors['text-primary'] },
        headerShadowVisible: false,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarActiveTintColor: colors['accent-secondary'],
        tabBarInactiveTintColor: colors['text-secondary'],
        tabBarLabelStyle: { fontFamily: fonts.bodyStrong },
        sceneStyle: { backgroundColor: colors['bg-primary'] },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('home'),
          headerShown: false,
          tabBarIcon: ({ color, size }) => <House color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="propostas"
        options={{
          title: t('proposals'),
          headerShown: false,
          tabBarIcon: ({ color, size }) => <FileText color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="agora"
        options={{
          title: t('agora'),
          headerShown: false,
          tabBarIcon: ({ color, size }) => <MessagesSquare color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="pesquisa"
        options={{
          title: t('search'),
          tabBarIcon: ({ color, size }) => <Search color={color} size={size} />,
        }}
      />
      {/* Observatório (3.1d): fora da barra; abre-se do Início e por ligação. */}
      <Tabs.Screen name="dados" options={{ href: null, headerShown: false }} />
      <Tabs.Screen name="transparencia" options={{ href: null, headerShown: false }} />
      {/* Território e Diáspora (3.3d): idem. */}
      <Tabs.Screen name="territorio" options={{ href: null, headerShown: false }} />
      <Tabs.Screen name="diaspora" options={{ href: null, headerShown: false }} />
      <Tabs.Screen
        name="perfil"
        options={{
          title: t('profile'),
          tabBarIcon: ({ color, size }) => <UserRound color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
