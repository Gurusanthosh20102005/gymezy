import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Card,
  Segmented,
  Select,
  Progress,
  Rate,
  Avatar,
  Empty,
  Spin,
  Button,
  Row,
  Col,
  Tag,
} from 'antd';
import { StarFilled, ReloadOutlined, UserOutlined } from '@ant-design/icons';
import { useSelector } from 'react-redux';
import { useTheme } from '../../theme/ThemeContext';
import { apiClient } from '../../services/apiClient';

const { Option } = Select;

const STAR_LEVELS = [5, 4, 3, 2, 1];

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

export const ReviewsManagement = () => {
  const { isDarkMode } = useTheme();
  const { user } = useSelector((state) => state.auth || {});
  const gymProfile = useSelector((state) => state.gym?.gymProfile || {});

  const gym = user?.gym || gymProfile || {};
  const gymId = gym._id || gym.id || user?.gymId?._id || user?.gymId || user?.partnerId;

  const [activeTab, setActiveTab] = useState('gym'); // 'gym' | 'trainer'
  const [starFilter, setStarFilter] = useState('all'); // 'all' | 5 | 4 | 3 | 2 | 1
  const [selectedTrainerId, setSelectedTrainerId] = useState('all');

  const [loading, setLoading] = useState(false);
  const [gymReviews, setGymReviews] = useState([]);
  const [gymSummary, setGymSummary] = useState(() => computeMetrics([]));
  const [trainers, setTrainers] = useState([]);
  const [trainerReviews, setTrainerReviews] = useState([]);

  const palette = useMemo(
    () => ({
      surface: isDarkMode ? '#141414' : '#ffffff',
      subtleSurface: isDarkMode ? '#0d0d0d' : '#f8fafc',
      border: isDarkMode ? '#262626' : '#e2e8f0',
      text: isDarkMode ? '#f8fafc' : '#0f172a',
      muted: isDarkMode ? '#94a3b8' : '#64748b',
      accent: '#1677ff',
      star: '#f59e0b',
    }),
    [isDarkMode]
  );

  const loadReviews = useCallback(async () => {
    if (!gymId) return;
    setLoading(true);
    try {
      const [gymRes, empRes] = await Promise.all([
        apiClient.get(`/gyms/${gymId}/reviews`).catch(() => null),
        apiClient.get('/employees', { params: { gymId, role: 'Trainer', limit: 100 } }).catch(() => null),
      ]);

      const gData = gymRes?.data?.data || {};
      const gList = Array.isArray(gData.reviews) ? gData.reviews : [];
      setGymReviews(gList);
      setGymSummary(
        gData.totalReviews !== undefined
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

      const empRaw = empRes?.data?.data;
      const empList = Array.isArray(empRaw)
        ? empRaw
        : Array.isArray(empRaw?.employees)
          ? empRaw.employees
          : Array.isArray(gym.trainers)
            ? gym.trainers
            : [];

      const activeTrainers = empList.filter((t) => t && (t._id || t.id));
      const trainerResponses = await Promise.all(
        activeTrainers.map(async (tr) => {
          const tId = tr._id || tr.id;
          const res = await apiClient
            .get(`/gyms/${gymId}/trainers/${tId}/reviews`)
            .catch(() => null);
          const tData = res?.data?.data || {};
          const reviews = Array.isArray(tData.reviews) ? tData.reviews : [];
          return {
            trainer: {
              id: String(tId),
              name: tr.name || tData.trainerName || 'Trainer',
              specialty: tr.specialty || tr.specialization || 'Trainer',
              rating: Number(tData.numericRating || tr.rating || 0),
              totalReviews: Number(tData.totalReviews ?? reviews.length),
            },
            reviews: reviews.map((rev, idx) => ({
              ...rev,
              id: rev.id || rev._id || `${tId}-${idx}`,
              trainerId: String(tId),
              trainerName: tr.name || tData.trainerName || 'Trainer',
              trainerSpecialty: tr.specialty || tr.specialization || 'Trainer',
            })),
          };
        })
      );

      setTrainers(trainerResponses.map((r) => r.trainer));
      const mergedTrainerReviews = trainerResponses
        .flatMap((r) => r.reviews)
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      setTrainerReviews(mergedTrainerReviews);
    } finally {
      setLoading(false);
    }
  }, [gymId, gym.trainers]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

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
    const targetStar = Number(starFilter);
    return source.filter((r) => Math.round(Number(r.rating) || 5) === targetStar);
  }, [activeTab, gymReviews, activeTrainerBaseList, starFilter]);

  return (
    <div style={{ maxWidth: 1120, margin: '0 auto' }}>
      {/* Page Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          marginBottom: 20,
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: palette.text }}>
            Reviews &amp; Ratings
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: palette.muted }}>
            Verified member feedback for {gym?.name || 'your gym'} and trainers
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Segmented
            value={activeTab}
            onChange={(val) => {
              setActiveTab(val);
              setStarFilter('all');
            }}
            options={[
              { label: `Gym Reviews (${gymSummary.totalReviews})`, value: 'gym' },
              { label: `Trainer Reviews (${trainerReviews.length})`, value: 'trainer' },
            ]}
          />
          <Button
            icon={<ReloadOutlined />}
            onClick={loadReviews}
            loading={loading}
            style={{ borderRadius: 8 }}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Rating Summary Card */}
      <Card
        style={{
          backgroundColor: palette.surface,
          borderColor: palette.border,
          borderRadius: 12,
          marginBottom: 16,
        }}
        styles={{ body: { padding: '20px 24px' } }}
      >
        <Row gutter={[24, 16]} align="middle">
          <Col xs={24} md={8}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <div
                style={{
                  fontSize: 44,
                  fontWeight: 700,
                  lineHeight: 1,
                  color: palette.text,
                  letterSpacing: '-0.02em',
                }}
              >
                {currentSummary.averageRating}
              </div>
              <div>
                <Rate
                  disabled
                  allowHalf
                  value={currentSummary.numericRating}
                  style={{ fontSize: 16, color: palette.star }}
                />
                <div style={{ fontSize: 12.5, color: palette.muted, marginTop: 4 }}>
                  Based on {currentSummary.totalReviews}{' '}
                  {currentSummary.totalReviews === 1 ? 'review' : 'reviews'}
                </div>
              </div>
            </div>
          </Col>

          <Col xs={24} md={16}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {currentSummary.histograms.map((h) => (
                <div
                  key={h.stars}
                  style={{ display: 'flex', alignItems: 'center', gap: 10 }}
                >
                  <span
                    style={{
                      width: 32,
                      fontSize: 12,
                      fontWeight: 600,
                      color: palette.muted,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                    }}
                  >
                    {h.stars}
                    <StarFilled style={{ fontSize: 11, color: palette.star }} />
                  </span>
                  <Progress
                    percent={h.percent}
                    showInfo={false}
                    strokeColor={palette.accent}
                    railColor={isDarkMode ? '#262626' : '#e2e8f0'}
                    size="small"
                    style={{ flex: 1, margin: 0 }}
                  />
                  <span
                    style={{
                      width: 32,
                      textAlign: 'right',
                      fontSize: 12,
                      color: palette.muted,
                    }}
                  >
                    {h.count}
                  </span>
                </div>
              ))}
            </div>
          </Col>
        </Row>
      </Card>

      {/* Filter Bar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {['all', ...STAR_LEVELS].map((lvl) => {
            const isActive = starFilter === lvl;
            return (
              <Button
                key={String(lvl)}
                size="small"
                type={isActive ? 'primary' : 'default'}
                onClick={() => setStarFilter(lvl)}
                style={{
                  borderRadius: 999,
                  fontSize: 12.5,
                  fontWeight: 600,
                  backgroundColor: isActive ? palette.accent : palette.surface,
                  borderColor: isActive ? palette.accent : palette.border,
                  color: isActive ? '#ffffff' : palette.text,
                }}
              >
                {lvl === 'all' ? 'All Ratings' : `${lvl} ★`}
              </Button>
            );
          })}
        </div>

        {activeTab === 'trainer' && (
          <Select
            value={selectedTrainerId}
            onChange={setSelectedTrainerId}
            style={{ minWidth: 230 }}
          >
            <Option value="all">
              All Trainers ({trainerReviews.length})
            </Option>
            {trainers.map((tr) => (
              <Option key={tr.id} value={tr.id}>
                {tr.name} ({tr.totalReviews} {tr.totalReviews === 1 ? 'review' : 'reviews'})
              </Option>
            ))}
          </Select>
        )}
      </div>

      {/* Reviews List */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '56px 0' }}>
          <Spin size="large" />
        </div>
      ) : filteredReviews.length === 0 ? (
        <Card
          style={{
            backgroundColor: palette.surface,
            borderColor: palette.border,
            borderRadius: 12,
          }}
        >
          <Empty
            description={
              <span style={{ color: palette.muted }}>
                No reviews match the selected filter yet.
              </span>
            }
          />
        </Card>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filteredReviews.map((rev, index) => (
            <Card
              key={rev.id || rev._id || index}
              style={{
                backgroundColor: palette.surface,
                borderColor: palette.border,
                borderRadius: 12,
              }}
              styles={{ body: { padding: '16px 20px' } }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Avatar
                    src={rev.userImageUrl || undefined}
                    icon={!rev.userImageUrl ? <UserOutlined /> : undefined}
                    style={{
                      backgroundColor: isDarkMode ? '#1e293b' : '#e2e8f0',
                      color: palette.text,
                      fontWeight: 600,
                    }}
                  >
                    {(rev.userName || 'M').charAt(0).toUpperCase()}
                  </Avatar>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14, color: palette.text }}>
                      {rev.userName || 'Gym Member'}
                    </div>
                    <div style={{ fontSize: 12, color: palette.muted, marginTop: 2 }}>
                      {rev.bookingType || 'Member'} • {rev.timeAgo || rev.date || 'Recent'}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {activeTab === 'trainer' && rev.trainerName && (
                    <Tag
                      style={{
                        margin: 0,
                        backgroundColor: palette.subtleSurface,
                        borderColor: palette.border,
                        color: palette.text,
                        fontWeight: 500,
                      }}
                    >
                      Trainer: {rev.trainerName}
                    </Tag>
                  )}
                  <Rate
                    disabled
                    value={Number(rev.rating) || 5}
                    style={{ fontSize: 13, color: palette.star }}
                  />
                </div>
              </div>

              {rev.comment ? (
                <p
                  style={{
                    margin: '12px 0 0',
                    fontSize: 13.5,
                    lineHeight: 1.55,
                    color: palette.text,
                  }}
                >
                  {rev.comment}
                </p>
              ) : null}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default ReviewsManagement;
