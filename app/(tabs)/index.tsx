import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import * as Haptics from 'expo-haptics';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ArticleBadge } from '@/src/components/ArticleBadge';
import {
  getGrammarRuleById,
  LEVEL_BADGE_STYLE,
} from '@/src/constants/grammarRules';
import {
  ARTICLE_THEME,
  COLORS,
  RATING_META,
} from '@/src/constants/theme';
import { getSentencesForVocab } from '@/src/db/grammarRepo';
import { getStudyStats } from '@/src/db/logRepo';
import {
  getAllVocabCards,
  getDueVocabCards,
  getVocabStats,
  reviewVocabCard,
} from '@/src/db/vocabRepo';
import type {
  GrammarSentence,
  Rating,
  VocabCard,
  VocabStats,
} from '@/src/types';
import { previewInterval } from '@/src/utils/sm2';
import { formatSpokenGerman, speakGerman, stopSpeaking } from '@/src/utils/tts';

const RATINGS: Rating[] = ['again', 'hard', 'good', 'easy'];

export default function ReviewScreen() {
  const db = useSQLiteContext();
  const [queue, setQueue] = useState<VocabCard[]>([]);
  const [sessionTotal, setSessionTotal] = useState(0);
  const [sessionReviewed, setSessionReviewed] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [showArticleHint, setShowArticleHint] = useState(false);
  const [promptMode, setPromptMode] = useState<'de' | 'en'>('de');
  const [practiceMode, setPracticeMode] = useState(false);
  const [speakingTarget, setSpeakingTarget] = useState<string | null>(null);
  const [savedSentences, setSavedSentences] = useState<GrammarSentence[]>([]);
  const [streak, setStreak] = useState(0);
  const [vocabStats, setVocabStats] = useState<VocabStats>({
    total: 0,
    dueToday: 0,
    mastered: 0,
  });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const scaleAnim = useRef(new Animated.Value(1)).current;
  const revealAnim = useRef(new Animated.Value(0)).current;

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [due, stats, studyStats] = await Promise.all([
        getDueVocabCards(db),
        getVocabStats(db),
        getStudyStats(db),
      ]);
      setQueue(due);
      setSessionTotal(due.length);
      setSessionReviewed(0);
      setVocabStats(stats);
      setStreak(studyStats.currentStreak);
      setPracticeMode(false);
      setRevealed(false);
      revealAnim.setValue(0);
      if (due[0]) {
        const sentences = await getSentencesForVocab(db, due[0].id);
        setSavedSentences(sentences);
      } else {
        setSavedSentences([]);
      }
    } finally {
      setLoading(false);
    }
  }, [db, revealAnim]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
      return () => {
        stopSpeaking();
      };
    }, [loadData])
  );

  const currentCard = queue[0] ?? null;

  useEffect(() => {
    let active = true;
    if (!currentCard) {
      setSavedSentences([]);
      return;
    }
    void getSentencesForVocab(db, currentCard.id).then((rows) => {
      if (active) setSavedSentences(rows);
    });
    return () => {
      active = false;
    };
  }, [db, currentCard?.id]);

  function handleReveal() {
    if (revealed || !currentCard) return;
    setRevealed(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Animated.parallel([
      Animated.spring(revealAnim, {
        toValue: 1,
        useNativeDriver: true,
        tension: 90,
        friction: 9,
      }),
      Animated.sequence([
        Animated.timing(scaleAnim, {
          toValue: 0.975,
          duration: 70,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          useNativeDriver: true,
          tension: 120,
          friction: 7,
        }),
      ]),
    ]).start();
  }

  function handleSpeakWord(card: VocabCard) {
    const text = formatSpokenGerman(card.german_word, card.article);
    speakGerman(text, {
      onStart: () => setSpeakingTarget('word'),
      onDone: () => setSpeakingTarget(null),
    });
  }

  function handleSpeakExample(sentence: string) {
    speakGerman(sentence, {
      onStart: () => setSpeakingTarget('example'),
      onDone: () => setSpeakingTarget(null),
    });
  }

  async function handleRate(rating: Rating) {
    if (!currentCard || submitting) return;
    setSubmitting(true);
    stopSpeaking();

    try {
      void Haptics.impactAsync(
        rating === 'again'
          ? Haptics.ImpactFeedbackStyle.Heavy
          : Haptics.ImpactFeedbackStyle.Medium
      );

      if (!practiceMode) {
        await reviewVocabCard(db, currentCard, rating);
      }

      // Transition card out cleanly before advancing queue.
      await new Promise<void>((resolve) => {
        Animated.timing(scaleAnim, {
          toValue: 0.95,
          duration: 100,
          useNativeDriver: true,
        }).start(() => resolve());
      });

      const remaining = queue.slice(1);
      // In practice mode, cycle "Again" back to the end of the queue.
      if (practiceMode && rating === 'again') {
        remaining.push(currentCard);
      } else {
        setSessionReviewed((prev) => prev + 1);
      }

      setQueue(remaining);
      setRevealed(false);
      revealAnim.setValue(0);

      if (!practiceMode) {
        const stats = await getVocabStats(db);
        setVocabStats(stats);
      }

      scaleAnim.setValue(0.96);
      Animated.spring(scaleAnim, {
        toValue: 1,
        useNativeDriver: true,
        tension: 100,
        friction: 8,
      }).start();
    } finally {
      setSubmitting(false);
    }
  }

  async function startPracticeAll() {
    const allCards = await getAllVocabCards(db);
    if (allCards.length === 0) return;
    const shuffled = [...allCards].sort(() => Math.random() - 0.5);
    setQueue(shuffled);
    setSessionTotal(shuffled.length);
    setSessionReviewed(0);
    setPracticeMode(true);
    setRevealed(false);
    revealAnim.setValue(0);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }

  const progress =
    sessionTotal > 0 ? Math.min(1, sessionReviewed / sessionTotal) : 0;

  const activeTheme = currentCard ? ARTICLE_THEME[currentCard.article] : null;
  const shouldShowArticleOnFront =
    revealed || showArticleHint || currentCard?.article === 'none';

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 pb-3 pt-2">
        <View>
          <Text className="text-2xl font-extrabold tracking-tight text-slate-50">
            DeutschLog
          </Text>
          <Text className="text-xs font-medium text-slate-400">
            {practiceMode
              ? 'Practice mode (schedule unchanged)'
              : `${vocabStats.dueToday} due · ${vocabStats.total} words`}
          </Text>
        </View>
        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={() => router.push('/(tabs)/log')}
            className="flex-row items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1.5"
          >
            <Ionicons name="flame" size={14} color={COLORS.streak} />
            <Text className="text-xs font-bold text-amber-400">{streak}d</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/add-word')}
            className="h-9 w-9 items-center justify-center rounded-full bg-surface-elevated"
            accessibilityLabel="Add vocabulary word"
          >
            <Ionicons name="add" size={22} color={COLORS.textPrimary} />
          </Pressable>
        </View>
      </View>

      {/* Progress Bar */}
      {sessionTotal > 0 && (
        <View className="px-5 pb-3">
          <View className="mb-1.5 flex-row items-center justify-between">
            <Text className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {practiceMode ? 'Practice Session' : 'Daily Review'}
            </Text>
            <Text className="text-[11px] font-bold text-slate-300">
              {sessionReviewed} / {sessionTotal}
            </Text>
          </View>
          <View className="h-1.5 w-full overflow-hidden rounded-full bg-surface-elevated">
            <View
              className="h-full rounded-full"
              style={{
                width: `${Math.round(progress * 100)}%`,
                backgroundColor: practiceMode ? COLORS.streak : COLORS.accent,
              }}
            />
          </View>
        </View>
      )}

      {/* Main Content */}
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <Text className="text-sm text-slate-400">Loading flashcards...</Text>
        </View>
      ) : currentCard && activeTheme ? (
        <View className="flex-1 justify-between px-5 pb-4">
          {/* Prompt direction, hint toggle & Edit button row */}
          <View className="mb-2 flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-2">
              <Pressable
                onPress={() => {
                  setPromptMode((prev) => (prev === 'de' ? 'en' : 'de'));
                  setRevealed(false);
                  revealAnim.setValue(0);
                  void Haptics.selectionAsync();
                }}
                className="flex-row items-center gap-1 rounded-full border border-border-subtle bg-surface px-3 py-1.5"
              >
                <Ionicons
                  name="swap-horizontal"
                  size={13}
                  color={COLORS.accent}
                />
                <Text className="text-xs font-bold text-slate-200">
                  {promptMode === 'de' ? 'DE → EN' : 'EN → DE'}
                </Text>
              </Pressable>

              {promptMode === 'de' && (
                <Pressable
                  onPress={() => setShowArticleHint((prev) => !prev)}
                  className="flex-row items-center gap-1.5 rounded-full border border-border-subtle bg-surface px-3 py-1.5"
                >
                  <Ionicons
                    name={showArticleHint ? 'eye' : 'eye-off-outline'}
                    size={14}
                    color={
                      showArticleHint ? activeTheme.color : COLORS.textSecondary
                    }
                  />
                  <Text className="text-xs font-medium text-slate-300">
                    {showArticleHint ? 'Gender shown' : 'Gender hidden'}
                  </Text>
                </Pressable>
              )}
            </View>

            <Pressable
              onPress={() => router.push(`/add-word?id=${currentCard.id}`)}
              className="flex-row items-center gap-1 rounded-full bg-surface px-3 py-1.5"
            >
              <Ionicons
                name="create-outline"
                size={14}
                color={COLORS.textSecondary}
              />
              <Text className="text-xs font-medium text-slate-400">Edit</Text>
            </Pressable>
          </View>

          {/* Flashcard */}
          <ScrollView
            className="flex-1"
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
            showsVerticalScrollIndicator={false}
          >
            <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
              <Pressable
                onPress={handleReveal}
                className="min-h-[340px] justify-between rounded-3xl bg-surface p-6"
                style={{
                  borderWidth: revealed ? 2.5 : 1.5,
                  borderColor: revealed
                    ? activeTheme.color
                    : promptMode === 'de' &&
                        showArticleHint &&
                        currentCard.article !== 'none'
                      ? activeTheme.border
                      : COLORS.borderStrong,
                  shadowColor: revealed ? activeTheme.color : '#000',
                  shadowOpacity: revealed ? 0.25 : 0.15,
                  shadowRadius: 16,
                  shadowOffset: { width: 0, height: 8 },
                  elevation: revealed ? 8 : 3,
                }}
              >
                {/* Top Card Metadata */}
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-2">
                    {revealed ||
                    (promptMode === 'de' && shouldShowArticleOnFront) ? (
                      <ArticleBadge article={currentCard.article} size="md" />
                    ) : (
                      <View className="rounded-full border border-slate-600 bg-surface-elevated px-2.5 py-1">
                        <Text className="text-xs font-bold tracking-wider text-slate-300">
                          {promptMode === 'en' ? 'EN → DE' : 'der / die / das ?'}
                        </Text>
                      </View>
                    )}
                    <View className="rounded-full bg-surface-elevated px-2.5 py-1">
                      <Text className="text-[11px] font-bold text-slate-300">
                        {currentCard.level_tag}
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    onPress={() => handleSpeakWord(currentCard)}
                    hitSlop={10}
                    className="h-11 w-11 items-center justify-center rounded-full"
                    style={{
                      backgroundColor:
                        speakingTarget === 'word'
                          ? activeTheme.tint
                          : COLORS.surfaceElevated,
                      borderColor:
                        speakingTarget === 'word'
                          ? activeTheme.color
                          : COLORS.borderStrong,
                      borderWidth: 1,
                    }}
                    accessibilityLabel="Pronounce German word"
                  >
                    <Ionicons
                      name={
                        speakingTarget === 'word'
                          ? 'volume-high'
                          : 'volume-medium-outline'
                      }
                      size={22}
                      color={
                        speakingTarget === 'word'
                          ? activeTheme.color
                          : COLORS.textPrimary
                      }
                    />
                  </Pressable>
                </View>

                {/* Center Word Display */}
                <View className="my-8 items-center">
                  {promptMode === 'en' && !revealed ? (
                    <>
                      <Text className="mb-2 text-xs font-semibold uppercase tracking-widest text-slate-400">
                        Translate to German
                      </Text>
                      <Text className="text-center text-3xl font-extrabold tracking-tight text-slate-50">
                        {currentCard.english_meaning}
                      </Text>
                    </>
                  ) : (
                    <>
                      {revealed && currentCard.article !== 'none' && (
                        <Text
                          className="mb-1 text-xl font-bold tracking-wide"
                          style={{ color: activeTheme.color }}
                        >
                          {currentCard.article}
                        </Text>
                      )}
                      <Text
                        className="text-center text-4xl font-extrabold tracking-tight text-slate-50"
                        style={
                          revealed && currentCard.article !== 'none'
                            ? { color: activeTheme.color }
                            : undefined
                        }
                      >
                        {currentCard.german_word}
                      </Text>
                      {revealed && currentCard.plural.length > 0 && (
                        <Text className="mt-2 text-sm font-medium text-slate-400">
                          Pl.{' '}
                          <Text className="font-semibold text-slate-200">
                            {currentCard.plural}
                          </Text>
                        </Text>
                      )}
                    </>
                  )}
                </View>

                {/* Revealed Answer Section */}
                {revealed ? (
                  <Animated.View
                    style={{
                      opacity: revealAnim,
                      transform: [
                        {
                          translateY: revealAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [10, 0],
                          }),
                        },
                      ],
                    }}
                    className="border-t border-border-subtle pt-4"
                  >
                    <Text className="text-center text-2xl font-bold text-slate-100">
                      {currentCard.english_meaning}
                    </Text>

                    {currentCard.example_sentence.length > 0 && (
                      <Pressable
                        onPress={() =>
                          handleSpeakExample(currentCard.example_sentence)
                        }
                        className="mt-4 flex-row items-center gap-3 rounded-2xl bg-surface-elevated px-4 py-3"
                      >
                        <Ionicons
                          name={
                            speakingTarget === 'example'
                              ? 'volume-high'
                              : 'play-circle'
                          }
                          size={22}
                          color={activeTheme.color}
                        />
                        <Text className="flex-1 text-sm leading-5 text-slate-200">
                          {currentCard.example_sentence}
                        </Text>
                      </Pressable>
                    )}

                    {savedSentences.length > 0 && (
                      <View className="mt-3 gap-1.5">
                        <Text className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          Grammar Workout Sentences
                        </Text>
                        {savedSentences.slice(0, 3).map((entry) => {
                          const rule = getGrammarRuleById(entry.rule_id);
                          const badge = LEVEL_BADGE_STYLE[entry.level_tag];
                          const targetKey = `gs:${entry.id}`;
                          return (
                            <Pressable
                              key={entry.id}
                              onPress={() =>
                                speakGerman(entry.user_sentence, {
                                  onStart: () => setSpeakingTarget(targetKey),
                                  onDone: () => setSpeakingTarget(null),
                                })
                              }
                              className="flex-row items-center gap-2 rounded-xl border border-border-subtle bg-canvas/70 px-3 py-2"
                            >
                              <Ionicons
                                name={
                                  speakingTarget === targetKey
                                    ? 'volume-high'
                                    : 'play-circle-outline'
                                }
                                size={16}
                                color={badge.color}
                              />
                              <View className="flex-1">
                                <Text className="text-xs leading-4 text-slate-200">
                                  {entry.user_sentence}
                                </Text>
                                {rule && (
                                  <Text
                                    className="mt-0.5 text-[10px] font-semibold"
                                    style={{ color: badge.color }}
                                  >
                                    {entry.level_tag} · {rule.title}
                                  </Text>
                                )}
                              </View>
                            </Pressable>
                          );
                        })}
                      </View>
                    )}

                    <View className="mt-3 flex-row justify-center gap-4">
                      <Text className="text-[11px] font-medium text-slate-500">
                        EF {currentCard.easiness_factor.toFixed(2)}
                      </Text>
                      <Text className="text-[11px] font-medium text-slate-500">
                        Reps {currentCard.repetitions}
                      </Text>
                      <Text className="text-[11px] font-medium text-slate-500">
                        Prev {currentCard.interval_days}d
                      </Text>
                    </View>
                  </Animated.View>
                ) : (
                  <View className="items-center border-t border-border-subtle pt-4">
                    <Text className="text-sm font-medium text-slate-400">
                      {promptMode === 'en'
                        ? 'Tap card to reveal German word & gender'
                        : 'Tap card to reveal gender & meaning'}
                    </Text>
                  </View>
                )}
              </Pressable>
            </Animated.View>
          </ScrollView>

          {/* Bottom Controls: Reveal OR SM-2 Rating Bar */}
          <View className="mt-4">
            {!revealed ? (
              <Pressable
                onPress={handleReveal}
                className="items-center rounded-2xl bg-blue-500 py-4"
              >
                <Text className="text-base font-bold text-white">
                  Show Answer
                </Text>
              </Pressable>
            ) : (
              <View>
                <Text className="mb-2 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {practiceMode
                    ? 'How well did you know it? (Not saved)'
                    : 'Rate your recall'}
                </Text>
                <View className="flex-row gap-2">
                  {RATINGS.map((rating) => {
                    const meta = RATING_META[rating];
                    const intervalLabel = practiceMode
                      ? rating === 'again'
                        ? 'Loop'
                        : 'Next'
                      : previewInterval(currentCard, rating);

                    return (
                      <Pressable
                        key={rating}
                        disabled={submitting}
                        onPress={() => void handleRate(rating)}
                        className="flex-1 items-center rounded-2xl py-3"
                        style={{
                          backgroundColor: meta.bg,
                          borderColor: meta.border,
                          borderWidth: 1,
                        }}
                      >
                        <Text
                          className="text-sm font-bold"
                          style={{ color: meta.color }}
                        >
                          {meta.label}
                        </Text>
                        <Text className="mt-0.5 text-[11px] font-semibold text-slate-300">
                          {intervalLabel}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
          </View>
        </View>
      ) : (
        /* Empty / All Done State */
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
            <View className="mb-4 h-16 w-16 items-center justify-center rounded-full bg-green-500/15">
              <Ionicons
                name={vocabStats.total === 0 ? 'book-outline' : 'checkmark-done'}
                size={34}
                color={COLORS.success}
              />
            </View>
            <Text className="text-center text-2xl font-extrabold text-slate-50">
              {vocabStats.total === 0 ? 'No Words Yet' : 'Alles erledigt!'}
            </Text>
            <Text className="mt-2 text-center text-sm leading-5 text-slate-400">
              {vocabStats.total === 0
                ? 'Add your first German vocabulary card to start your offline spaced repetition deck.'
                : sessionReviewed > 0
                  ? `You reviewed ${sessionReviewed} card${sessionReviewed === 1 ? '' : 's'} in this session. Come back tomorrow for your next due words.`
                  : 'All caught up for today! You can log a study session or practice ahead without changing your schedule.'}
            </Text>

            {/* Quick Stats Row */}
            <View className="mt-6 w-full flex-row gap-2.5">
              <View className="flex-1 items-center rounded-2xl bg-surface-elevated p-3">
                <Text className="text-xl font-extrabold text-slate-50">
                  {vocabStats.total}
                </Text>
                <Text className="text-[11px] font-medium text-slate-400">
                  Total
                </Text>
              </View>
              <View className="flex-1 items-center rounded-2xl bg-surface-elevated p-3">
                <Text className="text-xl font-extrabold text-green-400">
                  {vocabStats.mastered}
                </Text>
                <Text className="text-[11px] font-medium text-slate-400">
                  Mastered
                </Text>
              </View>
              <View className="flex-1 items-center rounded-2xl bg-surface-elevated p-3">
                <Text className="text-xl font-extrabold text-amber-400">
                  {streak}d
                </Text>
                <Text className="text-[11px] font-medium text-slate-400">
                  Streak
                </Text>
              </View>
            </View>

            <View className="mt-6 w-full gap-2.5">
              {vocabStats.total > 0 && (
                <Pressable
                  onPress={() => void startPracticeAll()}
                  className="flex-row items-center justify-center gap-2 rounded-2xl bg-blue-500 py-3.5"
                >
                  <Ionicons name="shuffle" size={18} color="#FFFFFF" />
                  <Text className="text-sm font-bold text-white">
                    Practice All Words
                  </Text>
                </Pressable>
              )}
              <Pressable
                onPress={() => router.push('/add-word')}
                className="flex-row items-center justify-center gap-2 rounded-2xl border border-border-strong bg-surface-elevated py-3.5"
              >
                <Ionicons name="add-circle-outline" size={18} color="#F8FAFC" />
                <Text className="text-sm font-bold text-slate-100">
                  Add Vocabulary Word
                </Text>
              </Pressable>
              <Pressable
                onPress={() => router.push('/add-log')}
                className="flex-row items-center justify-center gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 py-3.5"
              >
                <Ionicons name="flame-outline" size={18} color="#FBBF24" />
                <Text className="text-sm font-bold text-amber-400">
                  Log Study Session
                </Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
