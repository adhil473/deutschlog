import type { Article, GrammarRule, LevelTag } from '@/src/types';

export const LEVEL_ORDER: Record<LevelTag, number> = {
  A1: 1,
  A2: 2,
  B1: 3,
  B2: 4,
  C1: 5,
};

export const LEVEL_BADGE_STYLE: Record<
  LevelTag,
  { color: string; bg: string; border: string }
> = {
  A1: {
    color: '#38BDF8',
    bg: 'rgba(56, 189, 248, 0.14)',
    border: 'rgba(56, 189, 248, 0.4)',
  },
  A2: {
    color: '#FBBF24',
    bg: 'rgba(245, 158, 11, 0.14)',
    border: 'rgba(245, 158, 11, 0.4)',
  },
  B1: {
    color: '#A78BFA',
    bg: 'rgba(167, 139, 250, 0.14)',
    border: 'rgba(167, 139, 250, 0.4)',
  },
  B2: {
    color: '#FB7185',
    bg: 'rgba(251, 113, 133, 0.14)',
    border: 'rgba(251, 113, 133, 0.4)',
  },
  C1: {
    color: '#34D399',
    bg: 'rgba(52, 211, 153, 0.14)',
    border: 'rgba(52, 211, 153, 0.4)',
  },
};

export function levelRank(level: LevelTag): number {
  return LEVEL_ORDER[level];
}

// Case & determiner helpers keyed by nominative gender.
const DEF_NOM: Record<Exclude<Article, 'none'>, string> = {
  der: 'der',
  die: 'die',
  das: 'das',
};

const INDEF_NOM: Record<Exclude<Article, 'none'>, string> = {
  der: 'ein',
  die: 'eine',
  das: 'ein',
};

const DEF_AKK: Record<Exclude<Article, 'none'>, string> = {
  der: 'den',
  die: 'die',
  das: 'das',
};

const INDEF_AKK: Record<Exclude<Article, 'none'>, string> = {
  der: 'einen',
  die: 'eine',
  das: 'ein',
};

const KEIN_AKK: Record<Exclude<Article, 'none'>, string> = {
  der: 'keinen',
  die: 'keine',
  das: 'kein',
};

const POSS_NOM: Record<Exclude<Article, 'none'>, string> = {
  der: 'mein',
  die: 'meine',
  das: 'mein',
};

const DEF_DAT: Record<Exclude<Article, 'none'>, string> = {
  der: 'dem',
  die: 'der',
  das: 'dem',
};

const INDEF_DAT: Record<Exclude<Article, 'none'>, string> = {
  der: 'einem',
  die: 'einer',
  das: 'einem',
};

const REL_AKK: Record<Exclude<Article, 'none'>, string> = {
  der: 'den',
  die: 'die',
  das: 'das',
};

function nounArticle(article: Article): Exclude<Article, 'none'> {
  return article === 'none' ? 'der' : article;
}

function cleanWord(word: string): string {
  return word.trim() || '...';
}

export const GRAMMAR_RULES: GrammarRule[] = [
  // ── A1 ──────────────────────────────────────────────────────────────────────
  {
    id: 'a1_nominativ',
    level: 'A1',
    title: 'Nominativ (Def. & Indef. Article)',
    formula: 'der / die / das  •  ein / eine / ein + Nomen',
    appliesTo: 'noun',
    tip: 'Use Nominativ for the subject of the sentence or after "sein" (ist).',
    buildTemplate: (word, article) => {
      const g = nounArticle(article);
      const w = cleanWord(word);
      return {
        prompt: `Das ist ___ ${w}. (${DEF_NOM[g]} / ${INDEF_NOM[g]})`,
        example: `Das ist ${INDEF_NOM[g]} ${w}. ${capitalize(DEF_NOM[g])} ${w} ist hier.`,
      };
    },
  },
  {
    id: 'a1_akkusativ',
    level: 'A1',
    title: 'Akkusativ (Direct Object)',
    formula: 'den / die / das  •  einen / eine / ein + Nomen',
    appliesTo: 'noun',
    tip: 'Only masculine changes in Akkusativ: der → den, ein → einen.',
    buildTemplate: (word, article) => {
      const g = nounArticle(article);
      const w = cleanWord(word);
      return {
        prompt: `Ich sehe / brauche ___ ${w}.`,
        example: `Ich brauche ${INDEF_AKK[g]} ${w} (oder: ${DEF_AKK[g]} ${w}).`,
      };
    },
  },
  {
    id: 'a1_negation_kein',
    level: 'A1',
    title: 'Negation with kein',
    formula: 'haben / brauchen + keinen / keine / kein + Nomen',
    appliesTo: 'noun',
    tip: 'Use "kein-" (not "nicht") to negate nouns with no article or "ein/eine".',
    buildTemplate: (word, article) => {
      const g = nounArticle(article);
      const w = cleanWord(word);
      return {
        prompt: `Ich habe heute ___ ${w}.`,
        example: `Ich habe heute ${KEIN_AKK[g]} ${w}.`,
      };
    },
  },
  {
    id: 'a1_possessive',
    level: 'A1',
    title: 'Possessive Article',
    formula: 'mein / dein / sein (+ -e for die/plural) + Nomen',
    appliesTo: 'noun',
    tip: 'Endings mirror "ein/eine": mein/dein/sein take -e before feminine nouns.',
    buildTemplate: (word, article) => {
      const g = nounArticle(article);
      const w = cleanWord(word);
      return {
        prompt: `Wo ist ___ ${w}? (mein / dein / sein)`,
        example: `Wo ist ${POSS_NOM[g]} ${w}?`,
      };
    },
  },
  {
    id: 'a1_negation_nicht',
    level: 'A1',
    title: 'Negation with nicht',
    formula: 'Subjekt + Verb + ... + nicht (+ Adjektiv/Phrase)',
    appliesTo: 'non_noun',
    tip: 'Place "nicht" right before the adjective you negate, or near the end of the clause.',
    buildTemplate: (word) => {
      const w = cleanWord(word);
      return {
        prompt: `Ich mache/bin das heute nicht ... (${w})`,
        example: `Das ist heute nicht ${w}. / Ich kann nicht ${w}.`,
      };
    },
  },
  {
    id: 'a1_modal',
    level: 'A1',
    title: 'Modal Verb Bracket (Satzklammer)',
    formula: 'Subjekt + können / müssen / möchten + ... + Infinitiv',
    appliesTo: 'both',
    tip: 'The conjugated modal stays in position 2; the main verb moves to the very end.',
    buildTemplate: (word, article) => {
      const w = cleanWord(word);
      if (article === 'none') {
        return {
          prompt: `Ich möchte / kann heute ___ . (${w})`,
          example: `Ich möchte heute gern ${w}.`,
        };
      }
      const g = nounArticle(article);
      return {
        prompt: `Ich möchte ___ ${w} kaufen / benutzen / finden.`,
        example: `Ich möchte ${INDEF_AKK[g]} ${w} kaufen.`,
      };
    },
  },
  {
    id: 'a1_question',
    level: 'A1',
    title: 'Yes/No & W-Question',
    formula: 'Verb + Subjekt ...?  •  W-Wort + Verb + Subjekt ...?',
    appliesTo: 'both',
    tip: 'Put the conjugated verb in position 1 (Yes/No) or position 2 (after W-word).',
    buildTemplate: (word, article) => {
      const w = cleanWord(word);
      if (article === 'none') {
        return {
          prompt: `Wann / Warum ... du ___ ? (${w})`,
          example: `Kannst du das ${w}? / Wann willst du ${w}?`,
        };
      }
      const g = nounArticle(article);
      return {
        prompt: `Hast du ___ ${w}? / Wo ist ___ ${w}?`,
        example: `Hast du ${INDEF_AKK[g]} ${w}? Wo ist ${DEF_NOM[g]} ${w}?`,
      };
    },
  },

  // ── A2 ──────────────────────────────────────────────────────────────────────
  {
    id: 'a2_perfekt',
    level: 'A2',
    title: 'Perfekt (Spoken Past Tense)',
    formula: 'Subjekt + haben / sein + ... + Partizip II',
    appliesTo: 'both',
    tip: 'Use "sein" for movement/change of state, "haben" for most other verbs.',
    buildTemplate: (word, article) => {
      const w = cleanWord(word);
      if (article === 'none') {
        return {
          prompt: `Gestern habe/bin ich ... (Partizip II of "${w}")`,
          example: `Gestern habe ich zum Thema "${w}" geübt.`,
        };
      }
      const g = nounArticle(article);
      return {
        prompt: `Gestern habe ich ___ ${w} gesehen / gekauft / benutzt.`,
        example: `Gestern habe ich ${INDEF_AKK[g]} ${w} gesehen.`,
      };
    },
  },
  {
    id: 'a2_weil_dass',
    level: 'A2',
    title: 'weil / dass Clause (Verb-End)',
    formula: 'Hauptsatz, weil / dass + Subjekt + ... + Verb (Ende)',
    appliesTo: 'both',
    tip: 'Subordinating conjunctions push the conjugated verb to the end after a comma.',
    buildTemplate: (word, article) => {
      const w = cleanWord(word);
      if (article === 'none') {
        return {
          prompt: `Ich lerne Deutsch, weil ich ___ will / bin. (${w})`,
          example: `Ich finde es gut, dass wir heute ${w}.`,
        };
      }
      const g = nounArticle(article);
      return {
        prompt: `Ich bleibe hier, weil ___ ${w} wichtig ist.`,
        example: `Ich weiß, dass ${DEF_NOM[g]} ${w} wichtig ist.`,
      };
    },
  },
  {
    id: 'a2_dativ',
    level: 'A2',
    title: 'Dativ (Indirect Object / Prep)',
    formula: 'dem / der / dem  •  einem / einer / einem + Nomen',
    appliesTo: 'noun',
    tip: 'Common Dativ triggers: mit, bei, nach, seit, von, zu, helfen, danken, liegen auf.',
    buildTemplate: (word, article) => {
      const g = nounArticle(article);
      const w = cleanWord(word);
      return {
        prompt: `Ich bin mit / bei / neben ___ ${w}.`,
        example: `Ich stehe neben ${DEF_DAT[g]} ${w} (mit ${INDEF_DAT[g]} ${w}).`,
      };
    },
  },
  {
    id: 'a2_comparative',
    level: 'A2',
    title: 'Comparison (als / so ... wie)',
    formula: 'Komparativ + als  •  (genau)so + Positiv + wie',
    appliesTo: 'non_noun',
    tip: 'Use "als" for differences (besser als) and "wie" for equality (so gut wie).',
    buildTemplate: (word) => {
      const w = cleanWord(word);
      return {
        prompt: `Heute ist es ___ als gestern / so ___ wie ... (${w})`,
        example: `Das ist genauso wichtig wie "${w}" – oder sogar besser als vorher.`,
      };
    },
  },

  // ── B1 ──────────────────────────────────────────────────────────────────────
  {
    id: 'b1_konjunktiv2',
    level: 'B1',
    title: 'Konjunktiv II (Polite / Hypothetical)',
    formula: 'würde + Infinitiv  •  hätte / wäre / könnte',
    appliesTo: 'both',
    tip: 'Use Konjunktiv II for polite requests, wishes, and unreal "wenn" sentences.',
    buildTemplate: (word, article) => {
      const w = cleanWord(word);
      if (article === 'none') {
        return {
          prompt: `Wenn ich Zeit hätte, würde ich ___ . (${w})`,
          example: `Wenn ich mehr Zeit hätte, würde ich oft ${w}.`,
        };
      }
      const g = nounArticle(article);
      return {
        prompt: `Ich hätte gern ___ ${w} / Wenn ich ___ ${w} hätte...`,
        example: `Ich hätte gern ${INDEF_AKK[g]} ${w}.`,
      };
    },
  },
  {
    id: 'b1_passive',
    level: 'B1',
    title: 'Vorgangspassiv (werden + Partizip II)',
    formula: 'Subjekt + wird / werden + ... + Partizip II',
    appliesTo: 'both',
    tip: 'Focus on the action itself rather than who performs it (optional: von + Dativ).',
    buildTemplate: (word, article) => {
      const w = cleanWord(word);
      if (article === 'none') {
        return {
          prompt: `Das wird hier oft ___ . (Partizip II of "${w}")`,
          example: `Das wird in Deutschland oft gemacht / gesagt.`,
        };
      }
      const g = nounArticle(article);
      return {
        prompt: `___ ${w} wird jeden Tag benutzt / gebraucht.`,
        example: `${capitalize(DEF_NOM[g])} ${w} wird jeden Tag gebraucht.`,
      };
    },
  },
  {
    id: 'b1_relative',
    level: 'B1',
    title: 'Relative Clause (Relativsatz)',
    formula: 'Nomen, der/die/das (den/dem) + ... + Verb (Ende)',
    appliesTo: 'noun',
    tip: 'Gender/number comes from the noun; case comes from its role inside the relative clause.',
    buildTemplate: (word, article) => {
      const g = nounArticle(article);
      const w = cleanWord(word);
      return {
        prompt: `Das ist ${DEF_NOM[g]} ${w}, ___ ich suche / mag.`,
        example: `Das ist ${DEF_NOM[g]} ${w}, ${REL_AKK[g]} ich gestern gesehen habe.`,
      };
    },
  },
];

function capitalize(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function getCumulativeRulesForCard(
  currentLevel: LevelTag,
  article: Article
): GrammarRule[] {
  const maxRank = levelRank(currentLevel);
  const wordType = article === 'none' ? 'non_noun' : 'noun';

  return GRAMMAR_RULES.filter((rule) => {
    if (levelRank(rule.level) > maxRank) return false;
    return rule.appliesTo === 'both' || rule.appliesTo === wordType;
  });
}

export function getGrammarRuleById(ruleId: string): GrammarRule | undefined {
  return GRAMMAR_RULES.find((rule) => rule.id === ruleId);
}
