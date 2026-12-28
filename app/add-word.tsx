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
  getGrammarRuleById,
  LEVEL_BADGE_STYLE,
} from '@/src/constants/grammarRules';
import {
  ARTICLE_THEME,
  ARTICLES,
  COLORS,
  LEVEL_TAGS,
} from '@/src/constants/theme';
import {
  deleteGrammarSentence,
  getSentencesForVocab,
} from '@/src/db/grammarRepo';
import {
  createVocabCard,
  deleteVocabCard,
  getVocabCardById,
  resetVocabProgress,
  updateVocabCard,
} from '@/src/db/vocabRepo';
import type {
  Article,
  GrammarSentence,
  LevelTag,
  VocabCard,
} from '@/src/types';
import { formatDueLabel } from '@/src/utils/dates';
import { formatSpokenGerman, speakGerman, stopSpeaking } from '@/src/utils/tts';

export default function AddWordModal() {
  const db = useSQLiteContext();
  const params = useLocalSearchParams<{ id?: string }>();
  const editId = params.id ? Number(params.id) : null;
  const isEditing = editId !== null && Number.isFinite(editId);

  const [existingCard, setExistingCard] = useState<VocabCard | null>(null);
  const [article, setArticle] = useState<Article>('der');
  const [germanWord, setGermanWord] = useState('');
  const [plural, setPlural] = useState('');
  const [englishMeaning, setEnglishMeaning] = useState('');
  const [exampleSentence, setExampleSentence] = useState('');
  const [levelTag, setLevelTag] = useState<LevelTag>('A1');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [savedSentences, setSavedSentences] = useState<GrammarSentence[]>([]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!isEditing || editId === null) return;

    void Promise.all([
      getVocabCardById(db, editId),
      getSentencesForVocab(db, editId),
    ]).then(([card, sentences]) => {
      if (!active) return;
      setSavedSentences(sentences);
      if (!card) return;
      setExistingCard(card);
      setArticle(card.article);
      setGermanWord(card.german_word);
      setPlural(card.plural);
      setEnglishMeaning(card.english_meaning);
      setExampleSentence(card.example_sentence);
      setLevelTag(card.level_tag);
    });

    return () => {
      active = false;
    };
  }, [db, editId, isEditing]);

  const activeTheme = ARTICLE_THEME[article];

  async function handleSave() {
    const trimmedWord = germanWord.trim();
    const trimmedMeaning = englishMeaning.trim();

    if (!trimmedWord) {
      setError('Please enter the German word or phrase.');
      return;
    }
    if (!trimmedMeaning) {
      setError('Please enter the English meaning.');
      return;
    }

    setError('');
    setSaving(true);

    try {
      const payload = {
        article,
        german_word: trimmedWord,
        plural: article === 'none' ? '' : plural.trim(),
        english_meaning: trimmedMeaning,
        example_sentence: exampleSentence.trim(),
        level_tag: levelTag,
      };

      if (isEditing && editId !== null) {
        await updateVocabCard(db, editId, payload);
      } else {
        await createVocabCard(db, payload);
      }

      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch {
      setError('Could not save this card. Please try again.');
      setSaving(false);
    }
  }

  function handlePreviewAudio() {
    const text = formatSpokenGerman(germanWord, article);
    if (!text) return;
    speakGerman(text, {
      onStart: () => setSpeaking(true),
      onDone: () => setSpeaking(false),
    });
  }

  function handlePreviewExample() {
    if (!exampleSentence.trim()) return;
    speakGerman(exampleSentence.trim(), {
      onStart: () => setSpeaking(true),
      onDone: () => setSpeaking(false),
    });
  }

  function handleResetProgress() {
    if (!isEditing || editId === null) return;
    Alert.alert(
      'Reset SM-2 Progress',
      'This will reset interval and repetitions back to 0 and make the card due today.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
            await resetVocabProgress(db, editId);
            const refreshed = await getVocabCardById(db, editId);
            setExistingCard(refreshed);
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          },
        },
      ]
    );
  }

  function handleDelete() {
    if (!isEditing || editId === null) return;
    Alert.alert(
      'Delete Card',
      `Remove "${germanWord.trim() || 'this word'}" from your vocabulary?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteVocabCard(db, editId);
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
          title: isEditing ? 'Edit Vocabulary' : 'Add Vocabulary',
          headerRight: () => (
            <Pressable
              onPress={handleSave}
              disabled={saving}
              className="rounded-lg px-3 py-1.5"
              style={{ backgroundColor: activeTheme.tint }}
            >
              <Text
                className="text-sm font-bold"
                style={{ color: activeTheme.color }}
              >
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
        {/* Article selector */}
        <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Article / Word Type
        </Text>
        <View className="mb-5 flex-row gap-2.5">
          {ARTICLES.map((item) => {
            const theme = ARTICLE_THEME[item];
            const selected = article === item;
            return (
              <Pressable
                key={item}
                onPress={() => {
                  setArticle(item);
                  void Haptics.selectionAsync();
                }}
                className="flex-1 items-center rounded-xl py-3"
                style={{
                  backgroundColor: selected ? theme.tint : COLORS.surface,
                  borderColor: selected ? theme.color : COLORS.borderSubtle,
                  borderWidth: selected ? 2 : 1,
                }}
              >
                <Text
                  className="text-sm font-bold"
                  style={{
                    color: selected ? theme.color : COLORS.textSecondary,
                  }}
                >
                  {item === 'none' ? 'None' : item}
                </Text>
                <Text className="mt-0.5 text-[10px] text-slate-500">
                  {item === 'none' ? 'Verb/Adj' : theme.genderLabel.slice(0, 4)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* German word */}
        <View className="mb-4">
          <View className="mb-1.5 flex-row items-center justify-between">
            <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              German Word *
            </Text>
            {germanWord.trim().length > 0 && (
              <Pressable
                onPress={handlePreviewAudio}
                className="flex-row items-center gap-1 rounded-full bg-surface-elevated px-2.5 py-1"
              >
                <Ionicons
                  name={speaking ? 'volume-high' : 'volume-medium-outline'}
                  size={14}
                  color={activeTheme.color}
                />
                <Text
                  className="text-[11px] font-semibold"
                  style={{ color: activeTheme.color }}
                >
                  Listen
                </Text>
              </Pressable>
            )}
          </View>
          <TextInput
            value={germanWord}
            onChangeText={setGermanWord}
            placeholder={
              article === 'none' ? 'e.g. sprechen, schnell' : 'e.g. Tisch, Buch'
            }
            placeholderTextColor="#475569"
            autoCapitalize={article === 'none' ? 'none' : 'words'}
            autoCorrect={false}
            className="rounded-xl bg-surface px-4 py-3.5 text-base font-medium text-slate-50"
            style={{
              borderColor:
                germanWord.trim().length > 0
                  ? activeTheme.border
                  : COLORS.borderSubtle,
              borderWidth: 1,
            }}
          />
        </View>

        {/* Plural form (nouns only) */}
        {article !== 'none' && (
          <View className="mb-4">
            <Text className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Plural Form
            </Text>
            <TextInput
              value={plural}
              onChangeText={setPlural}
              placeholder="e.g. die Tische, die Bücher"
              placeholderTextColor="#475569"
              autoCorrect={false}
              className="rounded-xl border border-border-subtle bg-surface px-4 py-3.5 text-base text-slate-50"
            />
          </View>
        )}

        {/* English meaning */}
        <View className="mb-4">
          <Text className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
            English Meaning *
          </Text>
          <TextInput
            value={englishMeaning}
            onChangeText={setEnglishMeaning}
            placeholder="e.g. table, to speak"
            placeholderTextColor="#475569"
            className="rounded-xl border border-border-subtle bg-surface px-4 py-3.5 text-base text-slate-50"
          />
        </View>

        {/* Level Tag */}
        <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
          CEFR Level
        </Text>
        <View className="mb-5 flex-row gap-2">
          {LEVEL_TAGS.map((level) => {
            const selected = levelTag === level;
            return (
              <Pressable
                key={level}
                onPress={() => {
                  setLevelTag(level);
                  void Haptics.selectionAsync();
                }}
                className="flex-1 items-center rounded-xl py-2.5"
                style={{
                  backgroundColor: selected
                    ? COLORS.surfaceElevated
                    : COLORS.surface,
                  borderColor: selected
                    ? COLORS.textPrimary
                    : COLORS.borderSubtle,
                  borderWidth: 1,
                }}
              >
                <Text
                  className={`text-sm font-bold ${
                    selected ? 'text-slate-50' : 'text-slate-400'
                  }`}
                >
                  {level}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Example sentence */}
        <View className="mb-5">
          <View className="mb-1.5 flex-row items-center justify-between">
            <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Example Sentence
            </Text>
            {exampleSentence.trim().length > 0 && (
              <Pressable
                onPress={handlePreviewExample}
                className="flex-row items-center gap-1 rounded-full bg-surface-elevated px-2.5 py-1"
              >
                <Ionicons
                  name="play-circle-outline"
                  size={14}
                  color={COLORS.textSecondary}
                />
                <Text className="text-[11px] font-semibold text-slate-300">
                  Play
                </Text>
              </Pressable>
            )}
          </View>
          <TextInput
            value={exampleSentence}
            onChangeText={setExampleSentence}
            placeholder="e.g. Das Buch liegt auf dem Tisch."
            placeholderTextColor="#475569"
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            className="min-h-[88px] rounded-xl border border-border-subtle bg-surface px-4 py-3.5 text-base text-slate-50"
          />
        </View>

        {error.length > 0 && (
          <View className="mb-4 flex-row items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5">
            <Ionicons name="alert-circle" size={18} color="#F87171" />
            <Text className="flex-1 text-sm text-red-300">{error}</Text>
          </View>
        )}

        {/* Primary save button */}
        <Pressable
          onPress={handleSave}
          disabled={saving}
          className="items-center rounded-2xl py-4"
          style={{
            backgroundColor: activeTheme.color,
            opacity: saving ? 0.6 : 1,
          }}
        >
          <Text className="text-base font-bold text-white">
            {saving
              ? 'Saving...'
              : isEditing
                ? 'Save Changes'
                : 'Add to Vocabulary'}
          </Text>
        </Pressable>

        {/* Edit-only SM-2 stats & destructive controls */}
        {isEditing && existingCard && (
          <View className="mt-8 rounded-2xl border border-border-subtle bg-surface p-4">
            <Text className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
              SM-2 Review Schedule
            </Text>
            <View className="flex-row justify-between">
              <View className="flex-1">
                <Text className="text-xs text-slate-500">Ease</Text>
                <Text className="mt-0.5 text-base font-bold text-slate-100">
                  {existingCard.easiness_factor.toFixed(2)}
                </Text>
              </View>
              <View className="flex-1">
                <Text className="text-xs text-slate-500">Interval</Text>
                <Text className="mt-0.5 text-base font-bold text-slate-100">
                  {existingCard.interval_days}d
                </Text>
              </View>
              <View className="flex-1">
                <Text className="text-xs text-slate-500">Reps</Text>
                <Text className="mt-0.5 text-base font-bold text-slate-100">
                  {existingCard.repetitions}
                </Text>
              </View>
              <View className="flex-1">
                <Text className="text-xs text-slate-500">Next</Text>
                <Text className="mt-0.5 text-sm font-bold text-slate-100">
                  {formatDueLabel(existingCard.next_review_date).label}
                </Text>
              </View>
            </View>

            <View className="mt-4 flex-row gap-3">
              <Pressable
                onPress={handleResetProgress}
                className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-border-strong bg-surface-elevated py-2.5"
              >
                <Ionicons name="refresh" size={16} color="#FBBF24" />
                <Text className="text-sm font-semibold text-amber-400">
                  Reset Progress
                </Text>
              </Pressable>
              <Pressable
                onPress={handleDelete}
                className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/10 py-2.5"
              >
                <Ionicons name="trash-outline" size={16} color="#F87171" />
                <Text className="text-sm font-semibold text-red-400">
                  Delete Card
                </Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* Saved Grammar Workout sentences (edit mode) */}
        {isEditing && savedSentences.length > 0 && (
          <View className="mt-4 rounded-2xl border border-border-subtle bg-surface p-4">
            <Text className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Saved Grammar Sentences ({savedSentences.length})
            </Text>
            <View className="gap-2.5">
              {savedSentences.map((entry) => {
                const rule = getGrammarRuleById(entry.rule_id);
                const badge = LEVEL_BADGE_STYLE[entry.level_tag];
                return (
                  <View
                    key={entry.id}
                    className="flex-row items-start gap-2.5 rounded-xl border border-border-subtle bg-canvas px-3 py-2.5"
                  >
                    <Pressable
                      onPress={() =>
                        speakGerman(entry.user_sentence, {
                          onStart: () => setSpeaking(true),
                          onDone: () => setSpeaking(false),
                        })
                      }
                      hitSlop={6}
                      className="mt-0.5"
                    >
                      <Ionicons
                        name="play-circle"
                        size={18}
                        color={badge.color}
                      />
                    </Pressable>
                    <View className="flex-1">
                      <Text className="text-xs leading-4 text-slate-100">
                        {entry.user_sentence}
                      </Text>
                      <Text
                        className="mt-1 text-[10px] font-semibold"
                        style={{ color: badge.color }}
                      >
                        {entry.level_tag}
                        {rule ? ` · ${rule.title}` : ''}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => {
                        Alert.alert(
                          'Delete Sentence',
                          'Remove this saved grammar sentence?',
                          [
                            { text: 'Cancel', style: 'cancel' },
                            {
                              text: 'Delete',
                              style: 'destructive',
                              onPress: async () => {
                                await deleteGrammarSentence(db, entry.id);
                                setSavedSentences((prev) =>
                                  prev.filter((s) => s.id !== entry.id)
                                );
                                void Haptics.notificationAsync(
                                  Haptics.NotificationFeedbackType.Warning
                                );
                              },
                            },
                          ]
                        );
                      }}
                      hitSlop={6}
                      className="mt-0.5"
                    >
                      <Ionicons
                        name="trash-outline"
                        size={15}
                        color={COLORS.textMuted}
                      />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
