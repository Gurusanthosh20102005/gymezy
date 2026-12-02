import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, Modal, TouchableOpacity, StyleSheet } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../theme/ThemeContext';
import { AppColors } from '../theme/appTheme';

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

const parseTime12h = (raw) => {
  const match = String(raw || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return { hour: 6, minute: 0, period: 'AM' };
  let h = parseInt(match[1], 10);
  if (h < 1 || h > 12) h = 12;
  let m = parseInt(match[2], 10);
  if (m < 0 || m > 59) m = 0;
  const period = match[3].toUpperCase() === 'PM' ? 'PM' : 'AM';
  return { hour: h, minute: m, period };
};

const formatTime12h = (hour, minute, period) => {
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return `${hh}:${mm} ${period}`;
};

export const ClockTimePickerModal = ({
  visible,
  title = 'Select Time',
  value = '06:00 AM',
  onCancel,
  onConfirm,
}) => {
  const { isDark } = useTheme();
  const [mode, setMode] = useState('hour'); // 'hour' | 'minute'
  const [hour, setHour] = useState(6);
  const [minute, setMinute] = useState(0);
  const [period, setPeriod] = useState('AM');

  useEffect(() => {
    if (visible) {
      const parsed = parseTime12h(value);
      setHour(parsed.hour);
      setMinute(parsed.minute);
      setPeriod(parsed.period);
      setMode('hour');
    }
  }, [visible, value]);

  const DIAL_SIZE = 236;
  const CENTER = DIAL_SIZE / 2;
  const RADIUS = 88;
  const ITEM_SIZE = 38;

  const angleDeg = useMemo(() => {
    if (mode === 'hour') {
      return (hour % 12) * 30;
    }
    return minute * 6;
  }, [mode, hour, minute]);

  const dialItems = mode === 'hour' ? HOURS : MINUTES;

  const cardBg = isDark ? AppColors.darkCard : '#FFFFFF';
  const dialBg = isDark ? 'rgba(255,255,255,0.06)' : '#F1F5F9';
  const textPrimary = isDark ? '#F8FAFC' : '#0F172A';
  const textMuted = isDark ? '#94A3B8' : '#64748B';
  const borderCol = isDark ? AppColors.darkBorder : '#E2E8F0';
  const accent = AppColors.primaryColor;

  return (
    <Modal
      visible={Boolean(visible)}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <TouchableOpacity
        activeOpacity={1}
        onPress={onCancel}
        style={styles.overlay}
      >
        <View
          onStartShouldSetResponder={() => true}
          style={[
            styles.card,
            { backgroundColor: cardBg, borderColor: borderCol },
          ]}
        >
          {/* Title */}
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: textMuted }]}>{title}</Text>
            <TouchableOpacity onPress={onCancel} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <MaterialIcons name="close" size={20} color={textMuted} />
            </TouchableOpacity>
          </View>

          {/* Digital Display + AM/PM */}
          <View style={styles.digitalRow}>
            <View style={styles.timeBoxes}>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setMode('hour')}
                style={[
                  styles.timeBox,
                  {
                    backgroundColor: mode === 'hour' ? `${accent}18` : dialBg,
                    borderColor: mode === 'hour' ? accent : 'transparent',
                  },
                ]}
              >
                <Text style={[styles.timeDigits, { color: mode === 'hour' ? accent : textPrimary }]}>
                  {String(hour).padStart(2, '0')}
                </Text>
              </TouchableOpacity>

              <Text style={[styles.colon, { color: textPrimary }]}>:</Text>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setMode('minute')}
                style={[
                  styles.timeBox,
                  {
                    backgroundColor: mode === 'minute' ? `${accent}18` : dialBg,
                    borderColor: mode === 'minute' ? accent : 'transparent',
                  },
                ]}
              >
                <Text style={[styles.timeDigits, { color: mode === 'minute' ? accent : textPrimary }]}>
                  {String(minute).padStart(2, '0')}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.periodCol, { borderColor: borderCol }]}>
              {['AM', 'PM'].map((p) => {
                const active = period === p;
                return (
                  <TouchableOpacity
                    key={p}
                    activeOpacity={0.8}
                    onPress={() => setPeriod(p)}
                    style={[
                      styles.periodBtn,
                      { backgroundColor: active ? accent : 'transparent' },
                    ]}
                  >
                    <Text style={[styles.periodText, { color: active ? '#FFFFFF' : textMuted }]}>
                      {p}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Analog Clock Dial */}
          <View style={styles.dialWrapper}>
            <View
              style={[
                styles.dial,
                {
                  width: DIAL_SIZE,
                  height: DIAL_SIZE,
                  borderRadius: DIAL_SIZE / 2,
                  backgroundColor: dialBg,
                },
              ]}
            >
              {/* Clock Hand */}
              <View
                pointerEvents="none"
                style={[
                  styles.handPivot,
                  {
                    left: CENTER,
                    top: CENTER,
                    transform: [{ rotate: `${angleDeg}deg` }],
                  },
                ]}
              >
                <View style={[styles.handLine, { height: RADIUS - 14, backgroundColor: accent }]} />
              </View>

              {/* Center Pivot Dot */}
              <View style={[styles.centerDot, { left: CENTER - 4, top: CENTER - 4, backgroundColor: accent }]} />

              {/* Dial Numbers */}
              {dialItems.map((val, idx) => {
                const rad = ((idx * 30 - 90) * Math.PI) / 180;
                const x = CENTER + RADIUS * Math.cos(rad) - ITEM_SIZE / 2;
                const y = CENTER + RADIUS * Math.sin(rad) - ITEM_SIZE / 2;
                const isSelected = mode === 'hour' ? hour === val : minute === val;

                return (
                  <TouchableOpacity
                    key={val}
                    activeOpacity={0.75}
                    onPress={() => {
                      if (mode === 'hour') {
                        setHour(val);
                        setMode('minute');
                      } else {
                        setMinute(val);
                      }
                    }}
                    style={[
                      styles.dialItem,
                      {
                        left: x,
                        top: y,
                        width: ITEM_SIZE,
                        height: ITEM_SIZE,
                        borderRadius: ITEM_SIZE / 2,
                        backgroundColor: isSelected ? accent : 'transparent',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dialItemText,
                        { color: isSelected ? '#FFFFFF' : textPrimary },
                      ]}
                    >
                      {mode === 'hour' ? val : String(val).padStart(2, '0')}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Actions */}
          <View style={styles.actionsRow}>
            <TouchableOpacity
              onPress={onCancel}
              style={[styles.actionBtn, { borderColor: borderCol }]}
            >
              <Text style={[styles.actionText, { color: textMuted }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => onConfirm?.(formatTime12h(hour, minute, period))}
              style={[styles.actionBtn, { backgroundColor: accent, borderColor: accent }]}
            >
              <Text style={[styles.actionText, { color: '#FFFFFF' }]}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 330,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 12.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  digitalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
    gap: 10,
  },
  timeBoxes: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  timeBox: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeDigits: {
    fontSize: 30,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  colon: {
    fontSize: 28,
    fontWeight: '800',
    marginHorizontal: 6,
  },
  periodCol: {
    borderWidth: 1,
    borderRadius: 10,
    overflow: 'hidden',
    width: 54,
  },
  periodBtn: {
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  dialWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  dial: {
    position: 'relative',
  },
  handPivot: {
    position: 'absolute',
    width: 2,
    height: 2,
  },
  handLine: {
    position: 'absolute',
    width: 2,
    left: -1,
    bottom: 0,
    borderRadius: 2,
  },
  centerDot: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dialItem: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialItemText: {
    fontSize: 14,
    fontWeight: '700',
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  actionBtn: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    minWidth: 78,
    alignItems: 'center',
  },
  actionText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
});

export default ClockTimePickerModal;
