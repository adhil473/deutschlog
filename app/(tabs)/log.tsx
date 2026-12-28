import { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import * as Haptics from 'expo-haptics';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COLORS } from '@/src/constants/theme';
import {
  deleteStudyLog,
  getAllStudyLogs,
  getStudyStats,
} from '@/src/db/logRepo';
import type { StudyLog, StudyStats } from '@/src/types';
import {
  formatDuration,
  formatReadableDate,
  getTodayDateString,
} from '@/src/utils/dates';

const EMPTY_STATS: StudyStats = {
  currentStreak: 0,
  longestStreak: 0,
  totalMinutes: 0,
  todayMinutes: 0,
  weekMinutes: 0,
  totalSessions: 0,
  last7Days: [],
};

export default function LogScreen() {
  const db = useSQLiteContext();
  const [logs, setLogs] = useState<StudyLog[]>([]);
  const [stats, setStats] = useState<StudyStats>(EMPTY_STATS);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [allLogs, studyStats] = await Promise.all([
        getAllStudyLogs(db),
        getStudyStats(db),
      ]);
      setLogs(allLogs);
      setStats(studyStats);
    } finally {
      setLoading(false);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  function handleDelete(log: StudyLog) {
    Alert.alert(
      'Delete Session',
      `Remove "${log.topic}" (${log.duration_minutes}m on ${log.log_date})?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteStudyLog(db, log.id);
            void Haptics.notificationAsync(
              Haptics.NotificationFeedbackType.Warning
            );
            void loadData();
          },
        },
      ]
    );
  }

  const maxMinutes = Math.max(
    30,
    ...stats.last7Days.map((day) => day.minutes)
  );
  const todayStr = getTodayDateString();

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 pb-3 pt-2">
        <View>
          <Text className="text-2xl font-extrabold tracking-tight text-slate-50">
            Study Log
          </Text>
          <Text className="text-xs font-medium text-slate-400">
            {stats.totalSessions}{' '}
            {stats.totalSessions === 1 ? 'session' : 'sessions'} logged offline
          </Text>
        </View>
        <Pressable
          onPress={() => router.push('/add-log')}
          className="flex-row items-center gap-1 rounded-full bg-amber-500 px-3.5 py-2"
        >
          <Ionicons name="add" size={18} color="#0B1120" />
          <Text className="text-xs font-bold text-slate-950">Log Time</Text>
        </Pressable>
      </View>

      <FlatList
        data={logs}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: 96,
          flexGrow: 1,
        }}
        ItemSeparatorComponent={() => <View className="h-2.5" />}
        ListHeaderComponent={
          <View className="mb-5">
            {/* Hero Streak Card */}
            <View className="mb-3 rounded-3xl border border-amber-500/30 bg-surface p-5">
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-3.5">
                  <View className="h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15">
                    <Ionicons name="flame" size={30} color={COLORS.streak} />
                  </View>
                  <View>
                    <Text className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                      Current Streak
                    </Text>
                    <Text className="text-3xl font-extrabold text-slate-50">
                      {stats.currentStreak}{' '}
                      <Text className="text-base font-semibold text-slate-400">
                        {stats.currentStreak === 1 ? 'day' : 'days'}
                      </Text>
                    </Text>
                  </View>
                </View>

                <View className="items-end">
                  <Text className="text-[11px] font-medium text-slate-400">
                    Best Streak
                  </Text>
                  <Text className="text-lg font-extrabold text-slate-100">
                    {stats.longestStreak}d
                  </Text>
                </View>
              </View>

              {/* Stat tiles */}
              <View className="mt-5 flex-row gap-2.5">
                <View className="flex-1 rounded-2xl bg-surface-elevated p-3">
                  <Text className="text-[11px] font-medium text-slate-400">
                    Today
                  </Text>
                  <Text className="mt-0.5 text-lg font-extrabold text-slate-50">
                    {formatDuration(stats.todayMinutes)}
                  </Text>
                </View>
                <View className="flex-1 rounded-2xl bg-surface-elevated p-3">
                  <Text className="text-[11px] font-medium text-slate-400">
                    7 Days
                  </Text>
                  <Text className="mt-0.5 text-lg font-extrabold text-slate-50">
                    {formatDuration(stats.weekMinutes)}
                  </Text>
                </View>
                <View className="flex-1 rounded-2xl bg-surface-elevated p-3">
                  <Text className="text-[11px] font-medium text-slate-400">
                    All Time
                  </Text>
                  <Text className="mt-0.5 text-lg font-extrabold text-slate-50">
                    {formatDuration(stats.totalMinutes)}
                  </Text>
                </View>
              </View>
            </View>

            {/* Last 7 Days Bar Chart */}
            {stats.last7Days.length > 0 && (
              <View className="rounded-3xl border border-border-subtle bg-surface p-4">
                <View className="mb-3 flex-row items-center justify-between">
                  <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Last 7 Days
                  </Text>
                  <Text className="text-xs font-bold text-amber-400">
                    {formatDuration(stats.weekMinutes)} total
                  </Text>
                </View>
                <View className="h-24 flex-row items-end justify-between gap-2">
                  {stats.last7Days.map((day) => {
                    const heightPct =
                      day.minutes > 0
                        ? Math.max(12, Math.round((day.minutes / maxMinutes) * 100))
                        : 4;
                    const isToday = day.date === todayStr;

                    return (
                      <View
                        key={day.date}
                        className="flex-1 items-center justify-end"
                      >
                        {day.minutes > 0 && (
                          <Text className="mb-1 text-[9px] font-bold text-slate-400">
                            {day.minutes}
                          </Text>
                        )}
                        <View className="h-14 w-full justify-end">
                          <View
                            className="w-full rounded-t-lg"
                            style={{
                              height: `${heightPct}%`,
                              backgroundColor:
                                day.minutes > 0
                                  ? isToday
                                    ? COLORS.streak
                                    : '#3B82F6'
                                  : COLORS.surfaceElevated,
                            }}
                          />
                        </View>
                        <Text
                          className={`mt-1.5 text-[10px] font-bold ${
                            isToday ? 'text-amber-400' : 'text-slate-500'
                          }`}
                        >
                          {day.label}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            )}

            {logs.length > 0 && (
              <Text className="mt-5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Recent Sessions
              </Text>
            )}
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push(`/add-log?id=${item.id}`)}
            onLongPress={() => handleDelete(item)}
            className="rounded-2xl border border-border-subtle bg-surface p-4"
          >
            <View className="flex-row items-start justify-between">
              <View className="flex-1 pr-3">
                <View className="flex-row items-center gap-2">
                  <Text className="text-base font-bold text-slate-50">
                    {item.topic}
                  </Text>
                </View>
                <Text className="mt-0.5 text-xs font-medium text-slate-400">
                  {formatReadableDate(item.log_date)} · {item.log_date}
                </Text>
              </View>

              <View className="flex-row items-center gap-2">
                <View className="rounded-full bg-amber-500/15 px-3 py-1">
                  <Text className="text-xs font-bold text-amber-400">
                    {formatDuration(item.duration_minutes)}
                  </Text>
                </View>
                <Pressable
                  onPress={() => handleDelete(item)}
                  hitSlop={8}
                  className="h-8 w-8 items-center justify-center rounded-full bg-surface-elevated/60"
                  accessibilityLabel="Delete study log"
                >
                  <Ionicons
                    name="trash-outline"
                    size={15}
                    color={COLORS.textMuted}
                  />
                </Pressable>
              </View>
            </View>

            {item.notes.length > 0 && (
              <Text className="mt-2.5 border-t border-border-subtle pt-2.5 text-sm leading-5 text-slate-300">
                {item.notes}
              </Text>
            )}
          </Pressable>
        )}
        ListEmptyComponent={
          loading ? undefined : (
            <View className="items-center rounded-3xl border border-border-subtle bg-surface p-7">
              <Ionicons name="time-outline" size={38} color="#475569" />
              <Text className="mt-3 text-base font-bold text-slate-200">
                No study sessions yet
              </Text>
              <Text className="mt-1 text-center text-sm text-slate-400">
                Log your first German study session to start building a streak.
              </Text>
              <Pressable
                onPress={() => router.push('/add-log')}
                className="mt-4 rounded-full bg-amber-500 px-5 py-2.5"
              >
                <Text className="text-xs font-bold text-slate-950">
                  Log First Session
                </Text>
              </Pressable>
            </View>
          )
        }
      />

      {/* Floating + button */}
      <Pressable
        onPress={() => router.push('/add-log')}
        accessibilityLabel="Log study session"
        className="absolute bottom-5 right-5 h-14 w-14 items-center justify-center rounded-full bg-amber-500"
        style={{
          shadowColor: '#F59E0B',
          shadowOpacity: 0.4,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 4 },
          elevation: 6,
        }}
      >
        <Ionicons name="add" size={28} color="#0B1120" />
      </Pressable>
    </SafeAreaView>
  );
}
