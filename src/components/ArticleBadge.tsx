import { Text, View } from 'react-native';

import { ARTICLE_THEME } from '@/src/constants/theme';
import type { Article } from '@/src/types';

interface ArticleBadgeProps {
  article: Article;
  size?: 'sm' | 'md' | 'lg';
}

export function ArticleBadge({ article, size = 'sm' }: ArticleBadgeProps) {
  const theme = ARTICLE_THEME[article];

  const paddingClass =
    size === 'lg'
      ? 'px-3.5 py-1.5 rounded-full'
      : size === 'md'
        ? 'px-2.5 py-1 rounded-full'
        : 'px-2 py-0.5 rounded-md';

  const textClass =
    size === 'lg' ? 'text-base font-bold' : size === 'md' ? 'text-xs font-bold' : 'text-[11px] font-bold';

  return (
    <View
      className={paddingClass}
      style={{
        backgroundColor: theme.tint,
        borderColor: theme.border,
        borderWidth: 1,
      }}
    >
      <Text
        className={`${textClass} uppercase tracking-wider`}
        style={{ color: theme.color }}
      >
        {theme.shortLabel}
      </Text>
    </View>
  );
}
