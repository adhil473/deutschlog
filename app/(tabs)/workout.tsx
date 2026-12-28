import { useCallback, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import * as Haptics from 'expo-haptics';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ArticleBadge } from '@/src/components/ArticleBadge';
import {
  getCumulativeRulesForCard,
  LEVEL_BADGE_STYLE,
} from '@/src/constants/grammarRules';
import { ARTICLE_THEME, COLORS, LEVEL_TAGS } from '@/src/constants/theme';
import {
  deleteGrammarSentence,
  getCurrentLevel,
  getDailyWorkoutQueue,
  getSentencesForVocab,
  saveGrammarSentence,
  setCurrentLevel,
} from '@/src/db/grammarRepo';
import { createStudyLog } from '@/src/db/logRepo';
import { getAllVocabCards } from '@/src/db/vocabRepo';
import type { GrammarSentence, LevelTag, VocabCard } from '@/src/types';
import { getTodayDateString } from '@/src/utils/dates';
import { formatSpokenGerman, speakGerman, stopSpeaking } from '@/src/utils/tts';

const WORKOUT_LIMIT = 10;

export default function WorkoutScreen() {
  const db = useSQLiteContext();
  const [currentLevel, setCurrentLevelState] = useState<LevelTag>('A1');
  const [queue, setQueue] = useState<VocabCard[]>([]);
  const [allWords, setAllWords] = useState<VocabCard[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);

  const [sentencesByVocab, setSentencesByVocab] = useState<
    Record<number, GrammarSentence[]>
  >({});
  const [checkedKeys, setCheckedKeys] = useState<Set<string>>(new Set());
  const [expandedRuleId, setExpandedRuleId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sessionSavedCount, setSessionSavedCount] = useState(0);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);

  const [completed, setCompleted] = useState(false);
  const [logged, setLogged] = useState(false);
  const [logging, setLogging] = useState(false);
  const [swapModalVisible, setSwapModalVisible] = useState(false);
  const [swapSearch, setSwapSearch] = useState('');

  const sessionStartRef = useRef<number>(Date.now());
  const queueRef = useRef<VocabCard[]>([]);
  const currentIndexRef = useRef<number>(0);
  const loggingRef = useRef(false);
  const savingSentenceRef = useRef(false);

  queueRef.current = queue;
  currentIndexRef.current = currentIndex;

  const loadSentencesForCard = useCallback(
    async (vocabId: number) => {
      const rows = await getSentencesForVocab(db, vocabId);
      setSentencesByVocab((prev) => ({ ...prev, [vocabId]: rows }));
    },
    [db]
  );

  const initWorkout = useCallback(async () => {
    setLoading(true);
    try {
      const [level, dailyQueue, catalog] = await Promise.all([
        getCurrentLevel(db),
        getDailyWorkoutQueue(db, WORKOUT_LIMIT),
        getAllVocabCards(db),
      ]);
      setCurrentLevelState(level);
      setQueue(dailyQueue);
      setAllWords(catalog);
      setCurrentIndex(0);
      setCompleted(false);
      setLogged(false);
      setExpandedRuleId(null);
      setCheckedKeys(new Set());
      setDrafts({});
      setSessionSavedCount(0);
      loggingRef.current = false;
      sessionStartRef.current = Date.now();

      if (dailyQueue[0]) {
        await loadSentencesForCard(dailyQueue[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [db, loadSentencesForCard]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        const existingQueue = queueRef.current;
        if (existingQueue.length === 0) {
          await initWorkout();
          return;
        }
        const [level, catalog] = await Promise.all([
          getCurrentLevel(db),
          getAllVocabCards(db),
        ]);
        if (!active) return;

        setCurrentLevelState(level);
        setAllWords(catalog);

        // Sync queue with latest edits and drop any cards deleted elsewhere.
        const catalogById = new Map(catalog.map((c) => [c.id, c]));
        const syncedQueue = existingQueue
          .map((c) => catalogById.get(c.id))
          .filter((c): c is VocabCard => c !== undefined);

        if (syncedQueue.length === 0) {
          await initWorkout();
          return;
        }

        const safeIndex = Math.min(
          currentIndexRef.current,
          syncedQueue.length - 1
        );
        setQueue(syncedQueue);
        if (safeIndex !== currentIndexRef.current) {
          setCurrentIndex(safeIndex);
        }

        const activeCard = syncedQueue[safeIndex];
        if (activeCard) {
          await loadSentencesForCard(activeCard.id);
        }
      })();

      return () => {
        active = false;
        stopSpeaking();
      };
    }, [db, initWorkout, loadSentencesForCard])
  );

  const currentCard = queue[currentIndex] ?? null;
  const activeTheme = currentCard ? ARTICLE_THEME[currentCard.article] : null;

  const applicableRules = useMemo(() => {
    if (!currentCard) return [];
    return getCumulativeRulesForCard(currentLevel, currentCard.article);
  }, [currentLevel, currentCard]);

  const cardSentences = currentCard
    ? sentencesByVocab[currentCard.id] ?? []
    : [];

  const filteredSwapWords = useMemo(() => {
    const q = swapSearch.trim().toLowerCase();
    const queueIds = new Set(queue.map((c) => c.id));
    return allWords.filter((card) => {
      if (currentCard && card.id === currentCard.id) return false;
      if (q.length === 0) {
        return !queueIds.has(card.id) || allWords.length <= WORKOUT_LIMIT;
      }
      return (
        card.german_word.toLowerCase().includes(q) ||
        card.english_meaning.toLowerCase().includes(q)
      );
    });
  }, [allWords, queue, currentCard, swapSearch]);

  async function handleSelectLevel(level: LevelTag) {
    setCurrentLevelState(level);
    await setCurrentLevel(db, level);
    void Haptics.selectionAsync();
  }

  function handleSpeak(key: string, text: string) {
    if (!text.trim()) return;
    speakGerman(text, {
      onStart: () => setSpeakingKey(key),
      onDone: () => setSpeakingKey(null),
    });
  }

  function makeRuleKey(vocabId: number, ruleId: string): string {
    return `${vocabId}:${ruleId}`;
  }

  function toggleRuleDone(vocabId: number, ruleId: string) {
    const key = makeRuleKey(vocabId, ruleId);
    setCheckedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
    void Haptics.selectionAsync();
  }

  async function handleSaveSentence(
    card: VocabCard,
    ruleId: string,
    level: LevelTag
  ) {
    if (savingSentenceRef.current) return;
    const key = makeRuleKey(card.id, ruleId);
    const text = (drafts[key] ?? '').trim();
    if (!text) return;

    savingSentenceRef.current = true;
    try {
      const saved = await saveGrammarSentence(db, {
        vocab_id: card.id,
        rule_id: ruleId,
        level_tag: level,
        user_sentence: text,
      });

      setSentencesByVocab((prev) => ({
        ...prev,
        [card.id]: [saved, ...(prev[card.id] ?? [])],
      }));
      setDrafts((prev) => ({ ...prev, [key]: '' }));
      setCheckedKeys((prev) => {
        const next = new Set(prev);
        next.add(key);
        return next;
      });
      setSessionSavedCount((prev) => prev + 1);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } finally {
      savingSentenceRef.current = false;
    }
  }

  function handleDeleteSentence(vocabId: number, sentenceId: number) {
    Alert.alert('Delete Sentence', 'Remove this saved grammar sentence?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteGrammarSentence(db, sentenceId);
          setSentencesByVocab((prev) => ({
            ...prev,
            [vocabId]: (prev[vocabId] ?? []).filter((s) => s.id !== sentenceId),
          }));
          void Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Warning
          );
        },
      },
    ]);
  }

  async function goToIndex(nextIndex: number) {
    stopSpeaking();
    setExpandedRuleId(null);
    if (nextIndex < 0) return;
    if (nextIndex >= queue.length) {
      setCompleted(true);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      return;
    }
    setCurrentIndex(nextIndex);
    const nextCard = queue[nextIndex];
    if (nextCard) {
      await loadSentencesForCard(nextCard.id);
    }
  }

  async function handleSwapWord(replacement: VocabCard) {
    setQueue((prev) =>
      prev.map((card, idx) => (idx === currentIndex ? replacement : card))
    );
    setSwapModalVisible(false);
    setSwapSearch('');
    setExpandedRuleId(null);
    await loadSentencesForCard(replacement.id);
    void Haptics.selectionAsync();
  }

  const elapsedMinutes = Math.max(
    1,
    Math.round((Date.now() - sessionStartRef.current) / 60000)
  );

  async function handleLogWorkout() {
    if (logged || logging || loggingRef.current) return;
    loggingRef.current = true;
    setLogging(true);
    try {
      const minutes = Math.max(
        1,
        Math.round((Date.now() - sessionStartRef.current) / 60000)
      );
      await createStudyLog(db, {
        log_date: getTodayDateString(),
        duration_minutes: minutes,
        topic: `Daily Grammar Workout – ${currentLevel}`,
        notes: `${queue.length} words · ${checkedKeys.size} rules practiced · ${sessionSavedCount} sentences saved`,
      });
      setLogged(true);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      loggingRef.current = false;
    } finally {
      setLogging(false);
    }
  }

  const progress =
    queue.length > 0 ? Math.min(1, (currentIndex + 1) / queue.length) : 0;

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      {/* Top Bar */}
      <View className="px-5 pb-2 pt-2">
        <View className="flex-row items-center justify-between">
          <View>
            <Text className="text-2xl font-extrabold tracking-tight text-slate-50">
              Grammar Workout
            </Text>
            <Text className="text-xs font-medium text-slate-400">
              {completed
                ? `Completed · ${currentLevel} cumulative`
                : queue.length > 0
                  ? `Word ${currentIndex + 1} of ${queue.length} · ${applicableRules.length} rules`
                  : 'Cumulative daily practice'}
            </Text>
          </View>
          {!completed && queue.length > 0 && (
            <Pressable
              onPress={() => {
                setCompleted(true);
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              }}
              className="rounded-full border border-border-strong bg-surface px-3 py-1.5"
            >
              <Text className="text-xs font-bold text-slate-200">Finish</Text>
            </Pressable>
          )}
        </View>

        {/* Global CEFR Level Selector */}
        <View className="mt-3 flex-row gap-1.5">
          {LEVEL_TAGS.map((level) => {
            const selected = currentLevel === level;
            const badge = LEVEL_BADGE_STYLE[level];
            return (
              <Pressable
                key={level}
                onPress={() => void handleSelectLevel(level)}
                className="flex-1 items-center rounded-xl py-2"
                style={{
                  backgroundColor: selected ? badge.bg : COLORS.surface,
                  borderColor: selected ? badge.color : COLORS.borderSubtle,
                  borderWidth: 1,
                }}
              >
                <Text
                  className="text-xs font-bold"
                  style={{
                    color: selected ? badge.color : COLORS.textMuted,
                  }}
                >
                  {level}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Session Progress Bar */}
        {!completed && queue.length > 0 && (
          <View className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-surface-elevated">
            <View
              className="h-full rounded-full"
              style={{
                width: `${Math.round(progress * 100)}%`,
                backgroundColor: LEVEL_BADGE_STYLE[currentLevel].color,
              }}
            />
          </View>
        )}
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <Text className="text-sm text-slate-400">
            Loading daily workout...
          </Text>
        </View>
      ) : queue.length === 0 ? (
        <View className="flex-1 items-center justify-center px-6">
          <View className="w-full items-center rounded-3xl border border-border-subtle bg-surface p-7">
            <Ionicons name="barbell-outline" size={40} color="#475569" />
            <Text className="mt-3 text-xl font-extrabold text-slate-50">
              No Words to Drill Yet
            </Text>
            <Text className="mt-2 text-center text-sm leading-5 text-slate-400">
              Add vocabulary words first to start your Daily 10-Word Grammar
              Workout.
            </Text>
            <Pressable
              onPress={() => router.push('/add-word')}
              className="mt-5 rounded-full bg-blue-500 px-5 py-3"
            >
              <Text className="text-sm font-bold text-white">Add First Word</Text>
            </Pressable>
          </View>
        </View>
      ) : completed ? (
        <ScrollView
          className="flex-1"
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'center',
            paddingHorizontal: 24,
            paddingBottom: 32,
          }}
        >
          <View className="items-center rounded-3xl border border-border-subtle bg-surface p-7">
            <View
              className="mb-4 h-16 w-16 items-center justify-center rounded-full"
              style={{ backgroundColor: LEVEL_BADGE_STYLE[currentLevel].bg }}
            >
              <Ionicons
                name="trophy"
                size={32}
                color={LEVEL_BADGE_STYLE[currentLevel].color}
              />
            </View>
            <Text className="text-center text-2xl font-extrabold text-slate-50">
              Workout Complete!
            </Text>
            <Text className="mt-1.5 text-center text-sm text-slate-400">
              Daily Grammar Workout – {currentLevel}
            </Text>

            <View className="mt-6 w-full flex-row gap-2.5">
              <View className="flex-1 items-center rounded-2xl bg-surface-elevated p-3">
                <Text className="text-xl font-extrabold text-slate-50">
                  {checkedKeys.size}
                </Text>
                <Text className="text-[11px] font-medium text-slate-400">
                  Rules Done
                </Text>
              </View>
              <View className="flex-1 items-center rounded-2xl bg-surface-elevated p-3">
                <Text className="text-xl font-extrabold text-green-400">
                  {sessionSavedCount}
                </Text>
                <Text className="text-[11px] font-medium text-slate-400">
                  Saved
                </Text>
              </View>
              <View className="flex-1 items-center rounded-2xl bg-surface-elevated p-3">
                <Text className="text-xl font-extrabold text-amber-400">
                  {elapsedMinutes}m
                </Text>
                <Text className="text-[11px] font-medium text-slate-400">
                  Elapsed
                </Text>
              </View>
            </View>

            <View className="mt-6 w-full gap-2.5">
              <Pressable
                onPress={() => void handleLogWorkout()}
                disabled={logged || logging}
                className="flex-row items-center justify-center gap-2 rounded-2xl py-3.5"
                style={{
                  backgroundColor: logged ? 'rgba(34, 197, 94, 0.2)' : '#F59E0B',
                  borderColor: logged ? COLORS.success : 'transparent',
                  borderWidth: logged ? 1 : 0,
                }}
              >
                <Ionicons
                  name={logged ? 'checkmark-circle' : 'flame'}
                  size={18}
                  color={logged ? '#4ADE80' : '#0B1120'}
                />
                <Text
                  className="text-sm font-bold"
                  style={{ color: logged ? '#4ADE80' : '#0B1120' }}
                >
                  {logged
                    ? 'Logged to Study Log'
                    : logging
                      ? 'Logging...'
                      : 'Log to Study Log'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => void initWorkout()}
                className="flex-row items-center justify-center gap-2 rounded-2xl border border-border-strong bg-surface-elevated py-3.5"
              >
                <Ionicons name="refresh" size={18} color="#F8FAFC" />
                <Text className="text-sm font-bold text-slate-100">
                  Start New Workout
                </Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      ) : currentCard && activeTheme ? (
        <KeyboardAvoidingView
          className="flex-1"
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            className="flex-1"
            contentContainerStyle={{
              paddingHorizontal: 20,
              paddingTop: 10,
              paddingBottom: 28,
            }}
            keyboardShouldPersistTaps="handled"
          >
            {/* Current Word Header Card */}
            <View
              className="mb-4 rounded-3xl bg-surface p-5"
              style={{
                borderWidth: 2,
                borderColor: activeTheme.border,
              }}
            >
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-2">
                  <ArticleBadge article={currentCard.article} size="md" />
                  <View className="rounded-full bg-surface-elevated px-2.5 py-1">
                    <Text className="text-[11px] font-bold text-slate-300">
                      {currentCard.level_tag}
                    </Text>
                  </View>
                </View>

                <View className="flex-row items-center gap-2">
                  <Pressable
                    onPress={() => setSwapModalVisible(true)}
                    className="flex-row items-center gap-1 rounded-full border border-border-strong bg-surface-elevated px-3 py-1.5"
                  >
                    <Ionicons
                      name="swap-vertical"
                      size={14}
                      color={COLORS.textSecondary}
                    />
                    <Text className="text-xs font-semibold text-slate-200">
                      Swap Word
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() =>
                      handleSpeak(
                        'word',
                        formatSpokenGerman(
                          currentCard.german_word,
                          currentCard.article
                        )
                      )
                    }
                    className="h-10 w-10 items-center justify-center rounded-full"
                    style={{
                      backgroundColor:
                        speakingKey === 'word'
                          ? activeTheme.tint
                          : COLORS.surfaceElevated,
                      borderColor:
                        speakingKey === 'word'
                          ? activeTheme.color
                          : COLORS.borderStrong,
                      borderWidth: 1,
                    }}
                    accessibilityLabel="Pronounce German word"
                  >
                    <Ionicons
                      name={
                        speakingKey === 'word'
                          ? 'volume-high'
                          : 'volume-medium-outline'
                      }
                      size={20}
                      color={
                        speakingKey === 'word'
                          ? activeTheme.color
                          : COLORS.textPrimary
                      }
                    />
                  </Pressable>
                </View>
              </View>

              <View className="mt-3">
                <Text
                  className="text-3xl font-extrabold tracking-tight"
                  style={{
                    color:
                      currentCard.article === 'none'
                        ? COLORS.textPrimary
                        : activeTheme.color,
                  }}
                >
                  {currentCard.article !== 'none'
                    ? `${currentCard.article} `
                    : ''}
                  {currentCard.german_word}
                </Text>
                <Text className="mt-1 text-base font-medium text-slate-200">
                  {currentCard.english_meaning}
                </Text>
                {currentCard.plural.length > 0 && (
                  <Text className="mt-1 text-xs text-slate-400">
                    Pl. {currentCard.plural}
                  </Text>
                )}
              </View>
            </View>

            {/* Cumulative Grammar Notice for B2/C1 */}
            {(currentLevel === 'B2' || currentLevel === 'C1') && (
              <View className="mb-3 flex-row items-center gap-2 rounded-2xl border border-border-subtle bg-surface px-3.5 py-2.5">
                <Ionicons
                  name="information-circle-outline"
                  size={16}
                  color={LEVEL_BADGE_STYLE[currentLevel].color}
                />
                <Text className="flex-1 text-xs text-slate-400">
                  Showing all cumulative A1–B1 rules in the starter set for{' '}
                  {currentLevel}.
                </Text>
              </View>
            )}

            {/* Rule Cards */}
            <Text className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Cumulative Rules ({applicableRules.length}) ·{' '}
              {currentCard.article === 'none' ? 'Verb / Adj / Phrase' : 'Noun'}
            </Text>

            <View className="gap-3">
              {applicableRules.map((rule) => {
                const key = makeRuleKey(currentCard.id, rule.id);
                const isDone = checkedKeys.has(key);
                const isExpanded = expandedRuleId === rule.id;
                const levelStyle = LEVEL_BADGE_STYLE[rule.level];
                const template = rule.buildTemplate(
                  currentCard.german_word,
                  currentCard.article
                );
                const savedForRule = cardSentences.filter(
                  (s) => s.rule_id === rule.id
                );
                const draft = drafts[key] ?? '';

                return (
                  <View
                    key={rule.id}
                    className="overflow-hidden rounded-2xl bg-surface"
                    style={{
                      borderWidth: isDone ? 1.5 : 1,
                      borderColor: isDone
                        ? 'rgba(34, 197, 94, 0.5)'
                        : isExpanded
                          ? levelStyle.border
                          : COLORS.borderSubtle,
                    }}
                  >
                    {/* Header Row */}
                    <View className="flex-row items-start p-4">
                      <Pressable
                        onPress={() => toggleRuleDone(currentCard.id, rule.id)}
                        hitSlop={8}
                        className="mr-3 mt-0.5 h-6 w-6 items-center justify-center rounded-full"
                        style={{
                          backgroundColor: isDone
                            ? 'rgba(34, 197, 94, 0.2)'
                            : COLORS.surfaceElevated,
                          borderColor: isDone
                            ? COLORS.success
                            : COLORS.borderStrong,
                          borderWidth: 1.5,
                        }}
                        accessibilityLabel={`Mark ${rule.title} done`}
                      >
                        {isDone && (
                          <Ionicons
                            name="checkmark"
                            size={14}
                            color={COLORS.success}
                          />
                        )}
                      </Pressable>

                      <Pressable
                        onPress={() =>
                          setExpandedRuleId(isExpanded ? null : rule.id)
                        }
                        className="flex-1"
                      >
                        <View className="flex-row items-center justify-between gap-2">
                          <View className="flex-1 flex-row flex-wrap items-center gap-2">
                            <View
                              className="rounded-md px-2 py-0.5"
                              style={{
                                backgroundColor: levelStyle.bg,
                                borderColor: levelStyle.border,
                                borderWidth: 1,
                              }}
                            >
                              <Text
                                className="text-[10px] font-bold"
                                style={{ color: levelStyle.color }}
                              >
                                {rule.level}
                              </Text>
                            </View>
                            <Text
                              className={`text-sm font-bold ${
                                isDone
                                  ? 'text-green-300'
                                  : 'text-slate-100'
                              }`}
                            >
                              {rule.title}
                            </Text>
                          </View>

                          <Ionicons
                            name={isExpanded ? 'chevron-up' : 'chevron-down'}
                            size={18}
                            color={COLORS.textMuted}
                          />
                        </View>

                        <Text className="mt-1.5 text-xs font-medium text-slate-400">
                          {rule.formula}
                        </Text>

                        {/* Dynamic Template Prompt */}
                        <View className="mt-2.5 rounded-xl bg-surface-elevated px-3 py-2.5">
                          <Text className="text-xs font-semibold text-slate-100">
                            {template.prompt}
                          </Text>
                        </View>
                      </Pressable>
                    </View>

                    {/* Expanded Input & Saved Sentences */}
                    {isExpanded && (
                      <View className="border-t border-border-subtle px-4 pb-4 pt-3">
                        <Text className="mb-2 text-xs leading-4 text-slate-400">
                          Tip: {rule.tip}
                        </Text>

                        <Pressable
                          onPress={() =>
                            handleSpeak(`ex:${key}`, template.example)
                          }
                          className="mb-3 flex-row items-center gap-2 rounded-xl border border-border-subtle bg-canvas px-3 py-2"
                        >
                          <Ionicons
                            name={
                              speakingKey === `ex:${key}`
                                ? 'volume-high'
                                : 'play-circle-outline'
                            }
                            size={16}
                            color={levelStyle.color}
                          />
                          <Text className="flex-1 text-xs italic text-slate-300">
                            {template.example}
                          </Text>
                        </Pressable>

                        <Text className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Your Sentence (Optional)
                        </Text>
                        <TextInput
                          value={draft}
                          onChangeText={(text) =>
                            setDrafts((prev) => ({ ...prev, [key]: text }))
                          }
                          placeholder="Write your own German sentence..."
                          placeholderTextColor="#475569"
                          multiline
                          numberOfLines={2}
                          textAlignVertical="top"
                          className="min-h-[68px] rounded-xl border border-border-strong bg-canvas px-3 py-2.5 text-sm text-slate-50"
                        />

                        <View className="mt-2.5 flex-row gap-2">
                          <Pressable
                            onPress={() =>
                              handleSpeak(`draft:${key}`, draft)
                            }
                            disabled={!draft.trim()}
                            className="flex-row items-center justify-center gap-1.5 rounded-xl border border-border-strong bg-surface-elevated px-3.5 py-2.5"
                            style={{ opacity: draft.trim() ? 1 : 0.45 }}
                          >
                            <Ionicons
                              name={
                                speakingKey === `draft:${key}`
                                  ? 'volume-high'
                                  : 'volume-medium-outline'
                              }
                              size={16}
                              color={COLORS.textPrimary}
                            />
                            <Text className="text-xs font-bold text-slate-100">
                              Listen
                            </Text>
                          </Pressable>

                          <Pressable
                            onPress={() =>
                              void handleSaveSentence(
                                currentCard,
                                rule.id,
                                rule.level
                              )
                            }
                            disabled={!draft.trim()}
                            className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl py-2.5"
                            style={{
                              backgroundColor: draft.trim()
                                ? levelStyle.color
                                : COLORS.surfaceElevated,
                              opacity: draft.trim() ? 1 : 0.5,
                            }}
                          >
                            <Ionicons
                              name="save-outline"
                              size={15}
                              color="#0B1120"
                            />
                            <Text className="text-xs font-bold text-slate-950">
                              Save Sentence
                            </Text>
                          </Pressable>
                        </View>

                        {/* Saved sentences for this word + rule */}
                        {savedForRule.length > 0 && (
                          <View className="mt-3 gap-2">
                            <Text className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                              Saved ({savedForRule.length})
                            </Text>
                            {savedForRule.map((entry) => (
                              <View
                                key={entry.id}
                                className="flex-row items-center gap-2 rounded-xl border border-border-subtle bg-canvas px-3 py-2"
                              >
                                <Pressable
                                  onPress={() =>
                                    handleSpeak(
                                      `saved:${entry.id}`,
                                      entry.user_sentence
                                    )
                                  }
                                  hitSlop={6}
                                >
                                  <Ionicons
                                    name={
                                      speakingKey === `saved:${entry.id}`
                                        ? 'volume-high'
                                        : 'play-circle'
                                    }
                                    size={18}
                                    color={activeTheme.color}
                                  />
                                </Pressable>
                                <Text className="flex-1 text-xs leading-4 text-slate-200">
                                  {entry.user_sentence}
                                </Text>
                                <Pressable
                                  onPress={() =>
                                    handleDeleteSentence(
                                      currentCard.id,
                                      entry.id
                                    )
                                  }
                                  hitSlop={6}
                                >
                                  <Ionicons
                                    name="trash-outline"
                                    size={14}
                                    color={COLORS.textMuted}
                                  />
                                </Pressable>
                              </View>
                            ))}
                          </View>
                        )}
                      </View>
                    )}

                    {/* Collapsed badge when sentences are already saved */}
                    {!isExpanded && savedForRule.length > 0 && (
                      <View className="flex-row items-center gap-1.5 border-t border-border-subtle/70 px-4 py-2">
                        <Ionicons
                          name="document-text-outline"
                          size={12}
                          color={activeTheme.color}
                        />
                        <Text className="text-[11px] font-medium text-slate-400">
                          {savedForRule.length} saved{' '}
                          {savedForRule.length === 1 ? 'sentence' : 'sentences'}
                        </Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          </ScrollView>

          {/* Queue Navigation Footer */}
          <View className="flex-row gap-3 border-t border-border-subtle bg-canvas px-5 py-3">
            <Pressable
              onPress={() => void goToIndex(currentIndex - 1)}
              disabled={currentIndex === 0}
              className="flex-1 flex-row items-center justify-center gap-1.5 rounded-2xl border border-border-strong bg-surface py-3.5"
              style={{ opacity: currentIndex === 0 ? 0.4 : 1 }}
            >
              <Ionicons name="chevron-back" size={18} color={COLORS.textPrimary} />
              <Text className="text-sm font-bold text-slate-100">Previous</Text>
            </Pressable>

            <Pressable
              onPress={() => void goToIndex(currentIndex + 1)}
              className="flex-1 flex-row items-center justify-center gap-1.5 rounded-2xl py-3.5"
              style={{
                backgroundColor:
                  currentIndex === queue.length - 1
                    ? COLORS.success
                    : COLORS.accent,
              }}
            >
              <Text className="text-sm font-bold text-white">
                {currentIndex === queue.length - 1
                  ? 'Finish Workout'
                  : 'Next Word'}
              </Text>
              <Ionicons
                name={
                  currentIndex === queue.length - 1
                    ? 'checkmark-circle'
                    : 'chevron-forward'
                }
                size={18}
                color="#FFFFFF"
              />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      ) : null}

      {/* Swap Word Modal */}
      <Modal
        visible={swapModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setSwapModalVisible(false)}
      >
        <View className="flex-1 justify-end bg-black/70">
          <View className="max-h-[75%] rounded-t-3xl border-t border-border-strong bg-canvas pb-8 pt-4">
            <View className="flex-row items-center justify-between px-5 pb-3">
              <Text className="text-lg font-extrabold text-slate-50">
                Swap Word
              </Text>
              <Pressable
                onPress={() => setSwapModalVisible(false)}
                hitSlop={8}
                className="h-8 w-8 items-center justify-center rounded-full bg-surface-elevated"
              >
                <Ionicons name="close" size={18} color={COLORS.textPrimary} />
              </Pressable>
            </View>

            <View className="px-5 pb-3">
              <View className="flex-row items-center rounded-2xl border border-border-subtle bg-surface px-3.5">
                <Ionicons name="search" size={16} color={COLORS.textMuted} />
                <TextInput
                  value={swapSearch}
                  onChangeText={setSwapSearch}
                  placeholder="Search vocabulary..."
                  placeholderTextColor="#475569"
                  autoCapitalize="none"
                  className="flex-1 py-2.5 pl-2 text-sm text-slate-50"
                />
              </View>
            </View>

            <FlatList
              data={filteredSwapWords}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
              renderItem={({ item }) => {
                const theme = ARTICLE_THEME[item.article];
                return (
                  <Pressable
                    onPress={() => void handleSwapWord(item)}
                    className="flex-row items-center justify-between rounded-2xl border border-border-subtle bg-surface p-3.5"
                  >
                    <View className="flex-row items-center gap-2.5">
                      <View
                        className="h-8 w-1 rounded-full"
                        style={{ backgroundColor: theme.color }}
                      />
                      <View>
                        <View className="flex-row items-center gap-2">
                          <ArticleBadge article={item.article} size="sm" />
                          <Text className="text-sm font-bold text-slate-50">
                            {item.german_word}
                          </Text>
                        </View>
                        <Text className="mt-0.5 text-xs text-slate-400">
                          {item.english_meaning}
                        </Text>
                      </View>
                    </View>
                    <Text className="text-[11px] font-bold text-slate-500">
                      {item.level_tag}
                    </Text>
                  </Pressable>
                );
              }}
              ListEmptyComponent={
                <View className="items-center py-8">
                  <Text className="text-sm text-slate-400">
                    No other vocabulary words found.
                  </Text>
                </View>
              }
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
