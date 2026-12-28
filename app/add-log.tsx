import { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import * as Haptics from 'expo-haptics';

import {
  COLORS,
  DURATION_PRESETS,
  TOPIC_SUGGESTIONS,
} from '@/src/constants/theme';
import {
  createStudyLog,
  deleteStudyLog,
  getStudyLogById,
  updateStudyLog,
} from '@/src/db/logRepo';
import {
  addDays,
  formatReadableDate,
  getTodayDateString,
  isValidDateString,
} from '@/src/utils/dates';

export default function AddLogModal() {
  const db = useSQLiteContext();
  const params = useLocalSearchParams<{ id?: string }>();
  const editId = params.id ? Number(params.id) : null;
  const isEditing = editId !== null && Number.isFinite(editId);

  const [logDate, setLogDate] = useState(getTodayDateString());
  const [durationText, setDurationText] = useState('30');
  const [topic, setTopic] = useState('Vocabulary');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    if (!isEditing || editId === null) return;

    void getStudyLogById(db, editId).then((entry) => {
      if (!active || !entry) return;
      setLogDate(entry.log_date);
      setDurationText(String(entry.duration_minutes));
      setTopic(entry.topic);
      setNotes(entry.notes);
    });

    return () => {
      active = false;
    };
  }, [db, editId, isEditing]);

  const parsedDuration = Number(durationText);

  function shiftDate(delta: number) {
    if (!isValidDateString(logDate)) {
      setLogDate(getTodayDateString());
      return;
    }
    setLogDate(addDays(logDate, delta));
    void Haptics.selectionAsync();
  }

  async function handleSave() {
    if (!isValidDateString(logDate)) {
      setError('Enter a valid date in YYYY-MM-DD format.');
      return;
    }
    if (!Number.isFinite(parsedDuration) || parsedDuration <= 0) {
      setError('Enter a study duration greater than 0 minutes.');
      return;
    }
    if (!topic.trim()) {
      setError('Enter or pick a topic for this session.');
      return;
    }

    setError('');
    setSaving(true);

    try {
      const payload = {
        log_date: logDate,
        duration_minutes: Math.round(parsedDuration),
        topic: topic.trim(),
        notes: notes.trim(),
      };

      if (isEditing && editId !== null) {
        await updateStudyLog(db, editId, payload);
      } else {
        await createStudyLog(db, payload);
      }

      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch {
      setError('Could not save this study log. Please try again.');
      setSaving(false);
    }
  }

  function handleDelete() {
    if (!isEditing || editId === null) return;
    Alert.alert(
      'Delete Study Log',
      'Remove this study session from your history?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteStudyLog(db, editId);
            void Haptics.notificationAsync(
              Haptics.NotificationFeedbackType.Warning
            );
            router.back();
          },
        },
      ]
    );
  }

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-canvas"
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <Stack.Screen
        options={{
          title: isEditing ? 'Edit Study Session' : 'Log Study Session',
          headerRight: () => (
            <Pressable
              onPress={handleSave}
              disabled={saving}
              className="rounded-lg bg-amber-500/20 px-3 py-1.5"
            >
              <Text className="text-sm font-bold text-amber-400">
                {saving ? 'Saving...' : 'Save'}
              </Text>
            </Pressable>
          ),
        }}
      />

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 20, paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Date stepper + input */}
        <Text className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Date
        </Text>
        <View className="mb-2 flex-row items-center gap-2">
          <Pressable
            onPress={() => shiftDate(-1)}
            className="h-12 w-12 items-center justify-center rounded-xl border border-border-subtle bg-surface"
          >
            <Ionicons name="chevron-back" size={20} color={COLORS.textPrimary} />
          </Pressable>
          <View className="flex-1 items-center rounded-xl border border-border-subtle bg-surface py-2">
            <Text className="text-xs font-semibold text-amber-400">
              {isValidDateString(logDate)
                ? formatReadableDate(logDate)
                : 'Invalid date'}
            </Text>
            <TextInput
              value={logDate}
              onChangeText={setLogDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor="#475569"
              className="w-full text-center text-sm font-semibold text-slate-50"
            />
          </View>
          <Pressable
            onPress={() => shiftDate(1)}
            className="h-12 w-12 items-center justify-center rounded-xl border border-border-subtle bg-surface"
          >
            <Ionicons
              name="chevron-forward"
              size={20}
              color={COLORS.textPrimary}
            />
          </Pressable>
        </View>
        <View className="mb-5 flex-row gap-2">
          <Pressable
            onPress={() => setLogDate(getTodayDateString())}
            className="rounded-full border border-border-subtle bg-surface px-3 py-1.5"
          >
            <Text className="text-xs font-semibold text-slate-300">Today</Text>
          </Pressable>
          <Pressable
            onPress={() => setLogDate(addDays(getTodayDateString(), -1))}
            className="rounded-full border border-border-subtle bg-surface px-3 py-1.5"
          >
            <Text className="text-xs font-semibold text-slate-300">
              Yesterday
            </Text>
          </Pressable>
        </View>

        {/* Duration */}
        <Text className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Duration (minutes) *
        </Text>
        <TextInput
          value={durationText}
          onChangeText={(text) => setDurationText(text.replace(/[^0-9]/g, ''))}
          keyboardType="number-pad"
          placeholder="30"
          placeholderTextColor="#475569"
          className="mb-3 rounded-xl border border-border-subtle bg-surface px-4 py-3.5 text-lg font-bold text-slate-50"
        />
        <View className="mb-5 flex-row gap-2">
          {DURATION_PRESETS.map((mins) => {
            const active = parsedDuration === mins;
            return (
              <Pressable
                key={mins}
                onPress={() => {
                  setDurationText(String(mins));
                  void Haptics.selectionAsync();
                }}
                className="flex-1 items-center rounded-xl py-2.5"
                style={{
                  backgroundColor: active
                    ? 'rgba(245, 158, 11, 0.18)'
                    : COLORS.surface,
                  borderColor: active
                    ? COLORS.streak
                    : COLORS.borderSubtle,
                  borderWidth: 1,
                }}
              >
                <Text
                  className="text-xs font-bold"
                  style={{ color: active ? '#FBBF24' : COLORS.textSecondary }}
                >
                  {mins}m
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Topic */}
        <Text className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Topic *
        </Text>
        <TextInput
          value={topic}
          onChangeText={setTopic}
          placeholder="e.g. Dativ prepositions, DW Nicos Weg"
          placeholderTextColor="#475569"
          className="mb-3 rounded-xl border border-border-subtle bg-surface px-4 py-3.5 text-base text-slate-50"
        />
        <View className="mb-5 flex-row flex-wrap gap-2">
          {TOPIC_SUGGESTIONS.map((item) => {
            const active = topic.trim().toLowerCase() === item.toLowerCase();
            return (
              <Pressable
                key={item}
                onPress={() => {
                  setTopic(item);
                  void Haptics.selectionAsync();
                }}
                className="rounded-full px-3.5 py-1.5"
                style={{
                  backgroundColor: active
                    ? COLORS.surfaceElevated
                    : COLORS.surface,
                  borderColor: active
                    ? COLORS.streak
                    : COLORS.borderSubtle,
                  borderWidth: 1,
                }}
              >
                <Text
                  className={`text-xs font-semibold ${
                    active ? 'text-amber-300' : 'text-slate-400'
                  }`}
                >
                  {item}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Notes */}
        <Text className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Notes
        </Text>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          placeholder="What clicked today? Any tricky rules or words to add?"
          placeholderTextColor="#475569"
          multiline
          numberOfLines={4}
          textAlignVertical="top"
          className="mb-6 min-h-[108px] rounded-xl border border-border-subtle bg-surface px-4 py-3.5 text-base text-slate-50"
        />

        {error.length > 0 && (
          <View className="mb-4 flex-row items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5">
            <Ionicons name="alert-circle" size={18} color="#F87171" />
            <Text className="flex-1 text-sm text-red-300">{error}</Text>
          </View>
        )}

        <Pressable
          onPress={handleSave}
          disabled={saving}
          className="items-center rounded-2xl bg-amber-500 py-4"
          style={{ opacity: saving ? 0.6 : 1 }}
        >
          <Text className="text-base font-bold text-slate-950">
            {saving
              ? 'Saving...'
              : isEditing
                ? 'Save Session'
                : 'Log Study Session'}
          </Text>
        </Pressable>

        {isEditing && (
          <Pressable
            onPress={handleDelete}
            className="mt-4 flex-row items-center justify-center gap-1.5 rounded-2xl border border-red-500/40 bg-red-500/10 py-3.5"
          >
            <Ionicons name="trash-outline" size={18} color="#F87171" />
            <Text className="text-sm font-bold text-red-400">
              Delete Study Log
            </Text>
          </Pressable>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
