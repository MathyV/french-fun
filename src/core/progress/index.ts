// Public API of the progress store. See docs/PROGRESS.md.
export {
  BADGES,
  badgeAnswer,
  badgeDefinition,
  badgeKey,
  badgeOfKey,
  badgeRoundEnd,
  badgeStats,
  badgeViews,
  HOUR_MS,
  LEVEL_NAMES,
  levelName,
  levelOf,
  levelsFromLegacy,
  levelTitle,
  lowestTopicShare,
  newBadges,
  ROUNDS_IN_HOUR,
  roundsWithinHour,
} from './badges.ts'
export type { BadgeDefinition, BadgeStats, BadgeView, LegacyBadges, LevelName, NewBadge, RoundEnd } from './badges.ts'
export {
  ACCESSORIES,
  ANCHORS,
  BACKGROUND_IDS,
  BACKGROUNDS,
  bestXpFloor,
  buy,
  changeOutfit,
  cocoName,
  COLOUR_IDS,
  COLOURS,
  DANCE_IDS,
  DANCES,
  EYES_IDS,
  HEAD_IDS,
  isUnlocked,
  NECK_IDS,
  newUnlocks,
  SHOP_IDS,
  TITLE_IDS,
  TITLES,
  tryOn,
  unlockText,
  WARDROBE,
  wardrobeSections,
} from './coco.ts'
export type {
  Accessory,
  AccessoryId,
  Anchor,
  BackgroundId,
  ColourId,
  DanceId,
  EyesId,
  ForSale,
  HeadId,
  NeckId,
  OutfitChange,
  Purse,
  Title,
  TitleId,
  Unlock,
  UnlockState,
  WardrobeItem,
  WardrobeSection,
  WardrobeThing,
  WardrobeView,
} from './coco.ts'
export { addDailyXp, DAILY_GOAL_XP, dailyStatus, roundDaily } from './daily.ts'
export type { DailyState, DailyStatus, RoundDaily } from './daily.ts'
export { addDays, daysBetween, isDay, localDay } from './day.ts'
export {
  chooseQuest,
  exerciseFamily,
  exerciseFamilyOf,
  QUEST_IDS,
  QUEST_REWARD_XP,
  questAnswer,
  questCompleted,
  questDefinition,
  questIndex,
  questOptions,
  questRoundEnd,
  QUESTS,
  questView,
  roundQuest,
  STALE_AFTER_DAYS,
  staleExercise,
  todayQuest,
} from './quest.ts'
export type {
  ExerciseFamily,
  ExerciseInfo,
  QuestAnswer,
  QuestCatalogue,
  QuestContext,
  QuestDefinition,
  QuestId,
  QuestOptions,
  QuestView,
  RoundKind,
} from './quest.ts'
export type { Day } from './day.ts'
export { MISTAKE_HALF_LIFE_DAYS, MISTAKE_MAX_AGE_DAYS, MISTAKE_MAX_BOX, MISTAKES_SHOWN, mistakeScore, rankMistakes } from './mistakes.ts'
export type { Mistake } from './mistakes.ts'
export {
  appendTyped,
  GLOBAL_DOC,
  GLOBAL_DOC_VERSION,
  GLOBAL_KEY,
  PROEFWERK_DOC_VERSION,
  PROGRESS_PREFIX,
  proefwerkDoc,
  progressKey,
  TYPED_HISTORY_LENGTH,
} from './schema.ts'
export type {
  BadgeLevel,
  BadgeProgress,
  CocoOutfit,
  DailyXp,
  ExerciseProgress,
  GlobalProgress,
  ItemProgress,
  ProefwerkProgress,
  QuestProgress,
  RuleProgress,
  Settings,
  Streak,
} from './schema.ts'
export { BACKUP_PREFIX, MAX_BACKUP_CHARS, backupKey, loadDoc, saveDoc } from './storage.ts'
export type { KeyValueStorage, LoadResult, ResetReason, StorageNotice, VersionedDoc } from './storage.ts'
export { createProgressStore } from './store.ts'
export type { AnswerRecord, AnswerUpdate, LearningState, ProgressStore, StoreEvent } from './store.ts'
export {
  boxProgress,
  dueDay,
  isDue,
  LEITNER_INTERVALS,
  leitnerUpdate,
  MASTERED_BOX,
  masteryOf,
  MAX_BOX,
  progressOf,
} from './leitner.ts'
export type { Mastery, Progress } from './leitner.ts'
