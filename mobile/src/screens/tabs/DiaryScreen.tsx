import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Alert,
  RefreshControl,
  Dimensions,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GestureHandlerRootView, Swipeable } from 'react-native-gesture-handler';
import Animated, { FadeInDown, FadeIn, SlideInRight } from 'react-native-reanimated';
import BottomSheet, { BottomSheetScrollView, BottomSheetBackdrop } from '@gorhom/bottom-sheet';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors, spacing, fontSize, borderRadius } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { API_BASE_URL } from '../../constants/api';
import { useDiaryEntries, useCreateDiaryEntry, useDeleteDiaryEntry } from '../../hooks/useApi';
import SyncIndicator from '../../components/SyncIndicator';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// ── Types ──

interface DiaryEntry {
  id: string;
  type: 'episode' | 'positive';
  date: string;
  duration?: number;
  amount?: number;
  platform?: string;
  mood_before?: string;
  mood_after?: string;
  triggers?: string[];
  notes?: string;
  created_at?: string;
}

// ── Constants ──

const MOOD_OPTIONS = [
  { value: 'terrible', emoji: '😔', label: 'Ужасно' },
  { value: 'bad', emoji: '😕', label: 'Плохо' },
  { value: 'neutral', emoji: '😐', label: 'Нормально' },
  { value: 'good', emoji: '🙂', label: 'Хорошо' },
  { value: 'great', emoji: '😊', label: 'Отлично' },
];

const PLATFORMS = ['Казино', 'Букмекер', 'Покер', 'Автоматы', 'Другое'];

const TRIGGERS = ['Стресс', 'Скука', 'Одиночество', 'Алкоголь', 'Реклама', 'Другое'];

type FilterType = 'all' | 'episode' | 'positive' | 'week' | 'month';

const FILTERS: { key: FilterType; label: string }[] = [
  { key: 'all', label: 'Все' },
  { key: 'episode', label: 'Эпизоды' },
  { key: 'positive', label: 'Позитивные' },
  { key: 'week', label: 'Эта неделя' },
  { key: 'month', label: 'Этот месяц' },
];

// ── Helper ──

function getMoodEmoji(mood?: string) {
  return MOOD_OPTIONS.find(m => m.value === mood)?.emoji || '—';
}

function formatDate(dateStr: string) {
  const d = new Date(dateStr);
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatAmount(n?: number) {
  if (!n) return '';
  return n.toLocaleString('ru-RU') + ' ₸';
}

// ── Swipeable Entry Card ──

function EntryCard({
  entry,
  index,
  onDelete,
}: {
  entry: DiaryEntry;
  index: number;
  onDelete: (id: string) => void;
}) {
  const swipeRef = useRef<Swipeable>(null);
  const isEpisode = entry.type === 'episode';

  const renderRightActions = () => (
    <TouchableOpacity
      style={cardStyles.deleteAction}
      onPress={() => {
        swipeRef.current?.close();
        Alert.alert('Удалить запись?', 'Это действие нельзя отменить.', [
          { text: 'Отмена', style: 'cancel' },
          { text: 'Удалить', style: 'destructive', onPress: () => onDelete(entry.id) },
        ]);
      }}
    >
      <Ionicons name="trash" size={22} color={colors.white} />
      <Text style={cardStyles.deleteText}>Удалить</Text>
    </TouchableOpacity>
  );

  return (
    <Animated.View entering={FadeInDown.delay(index * 60).duration(300)}>
      <Swipeable ref={swipeRef} renderRightActions={renderRightActions} overshootRight={false}>
        <View style={cardStyles.card}>
          <View style={cardStyles.cardTop}>
            {/* Type badge */}
            <View style={[cardStyles.typeBadge, isEpisode ? cardStyles.badgeRed : cardStyles.badgeGreen]}>
              <Ionicons
                name={isEpisode ? 'alert-circle' : 'sunny'}
                size={14}
                color={isEpisode ? '#ef4444' : colors.accent}
              />
              <Text style={[cardStyles.typeText, { color: isEpisode ? '#ef4444' : colors.accent }]}>
                {isEpisode ? 'Эпизод' : 'Позитивный день'}
              </Text>
            </View>
            <Text style={cardStyles.dateText}>{formatDate(entry.date)}</Text>
          </View>

          {/* Mood row */}
          <View style={cardStyles.moodRow}>
            <View style={cardStyles.moodItem}>
              <Text style={cardStyles.moodLabel}>До</Text>
              <Text style={cardStyles.moodEmoji}>{getMoodEmoji(entry.mood_before)}</Text>
            </View>
            <Ionicons name="arrow-forward" size={14} color={colors.textDim} />
            <View style={cardStyles.moodItem}>
              <Text style={cardStyles.moodLabel}>После</Text>
              <Text style={cardStyles.moodEmoji}>{getMoodEmoji(entry.mood_after)}</Text>
            </View>

            {/* Amount */}
            {isEpisode && entry.amount ? (
              <View style={cardStyles.amountBadge}>
                <Text style={cardStyles.amountText}>{formatAmount(entry.amount)}</Text>
              </View>
            ) : null}

            {/* Duration */}
            {isEpisode && entry.duration ? (
              <View style={cardStyles.durationBadge}>
                <Ionicons name="time-outline" size={12} color={colors.textMuted} />
                <Text style={cardStyles.durationText}>{entry.duration} мин</Text>
              </View>
            ) : null}
          </View>

          {/* Notes preview */}
          {entry.notes ? (
            <Text style={cardStyles.notesPreview} numberOfLines={2}>{entry.notes}</Text>
          ) : null}

          {/* Triggers */}
          {entry.triggers && entry.triggers.length > 0 ? (
            <View style={cardStyles.triggersRow}>
              {entry.triggers.map((t, i) => (
                <View key={i} style={cardStyles.triggerChip}>
                  <Text style={cardStyles.triggerText}>{String(t)}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </Swipeable>
    </Animated.View>
  );
}

const cardStyles = StyleSheet.create({
  card: {
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: borderRadius.sm,
  },
  badgeRed: { backgroundColor: '#ef444415' },
  badgeGreen: { backgroundColor: '#22c55e15' },
  typeText: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },
  dateText: {
    fontSize: fontSize.xs,
    color: colors.textDim,
    fontFamily: 'Inter_400Regular',
  },
  moodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  moodItem: {
    alignItems: 'center',
    gap: 2,
  },
  moodLabel: {
    fontSize: 10,
    color: colors.textDim,
    fontFamily: 'Inter_400Regular',
  },
  moodEmoji: {
    fontSize: 24,
  },
  amountBadge: {
    marginLeft: 'auto',
    backgroundColor: '#ef444415',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: borderRadius.sm,
  },
  amountText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: '#ef4444',
    fontFamily: 'Inter_600SemiBold',
  },
  durationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.bgLighter,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: borderRadius.sm,
  },
  durationText: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    fontFamily: 'Inter_400Regular',
  },
  notesPreview: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    lineHeight: 18,
    marginBottom: spacing.sm,
    fontFamily: 'Inter_400Regular',
  },
  triggersRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  triggerChip: {
    backgroundColor: colors.bgLighter,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  triggerText: {
    fontSize: 10,
    color: colors.textDim,
    fontFamily: 'Inter_400Regular',
  },
  deleteAction: {
    backgroundColor: '#ef4444',
    justifyContent: 'center',
    alignItems: 'center',
    width: 80,
    borderRadius: borderRadius.lg,
    marginBottom: spacing.sm,
    marginLeft: spacing.sm,
  },
  deleteText: {
    color: colors.white,
    fontSize: 11,
    marginTop: 4,
    fontFamily: 'Inter_500Medium',
  },
});

// ── Add Entry Form ──

function AddEntryForm({ onSave, onClose }: { onSave: () => void; onClose: () => void }) {
  const { token } = useAuth();
  const [type, setType] = useState<'episode' | 'positive'>('episode');
  const [duration, setDuration] = useState('');
  const [amount, setAmount] = useState('');
  const [platform, setPlatform] = useState('');
  const [moodBefore, setMoodBefore] = useState('');
  const [moodAfter, setMoodAfter] = useState('');
  const [triggers, setTriggers] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const toggleTrigger = (t: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setTriggers(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]);
  };

  const handleSave = async () => {
    if (!moodBefore) {
      Alert.alert('', 'Выберите настроение ДО');
      return;
    }

    setSaving(true);
    try {
      const body: any = {
        type,
        mood_before: moodBefore,
        mood_after: moodAfter || moodBefore,
        triggers,
        notes: notes.trim(),
      };
      if (type === 'episode') {
        if (duration) body.duration = parseInt(duration);
        if (amount) body.amount = parseFloat(amount.replace(/\s/g, ''));
        if (platform) body.platform = platform;
      }

      const res = await fetch(`${API_BASE_URL}/api/diary`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });

      if (!res.ok) throw new Error('Ошибка сохранения');

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onSave();
      onClose();
    } catch (e: any) {
      Alert.alert('Ошибка', e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <BottomSheetScrollView
        contentContainerStyle={formStyles.container}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={formStyles.title}>Новая запись</Text>

        {/* Type selector */}
        <Text style={formStyles.label}>Тип записи</Text>
        <View style={formStyles.typeRow}>
          <TouchableOpacity
            style={[formStyles.typeCard, type === 'episode' && formStyles.typeActive]}
            onPress={() => { setType('episode'); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}
          >
            <Ionicons name="alert-circle" size={28} color={type === 'episode' ? '#ef4444' : colors.textDim} />
            <Text style={[formStyles.typeLabel, type === 'episode' && { color: '#ef4444' }]}>
              Игровой{'\n'}эпизод
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[formStyles.typeCard, type === 'positive' && formStyles.typeActiveGreen]}
            onPress={() => { setType('positive'); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}
          >
            <Ionicons name="sunny" size={28} color={type === 'positive' ? colors.accent : colors.textDim} />
            <Text style={[formStyles.typeLabel, type === 'positive' && { color: colors.accent }]}>
              Позитивный{'\n'}день
            </Text>
          </TouchableOpacity>
        </View>

        {/* Episode-specific fields */}
        {type === 'episode' && (
          <Animated.View entering={FadeIn.duration(300)}>
            <Text style={formStyles.label}>Время (минуты)</Text>
            <TextInput
              style={formStyles.input}
              placeholder="Например: 30"
              placeholderTextColor={colors.textDim}
              keyboardType="numeric"
              value={duration}
              onChangeText={setDuration}
            />

            <Text style={formStyles.label}>Сумма</Text>
            <TextInput
              style={formStyles.input}
              placeholder="Например: 5000"
              placeholderTextColor={colors.textDim}
              keyboardType="numeric"
              value={amount}
              onChangeText={setAmount}
            />

            <Text style={formStyles.label}>Платформа</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={formStyles.chipsScroll}>
              <View style={formStyles.chipsRow}>
                {PLATFORMS.map(p => (
                  <TouchableOpacity
                    key={p}
                    style={[formStyles.chip, platform === p && formStyles.chipActive]}
                    onPress={() => { setPlatform(p === platform ? '' : p); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}
                  >
                    <Text style={[formStyles.chipText, platform === p && formStyles.chipTextActive]}>
                      {p}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
          </Animated.View>
        )}

        {/* Mood Before */}
        <Text style={formStyles.label}>Настроение ДО</Text>
        <View style={formStyles.moodRow}>
          {MOOD_OPTIONS.map(m => (
            <TouchableOpacity
              key={m.value}
              style={[formStyles.moodBtn, moodBefore === m.value && formStyles.moodBtnActive]}
              onPress={() => { setMoodBefore(m.value); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}
            >
              <Text style={formStyles.moodEmoji}>{m.emoji}</Text>
              <Text style={[formStyles.moodLabel, moodBefore === m.value && { color: colors.accent }]}>
                {m.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Mood After */}
        <Text style={formStyles.label}>Настроение ПОСЛЕ</Text>
        <View style={formStyles.moodRow}>
          {MOOD_OPTIONS.map(m => (
            <TouchableOpacity
              key={m.value}
              style={[formStyles.moodBtn, moodAfter === m.value && formStyles.moodBtnActive]}
              onPress={() => { setMoodAfter(m.value); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}
            >
              <Text style={formStyles.moodEmoji}>{m.emoji}</Text>
              <Text style={[formStyles.moodLabel, moodAfter === m.value && { color: colors.accent }]}>
                {m.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Triggers */}
        <Text style={formStyles.label}>Триггеры</Text>
        <View style={formStyles.triggersWrap}>
          {TRIGGERS.map(t => (
            <TouchableOpacity
              key={t}
              style={[formStyles.chip, triggers.includes(t) && formStyles.chipActive]}
              onPress={() => toggleTrigger(t)}
            >
              <Text style={[formStyles.chipText, triggers.includes(t) && formStyles.chipTextActive]}>
                {t}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Notes */}
        <Text style={formStyles.label}>Заметка</Text>
        <TextInput
          style={[formStyles.input, formStyles.textArea]}
          placeholder="Опишите что произошло..."
          placeholderTextColor={colors.textDim}
          multiline
          numberOfLines={4}
          maxLength={500}
          textAlignVertical="top"
          value={notes}
          onChangeText={setNotes}
        />
        <Text style={formStyles.charCount}>{notes.length}/500</Text>

        {/* Save */}
        <TouchableOpacity
          style={[formStyles.saveBtn, saving && { opacity: 0.7 }]}
          onPress={handleSave}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color={colors.bg} />
          ) : (
            <Text style={formStyles.saveBtnText}>Сохранить</Text>
          )}
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </BottomSheetScrollView>
    </KeyboardAvoidingView>
  );
}

const formStyles = StyleSheet.create({
  container: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
  },
  title: {
    fontSize: fontSize.xl,
    fontWeight: '700',
    color: colors.white,
    marginBottom: spacing.lg,
    fontFamily: 'Inter_700Bold',
  },
  label: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.textMuted,
    marginBottom: spacing.sm,
    marginTop: spacing.md,
    fontFamily: 'Inter_600SemiBold',
  },
  typeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  typeCard: {
    flex: 1,
    backgroundColor: colors.bgLighter,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
  },
  typeActive: {
    borderColor: '#ef4444',
    backgroundColor: '#ef444410',
  },
  typeActiveGreen: {
    borderColor: colors.accent,
    backgroundColor: '#22c55e10',
  },
  typeLabel: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.textMuted,
    textAlign: 'center',
    fontFamily: 'Inter_600SemiBold',
  },
  input: {
    backgroundColor: colors.bgLighter,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    color: colors.text,
    fontSize: fontSize.md,
    fontFamily: 'Inter_400Regular',
  },
  textArea: {
    minHeight: 100,
    paddingTop: 14,
  },
  charCount: {
    fontSize: fontSize.xs,
    color: colors.textDim,
    textAlign: 'right',
    marginTop: 4,
    fontFamily: 'Inter_400Regular',
  },
  chipsScroll: {
    marginBottom: -spacing.sm,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  chip: {
    backgroundColor: colors.bgLighter,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  chipActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accent + '15',
  },
  chipText: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    fontFamily: 'Inter_500Medium',
  },
  chipTextActive: {
    color: colors.accent,
  },
  moodRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 4,
  },
  moodBtn: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  moodBtnActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accent + '10',
  },
  moodEmoji: {
    fontSize: 28,
  },
  moodLabel: {
    fontSize: 10,
    color: colors.textDim,
    fontFamily: 'Inter_400Regular',
  },
  triggersWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  saveBtn: {
    backgroundColor: colors.accent,
    paddingVertical: 16,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    marginTop: spacing.xl,
  },
  saveBtnText: {
    fontSize: fontSize.lg,
    fontWeight: '600',
    color: colors.bg,
    fontFamily: 'Inter_600SemiBold',
  },
});

// ── Main Screen ──

export default function DiaryScreen() {
  const { token } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<FilterType>('all');
  const bottomSheetRef = useRef<BottomSheet>(null);
  const snapPoints = useMemo(() => ['90%'], []);

  const diaryQuery = useDiaryEntries(filter === 'all' ? undefined : filter);
  const deleteMutation = useDeleteDiaryEntry();

  const entries = diaryQuery.data?.entries ?? [];
  const loading = diaryQuery.isLoading;
  const fromCache = diaryQuery.data?.fromCache ?? false;

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await diaryQuery.refetch();
    setRefreshing(false);
  }, [diaryQuery]);

  const handleDelete = async (id: string) => {
    try {
      await deleteMutation.mutateAsync(id);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      Alert.alert('Ошибка', 'Не удалось удалить');
    }
  };

  const openForm = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    bottomSheetRef.current?.expand();
  };

  const renderBackdrop = useCallback(
    (props: any) => <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.6} />,
    []
  );

  const renderEmpty = () => (
    <View style={styles.emptyState}>
      <View style={styles.emptyIcon}>
        <Ionicons name="book-outline" size={48} color={colors.textDim} />
      </View>
      <Text style={styles.emptyTitle}>Пока нет записей</Text>
      <Text style={styles.emptyText}>
        Начните вести дневник, чтобы лучше понимать свои триггеры и паттерны
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Дневник</Text>
          <Text style={styles.subtitle}>
            {entries.length} {entries.length === 1 ? 'запись' : entries.length < 5 ? 'записи' : 'записей'}
            {fromCache ? ' (кэш)' : ''}
          </Text>
        </View>
        <SyncIndicator compact />
      </View>

      {/* Filters */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filtersRow}
        style={styles.filtersScroll}
      >
        {FILTERS.map(f => (
          <TouchableOpacity
            key={f.key}
            style={[styles.filterChip, filter === f.key && styles.filterChipActive]}
            onPress={() => { setFilter(f.key); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}
          >
            <Text style={[styles.filterText, filter === f.key && styles.filterTextActive]}>
              {f.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* List */}
      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : (
        <FlatList
          data={entries}
          keyExtractor={item => item.id}
          renderItem={({ item, index }) => (
            <EntryCard entry={item} index={index} onDelete={handleDelete} />
          )}
          ListEmptyComponent={renderEmpty}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.accent}
              colors={[colors.accent]}
              progressBackgroundColor={colors.bgCard}
            />
          }
        />
      )}

      {/* FAB */}
      <TouchableOpacity style={styles.fab} onPress={openForm} activeOpacity={0.8}>
        <Ionicons name="add" size={28} color={colors.bg} />
      </TouchableOpacity>

      {/* Bottom Sheet */}
      <BottomSheet
        ref={bottomSheetRef}
        index={-1}
        snapPoints={snapPoints}
        enablePanDownToClose
        backdropComponent={renderBackdrop}
        backgroundStyle={{ backgroundColor: colors.bgCard }}
        handleIndicatorStyle={{ backgroundColor: colors.textDim, width: 40 }}
        keyboardBehavior="interactive"
        keyboardBlurBehavior="restore"
        android_keyboardInputMode="adjustResize"
      >
        <AddEntryForm
          onSave={() => diaryQuery.refetch()}
          onClose={() => bottomSheetRef.current?.close()}
        />
      </BottomSheet>
    </SafeAreaView>
  );
}

// ── Styles ──

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  title: {
    fontSize: fontSize.xl,
    fontWeight: '700',
    color: colors.white,
    fontFamily: 'Inter_700Bold',
  },
  subtitle: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    marginTop: spacing.xs,
    fontFamily: 'Inter_400Regular',
  },
  filtersScroll: {
    maxHeight: 52,
  },
  filtersRow: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  filterChip: {
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  filterChipActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accent + '15',
  },
  filterText: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    fontFamily: 'Inter_500Medium',
  },
  filterTextActive: {
    color: colors.accent,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 100,
    flexGrow: 1,
  },
  loadingWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: 80,
  },
  emptyIcon: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.bgCard,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  emptyTitle: {
    fontSize: fontSize.lg,
    fontWeight: '600',
    color: colors.white,
    marginBottom: spacing.sm,
    fontFamily: 'Inter_600SemiBold',
  },
  emptyText: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    textAlign: 'center',
    maxWidth: 280,
    lineHeight: 20,
    fontFamily: 'Inter_400Regular',
  },
  fab: {
    position: 'absolute',
    right: spacing.lg,
    bottom: 24,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: colors.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
});
