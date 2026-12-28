import { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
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
  ARTICLE_THEME,
  ARTICLES,
  COLORS,
  LEVEL_TAGS,
} from '@/src/constants/theme';
import {
  deleteVocabCard,
  getAllVocabCards,
  seedStarterWords,
} from '@/src/db/vocabRepo';
import type { Article, LevelTag, VocabCard } from '@/src/types';
import { formatDueLabel } from '@/src/utils/dates';
import { formatSpokenGerman, speakGerman, stopSpeaking } from '@/src/utils/tts';

export default function VocabScreen() {
  const db = useSQLiteContext();
  const [cards, setCards] = useState<VocabCard[]>([]);
  const [search, setSearch] = useState('');
  const [articleFilter, setArticleFilter] = useState<Article | 'all'>('all');
  const [levelFilter, setLevelFilter] = useState<LevelTag | 'all'>('all');
  const [speakingId, setSpeakingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const loadCards = useCallback(async () => {
    setLoading(true);
    try {
      const results = await getAllVocabCards(db, {
        search,
        article: articleFilter,
        level: levelFilter,
      });
      setCards(results);
    } finally {
      setLoading(false);
    }
  }, [db, search, articleFilter, levelFilter]);

  useFocusEffect(
    useCallback(() => {
      void loadCards();
      return () => {
        stopSpeaking();
      };
    }, [loadCards])
  );

  function handleSpeak(card: VocabCard) {
    const text = formatSpokenGerman(card.german_word, card.article);
    speakGerman(text, {
      onStart: () => setSpeakingId(card.id),
      onDone: () => setSpeakingId(null),
    });
  }

  function handleDelete(card: VocabCard) {
    Alert.alert(
      'Delete Word',
      `Remove "${card.article !== 'none' ? `${card.article} ` : ''}${card.german_word}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteVocabCard(db, card.id);
            void Haptics.notificationAsync(
              Haptics.NotificationFeedbackType.Warning
            );
            void loadCards();
          },
        },
      ]
    );
  }

  async function handleSeedStarter() {
    await seedStarterWords(db);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    void loadCards();
  }

  const hasFilters =
    search.trim().length > 0 || articleFilter !== 'all' || levelFilter !== 'all';

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 pb-3 pt-2">
        <View>
          <Text className="text-2xl font-extrabold tracking-tight text-slate-50">
            Vocabulary
          </Text>
          <Text className="text-xs font-medium text-slate-400">
            {cards.length} {cards.length === 1 ? 'entry' : 'entries'}
            {hasFilters ? ' matching filters' : ' stored offline'}
          </Text>
        </View>
        <Pressable
          onPress={() => router.push('/add-word')}
          className="flex-row items-center gap-1 rounded-full bg-blue-500 px-3.5 py-2"
        >
          <Ionicons name="add" size={18} color="#FFFFFF" />
          <Text className="text-xs font-bold text-white">Add Word</Text>
        </Pressable>
      </View>

      {/* Search Bar */}
      <View className="px-5 pb-3">
        <View className="flex-row items-center rounded-2xl border border-border-subtle bg-surface px-3.5">
          <Ionicons name="search" size={18} color={COLORS.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search German, English, plural..."
            placeholderTextColor="#475569"
            autoCapitalize="none"
            autoCorrect={false}
            className="flex-1 py-3 pl-2.5 text-sm text-slate-50"
          />
          {search.length > 0 && (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <Ionicons
                name="close-circle"
                size={18}
                color={COLORS.textMuted}
              />
            </Pressable>
          )}
        </View>
      </View>

      {/* Article Filter Chips */}
      <View className="pb-2">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
        >
          <Pressable
            onPress={() => setArticleFilter('all')}
            className="rounded-full px-3.5 py-1.5"
            style={{
              backgroundColor:
                articleFilter === 'all'
                  ? COLORS.surfaceElevated
                  : COLORS.surface,
              borderColor:
                articleFilter === 'all'
                  ? COLORS.textPrimary
                  : COLORS.borderSubtle,
              borderWidth: 1,
            }}
          >
            <Text
              className={`text-xs font-bold ${
                articleFilter === 'all' ? 'text-slate-50' : 'text-slate-400'
              }`}
            >
              All Genders
            </Text>
          </Pressable>

          {ARTICLES.map((art) => {
            const theme = ARTICLE_THEME[art];
            const selected = articleFilter === art;
            return (
              <Pressable
                key={art}
                onPress={() => setArticleFilter(selected ? 'all' : art)}
                className="flex-row items-center gap-1.5 rounded-full px-3.5 py-1.5"
                style={{
                  backgroundColor: selected ? theme.tint : COLORS.surface,
                  borderColor: selected ? theme.color : COLORS.borderSubtle,
                  borderWidth: 1,
                }}
              >
                <View
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: theme.color }}
                />
                <Text
                  className="text-xs font-bold"
                  style={{
                    color: selected ? theme.color : COLORS.textSecondary,
                  }}
                >
                  {art === 'none' ? 'Verb/Adj' : art}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Level Filter Chips */}
      <View className="pb-3">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
        >
          <Pressable
            onPress={() => setLevelFilter('all')}
            className="rounded-full px-3 py-1"
            style={{
              backgroundColor:
                levelFilter === 'all' ? COLORS.surfaceElevated : COLORS.surface,
              borderColor:
                levelFilter === 'all'
                  ? COLORS.borderStrong
                  : COLORS.borderSubtle,
              borderWidth: 1,
            }}
          >
            <Text
              className={`text-[11px] font-bold ${
                levelFilter === 'all' ? 'text-slate-100' : 'text-slate-500'
              }`}
            >
              All Levels
            </Text>
          </Pressable>
          {LEVEL_TAGS.map((level) => {
            const selected = levelFilter === level;
            return (
              <Pressable
                key={level}
                onPress={() => setLevelFilter(selected ? 'all' : level)}
                className="rounded-full px-3 py-1"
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
                  className={`text-[11px] font-bold ${
                    selected ? 'text-slate-50' : 'text-slate-500'
                  }`}
                >
                  {level}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Word List */}
      <FlatList
        data={cards}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: 96,
          flexGrow: 1,
        }}
        ItemSeparatorComponent={() => <View className="h-2.5" />}
        renderItem={({ item }) => {
          const theme = ARTICLE_THEME[item.article];
          const due = formatDueLabel(item.next_review_date);
          const isSpeaking = speakingId === item.id;

          return (
            <Pressable
              onPress={() => router.push(`/add-word?id=${item.id}`)}
              onLongPress={() => handleDelete(item)}
              className="flex-row overflow-hidden rounded-2xl border border-border-subtle bg-surface"
            >
              {/* Gender Color Stripe */}
              <View className="w-1.5" style={{ backgroundColor: theme.color }} />

              <View className="flex-1 flex-row items-center px-3.5 py-3.5">
                <View className="flex-1 pr-2">
                  <View className="flex-row flex-wrap items-center gap-2">
                    <ArticleBadge article={item.article} size="sm" />
                    <Text className="text-base font-bold text-slate-50">
                      {item.german_word}
                    </Text>
                    <View className="rounded bg-surface-elevated px-1.5 py-0.5">
                      <Text className="text-[10px] font-bold text-slate-400">
                        {item.level_tag}
                      </Text>
                    </View>
                  </View>

                  <Text className="mt-1 text-sm text-slate-300">
                    {item.english_meaning}
                  </Text>

                  <View className="mt-1.5 flex-row flex-wrap items-center gap-2">
                    {item.plural.length > 0 && (
                      <Text className="text-[11px] text-slate-400">
                        Pl. {item.plural}
                      </Text>
                    )}
                    <Text
                      className="text-[11px] font-semibold"
                      style={{
                        color: due.isDue ? COLORS.streak : COLORS.textMuted,
                      }}
                    >
                      • {due.label}
                    </Text>
                  </View>
                </View>

                <View className="flex-row items-center gap-1.5">
                  <Pressable
                    onPress={() => handleSpeak(item)}
                    hitSlop={8}
                    className="h-9 w-9 items-center justify-center rounded-full"
                    style={{
                      backgroundColor: isSpeaking
                        ? theme.tint
                        : COLORS.surfaceElevated,
                    }}
                    accessibilityLabel={`Pronounce ${item.german_word}`}
                  >
                    <Ionicons
                      name={isSpeaking ? 'volume-high' : 'volume-medium-outline'}
                      size={18}
                      color={isSpeaking ? theme.color : COLORS.textSecondary}
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => handleDelete(item)}
                    hitSlop={8}
                    className="h-9 w-9 items-center justify-center rounded-full bg-surface-elevated/60"
                    accessibilityLabel={`Delete ${item.german_word}`}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={16}
                      color={COLORS.textMuted}
                    />
                  </Pressable>
                </View>
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          loading ? undefined : (
            <View className="flex-1 items-center justify-center py-12">
              <Ionicons name="search-outline" size={38} color="#475569" />
              <Text className="mt-3 text-base font-bold text-slate-200">
                {hasFilters ? 'No matching words' : 'Your vocabulary is empty'}
              </Text>
              <Text className="mt-1 text-center text-sm text-slate-400">
                {hasFilters
                  ? 'Try clearing your search or changing filters.'
                  : 'Add words manually or load the A1 starter deck.'}
              </Text>
              {hasFilters ? (
                <Pressable
                  onPress={() => {
                    setSearch('');
                    setArticleFilter('all');
                    setLevelFilter('all');
                  }}
                  className="mt-4 rounded-full bg-surface-elevated px-4 py-2"
                >
                  <Text className="text-xs font-bold text-slate-100">
                    Clear Filters
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => void handleSeedStarter()}
                  className="mt-4 rounded-full bg-blue-500 px-4 py-2.5"
                >
                  <Text className="text-xs font-bold text-white">
                    Load A1 Starter Pack (8 words)
                  </Text>
                </Pressable>
              )}
            </View>
          )
        }
      />

      {/* Floating + button */}
      <Pressable
        onPress={() => router.push('/add-word')}
        accessibilityLabel="Add vocabulary word"
        className="absolute bottom-5 right-5 h-14 w-14 items-center justify-center rounded-full bg-blue-500"
        style={{
          shadowColor: '#3B82F6',
          shadowOpacity: 0.4,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 4 },
          elevation: 6,
        }}
      >
        <Ionicons name="add" size={28} color="#FFFFFF" />
      </Pressable>
    </SafeAreaView>
  );
}
