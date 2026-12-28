import '../global.css';

import { Suspense } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { COLORS } from '@/src/constants/theme';
import { DATABASE_NAME, initializeDatabase } from '@/src/db/database';

function DatabaseFallback() {
  return (
    <View className="flex-1 items-center justify-center bg-canvas px-6">
      <ActivityIndicator size="large" color={COLORS.accent} />
      <Text className="mt-4 text-sm text-slate-400">
        Preparing offline database...
      </Text>
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Suspense fallback={<DatabaseFallback />}>
        <SQLiteProvider
          databaseName={DATABASE_NAME}
          onInit={initializeDatabase}
          useSuspense
        >
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: COLORS.surface },
              headerTintColor: COLORS.textPrimary,
              headerTitleStyle: { fontWeight: '700' },
              headerShadowVisible: false,
              contentStyle: { backgroundColor: COLORS.canvas },
              animation: 'slide_from_right',
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen
              name="add-word"
              options={{
                presentation: 'modal',
                title: 'Add Vocabulary',
                headerStyle: { backgroundColor: COLORS.canvas },
              }}
            />
            <Stack.Screen
              name="add-log"
              options={{
                presentation: 'modal',
                title: 'Log Study Session',
                headerStyle: { backgroundColor: COLORS.canvas },
              }}
            />
          </Stack>
        </SQLiteProvider>
      </Suspense>
    </SafeAreaProvider>
  );
}
