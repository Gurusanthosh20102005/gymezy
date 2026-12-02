import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  RefreshControl,
  StatusBar,
  Platform,
} from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { AppColors } from '../theme/appTheme';
import { useAuth } from '../context/AuthContext';
import { apiService } from '../services/apiService';
import { getSafeImageUri } from '../utils/mediaUtils';

const STAR_LEVELS = [5, 4, 3, 2, 1];
const STAR_COLOR = '#F59E0B';

const computeMetrics = (list = []) => {
  if (!Array.isArray(list) || list.length === 0) {
    return {
      averageRating: '0.0',
      numericRating: 0,
      totalReviews: 0,
      histograms: STAR_LEVELS.map((stars) => ({ stars, count: 0, percent: 0 })),
    };
  }
  let sum = 0;
  const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  list.forEach((rev) => {
    const val = Number(rev.rating) || 5;
    const star = Math.max(1, Math.min(5, Math.round(val)));
    counts[star] = (counts[star] || 0) + 1;
    sum += val;
  });
  const avg = (sum / list.length).toFixed(1);
  return {
    averageRating: avg,
    numericRating: Number(avg),
    totalReviews: list.length,
    histograms: STAR_LEVELS.map((stars) => ({
      stars,
      count: counts[stars] || 0,
      percent: Math.round(((counts[stars] || 0) / list.length) * 100),
    })),
  };
};

const StarRow = ({ rating, size = 14 }) => {
  const rounded = Math.round(Number(rating) || 0);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
      {[1, 2, 3, 4, 5].map((idx) => (
        <MaterialIcons
          key={idx}
          name={idx <= rounded ? 'star' : 'star-border'}
          size={size}
          color={idx <= rounded ? STAR_COLOR : '#CBD5E1'}
        />
      ))}
    </View>
  );
};

export const ReviewsScreen = ({ navigation }) => {
  const { isDark } = useTheme();
  const { gym } = useAuth();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? StatusBar.currentHeight || 36 : 44
  );

  const gymId = gym?._id || gym?.id || gym?.partnerId;

  const [activeTab, setActiveTab] = useState('gym'); // 'gym' | 'trainer'
  const [starFilter, setStarFilter] = useState('all'); // 'all' | 5 | 4 | 3 | 2 | 1
  const [selectedTrainerId, setSelectedTrainerId] = useState('all');

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [gymReviews, setGymReviews] = useState([]);
  const [gymSummary, setGymSummary] = useState(() => computeMetrics([]));
  const [trainers, setTrainers] = useState([]);
  const [trainerReviews, setTrainerReviews] = useState([]);

  const palette = useMemo(
    () => ({
      bg: isDark ? '#0B0F17' : '#F8FAFC',
      card: isDark ? '#141B29' : '#FFFFFF',
      border: isDark ? '#243044' : '#E2E8F0',
      text: isDark ? '#F8FAFC' : '#0F172A',
      muted: isDark ? '#94A3B8' : '#64748B',
      accent: AppColors.primaryColor,
      track: isDark ? '#243044' : '#E2E8F0',
      pillBg: isDark ? '#1E293B' : '#F1F5F9',
    }),
    [isDark]
  );

  const fetchAllReviews = useCallback(async () => {
    if (!gymId) {
      setIsLoading(false);
      return;
    }
    try {
      const [gData, empRes] = await Promise.all([
        apiService.getGymReviews(gymId).catch(() => ({})),
        apiService.getEmployees({ gymId, role: 'Trainer', limit: 100 }).catch(() => null),
      ]);

      const gList = Array.isArray(gData?.reviews) ? gData.reviews : [];
      setGymReviews(gList);
      setGymSummary(
        gData?.totalReviews !== undefined
          ? {
              averageRating: gData.averageRating || '0.0',
              numericRating: Number(gData.numericRating || 0),
              totalReviews: Number(gData.totalReviews || 0),
              histograms: Array.isArray(gData.histograms)
                ? gData.histograms.map((h) => ({
                    stars: h.stars,
                    count: h.count,
                    percent: Math.round((Number(h.ratio) || 0) * 100),
                  }))
                : computeMetrics(gList).histograms,
            }
          : computeMetrics(gList)
      );

      const rawTrainers = Array.isArray(empRes)
        ? empRes
        : Array.isArray(empRes?.employees)
          ? empRes.employees
          : Array.isArray(gym?.trainers)
            ? gym.trainers
            : [];
      const activeTrainers = rawTrainers.filter((t) => t && (t._id || t.id));

      const trainerResults = await Promise.all(
        activeTrainers.map(async (tr) => {
          const tId = tr._id || tr.id;
          const tData = await apiService.getTrainerReviews(gymId, tId).catch(() => ({}));
          const reviews = Array.isArray(tData?.reviews) ? tData.reviews : [];
          return {
            trainer: {
              id: String(tId),
              name: tr.name || tData?.trainerName || 'Trainer',
              totalReviews: Number(tData?.totalReviews ?? reviews.length),
            },
            reviews: reviews.map((rev, idx) => ({
              ...rev,
              id: rev.id || rev._id || `${tId}-${idx}`,
              trainerId: String(tId),
              trainerName: tr.name || tData?.trainerName || 'Trainer',
            })),
          };
        })
      );

      setTrainers(trainerResults.map((r) => r.trainer));
      const merged = trainerResults
        .flatMap((r) => r.reviews)
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      setTrainerReviews(merged);
    } finally {
      setIsLoading(false);
    }
  }, [gymId, gym?.trainers]);

  useEffect(() => {
    fetchAllReviews();
  }, [fetchAllReviews]);

  const onRefresh = async () => {
    setIsRefreshing(true);
    await fetchAllReviews();
    setIsRefreshing(false);
  };

  const activeTrainerBaseList = useMemo(() => {
    if (selectedTrainerId === 'all') return trainerReviews;
    return trainerReviews.filter((r) => r.trainerId === selectedTrainerId);
  }, [trainerReviews, selectedTrainerId]);

  const currentSummary = useMemo(() => {
    if (activeTab === 'gym') return gymSummary;
    return computeMetrics(activeTrainerBaseList);
  }, [activeTab, gymSummary, activeTrainerBaseList]);

  const filteredReviews = useMemo(() => {
    const source = activeTab === 'gym' ? gymReviews : activeTrainerBaseList;
    if (starFilter === 'all') return source;
    const target = Number(starFilter);
    return source.filter((r) => Math.round(Number(r.rating) || 5) === target);
  }, [activeTab, gymReviews, activeTrainerBaseList, starFilter]);

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        translucent
        backgroundColor="transparent"
      />

      {/* Minimal Header */}
      <View
        style={[
          styles.header,
          {
            paddingTop: topInset + 8,
            backgroundColor: palette.card,
            borderBottomColor: palette.border,
          },
        ]}
      >
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={[styles.backBtn, { borderColor: palette.border }]}
        >
          <MaterialIcons name="arrow-back" size={20} color={palette.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: palette.text }]}>Reviews</Text>
          <Text style={[styles.headerSub, { color: palette.muted }]} numberOfLines={1}>
            {gym?.name || 'Your Gym'}
          </Text>
        </View>
      </View>

      {/* Two-Tab Segmented Switcher */}
      <View style={[styles.tabContainer, { backgroundColor: palette.card, borderBottomColor: palette.border }]}>
        <View style={[styles.segmentBar, { backgroundColor: palette.pillBg }]}>
          {[
            { key: 'gym', label: `Gym (${gymSummary.totalReviews})` },
            { key: 'trainer', label: `Trainers (${trainerReviews.length})` },
          ].map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                activeOpacity={0.85}
                onPress={() => {
                  setActiveTab(tab.key);
                  setStarFilter('all');
                }}
                style={[
                  styles.segmentBtn,
                  isActive && { backgroundColor: palette.card },
                ]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    { color: isActive ? palette.accent : palette.muted },
                  ]}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: Math.max(insets.bottom, 24) + 16 }}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor={palette.accent} />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Rating Summary Card */}
        <View style={[styles.summaryCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
          <View style={styles.summaryTop}>
            <Text style={[styles.bigScore, { color: palette.text }]}>
              {currentSummary.averageRating}
            </Text>
            <View>
              <StarRow rating={currentSummary.numericRating} size={16} />
              <Text style={[styles.reviewCountText, { color: palette.muted }]}>
                {currentSummary.totalReviews} {currentSummary.totalReviews === 1 ? 'review' : 'reviews'}
              </Text>
            </View>
          </View>

          <View style={styles.histogramList}>
            {currentSummary.histograms.map((h) => (
              <View key={h.stars} style={styles.histogramRow}>
                <Text style={[styles.histStarLabel, { color: palette.muted }]}>{h.stars}★</Text>
                <View style={[styles.histTrack, { backgroundColor: palette.track }]}>
                  <View
                    style={[
                      styles.histFill,
                      { width: `${h.percent}%`, backgroundColor: palette.accent },
                    ]}
                  />
                </View>
                <Text style={[styles.histCountLabel, { color: palette.muted }]}>{h.count}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Trainer Filter Chips (Trainer Reviews Tab) */}
        {activeTab === 'trainer' && trainers.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginBottom: 10 }}
            contentContainerStyle={{ gap: 8 }}
          >
            <TouchableOpacity
              onPress={() => setSelectedTrainerId('all')}
              style={[
                styles.filterChip,
                {
                  backgroundColor: selectedTrainerId === 'all' ? palette.accent : palette.card,
                  borderColor: selectedTrainerId === 'all' ? palette.accent : palette.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  { color: selectedTrainerId === 'all' ? '#FFFFFF' : palette.text },
                ]}
              >
                All Trainers ({trainerReviews.length})
              </Text>
            </TouchableOpacity>
            {trainers.map((tr) => {
              const active = selectedTrainerId === tr.id;
              return (
                <TouchableOpacity
                  key={tr.id}
                  onPress={() => setSelectedTrainerId(tr.id)}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? palette.accent : palette.card,
                      borderColor: active ? palette.accent : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      { color: active ? '#FFFFFF' : palette.text },
                    ]}
                  >
                    {tr.name} ({tr.totalReviews})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {/* Star Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginBottom: 14 }}
          contentContainerStyle={{ gap: 8 }}
        >
          {['all', ...STAR_LEVELS].map((lvl) => {
            const active = starFilter === lvl;
            return (
              <TouchableOpacity
                key={String(lvl)}
                onPress={() => setStarFilter(lvl)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? palette.accent : palette.card,
                    borderColor: active ? palette.accent : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: active ? '#FFFFFF' : palette.text },
                  ]}
                >
                  {lvl === 'all' ? 'All Ratings' : `${lvl} ★`}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Reviews List */}
        {isLoading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={palette.accent} />
          </View>
        ) : filteredReviews.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <MaterialIcons name="rate-review" size={32} color={palette.muted} />
            <Text style={[styles.emptyTitle, { color: palette.text }]}>No reviews yet</Text>
            <Text style={[styles.emptySub, { color: palette.muted }]}>
              Member reviews matching this filter will appear here.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {filteredReviews.map((rev, idx) => {
              const avatarUri = getSafeImageUri(rev.userImageUrl);
              return (
                <View
                  key={rev.id || rev._id || idx}
                  style={[styles.reviewCard, { backgroundColor: palette.card, borderColor: palette.border }]}
                >
                  <View style={styles.reviewHeader}>
                    {avatarUri ? (
                      <Image source={{ uri: avatarUri }} style={styles.avatar} />
                    ) : (
                      <View style={[styles.avatarFallback, { backgroundColor: palette.pillBg }]}>
                        <Text style={[styles.avatarInitial, { color: palette.text }]}>
                          {(rev.userName || 'M').charAt(0).toUpperCase()}
                        </Text>
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.reviewerName, { color: palette.text }]} numberOfLines={1}>
                        {rev.userName || 'Gym Member'}
                      </Text>
                      <Text style={[styles.reviewMeta, { color: palette.muted }]} numberOfLines={1}>
                        {rev.bookingType || 'Member'} • {rev.timeAgo || rev.date || 'Recent'}
                      </Text>
                    </View>
                    <StarRow rating={rev.rating} size={14} />
                  </View>

                  {activeTab === 'trainer' && rev.trainerName ? (
                    <View style={[styles.trainerPill, { backgroundColor: palette.pillBg, borderColor: palette.border }]}>
                      <Text style={[styles.trainerPillText, { color: palette.muted }]}>
                        Trainer: <Text style={{ color: palette.text, fontWeight: '600' }}>{rev.trainerName}</Text>
                      </Text>
                    </View>
                  ) : null}

                  {rev.comment ? (
                    <Text style={[styles.commentText, { color: palette.text }]}>{rev.comment}</Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 18, fontWeight: '700' },
  headerSub: { fontSize: 12, marginTop: 1 },
  tabContainer: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  segmentBar: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  segmentText: { fontSize: 13, fontWeight: '700' },
  summaryCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    marginBottom: 14,
  },
  summaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 14,
  },
  bigScore: { fontSize: 36, fontWeight: '700', lineHeight: 40 },
  reviewCountText: { fontSize: 12, marginTop: 3 },
  histogramList: { gap: 6 },
  histogramRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  histStarLabel: { width: 26, fontSize: 12, fontWeight: '600' },
  histTrack: { flex: 1, height: 6, borderRadius: 999, overflow: 'hidden' },
  histFill: { height: '100%', borderRadius: 999 },
  histCountLabel: { width: 24, textAlign: 'right', fontSize: 12 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterChipText: { fontSize: 12, fontWeight: '600' },
  centerBox: { paddingVertical: 48, alignItems: 'center' },
  emptyCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 28,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', marginTop: 4 },
  emptySub: { fontSize: 12.5, textAlign: 'center' },
  reviewCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
  },
  reviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: { width: 38, height: 38, borderRadius: 19 },
  avatarFallback: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: { fontSize: 15, fontWeight: '700' },
  reviewerName: { fontSize: 14, fontWeight: '600' },
  reviewMeta: { fontSize: 11.5, marginTop: 1 },
  trainerPill: {
    alignSelf: 'flex-start',
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  trainerPillText: { fontSize: 11.5 },
  commentText: { fontSize: 13.5, lineHeight: 20, marginTop: 10 },
});
