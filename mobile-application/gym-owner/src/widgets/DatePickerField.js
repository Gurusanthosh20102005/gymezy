import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../theme/ThemeContext';
import { AppColors } from '../theme/appTheme';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const toIsoDate = (dateObj) => {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const formatIsoToDDMMYYYY = (isoStr) => {
  if (!isoStr || typeof isoStr !== 'string') return '';
  const match = isoStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoStr;
  return `${match[3]}-${match[2]}-${match[1]}`;
};

const parseIsoDate = (isoStr) => {
  if (!isoStr || typeof isoStr !== 'string') return new Date();
  const match = isoStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return new Date();
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
};

/**
 * Minimal, pure-JS Calendar DatePickerField.
 * Stores/emits ISO YYYY-MM-DD while displaying DD-MM-YYYY.
 */
export const DatePickerField = ({
  label,
  required = false,
  value,
  onChange,
  placeholder = 'DD-MM-YYYY',
  compact = false,
  minDate,
  maxDate,
}) => {
  const { isDark } = useTheme();
  const [open, setOpen] = useState(false);

  const selectedDate = useMemo(() => parseIsoDate(value), [value]);
  const [viewYear, setViewYear] = useState(selectedDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(selectedDate.getMonth());

  const todayIso = toIsoDate(new Date());

  const openCalendar = () => {
    const base = parseIsoDate(value);
    setViewYear(base.getFullYear());
    setViewMonth(base.getMonth());
    setOpen(true);
  };

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const calendarCells = useMemo(() => {
    const firstDayIdx = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDayIdx; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(new Date(viewYear, viewMonth, d));
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [viewYear, viewMonth]);

  const palette = {
    surface: isDark ? '#141B29' : '#F8FAFC',
    modalBg: isDark ? '#141B29' : '#FFFFFF',
    border: isDark ? '#243044' : '#CBD5E1',
    text: isDark ? '#F8FAFC' : '#0F172A',
    muted: isDark ? '#94A3B8' : '#64748B',
    accent: AppColors.primaryColor,
  };

  const displayText = value ? formatIsoToDDMMYYYY(value) : placeholder;

  return (
    <View style={compact ? undefined : styles.wrapper}>
      {label ? (
        <Text style={[styles.label, { color: isDark ? '#CBD5E1' : '#334155' }]}>
          {label} {required ? <Text style={styles.required}>*</Text> : null}
        </Text>
      ) : null}

      <TouchableOpacity
        activeOpacity={0.8}
        onPress={openCalendar}
        style={[
          styles.trigger,
          compact && { height: 38, minHeight: 38 },
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Text
          style={[
            styles.triggerText,
            { color: value ? palette.text : palette.muted },
          ]}
        >
          {displayText}
        </Text>
        <MaterialIcons name="calendar-today" size={16} color={palette.muted} />
      </TouchableOpacity>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setOpen(false)}
          style={styles.backdrop}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={[
              styles.card,
              { backgroundColor: palette.modalBg, borderColor: palette.border },
            ]}
          >
            {/* Month Header */}
            <View style={[styles.monthHeader, { borderBottomColor: palette.border }]}>
              <TouchableOpacity onPress={goPrevMonth} style={styles.navBtn}>
                <MaterialIcons name="chevron-left" size={22} color={palette.text} />
              </TouchableOpacity>
              <Text style={[styles.monthTitle, { color: palette.text }]}>
                {MONTHS[viewMonth]} {viewYear}
              </Text>
              <TouchableOpacity onPress={goNextMonth} style={styles.navBtn}>
                <MaterialIcons name="chevron-right" size={22} color={palette.text} />
              </TouchableOpacity>
            </View>

            {/* Weekday Headers */}
            <View style={styles.weekRow}>
              {WEEKDAYS.map((day) => (
                <Text key={day} style={[styles.weekLabel, { color: palette.muted }]}>
                  {day}
                </Text>
              ))}
            </View>

            {/* Days Grid */}
            <View style={styles.daysGrid}>
              {calendarCells.map((dateObj, idx) => {
                if (!dateObj) {
                  return <View key={`empty-${idx}`} style={styles.dayCell} />;
                }
                const iso = toIsoDate(dateObj);
                const isSelected = iso === value;
                const isToday = iso === todayIso;
                const isDisabled = Boolean((minDate && iso < minDate) || (maxDate && iso > maxDate));
                return (
                  <TouchableOpacity
                    key={iso}
                    activeOpacity={isDisabled ? 1 : 0.8}
                    disabled={isDisabled}
                    onPress={() => {
                      if (isDisabled) return;
                      onChange?.(iso);
                      setOpen(false);
                    }}
                    style={[
                      styles.dayCell,
                      isSelected && { backgroundColor: palette.accent, borderRadius: 8 },
                      !isSelected && isToday && { borderWidth: 1, borderColor: palette.accent, borderRadius: 8 },
                      isDisabled && { opacity: 0.35 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        {
                          color: isSelected ? '#FFFFFF' : palette.text,
                          fontWeight: isSelected || isToday ? '700' : '500',
                        },
                      ]}
                    >
                      {dateObj.getDate()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Footer */}
            <View style={[styles.footer, { borderTopColor: palette.border }]}>
              <TouchableOpacity
                onPress={() => {
                  onChange?.(todayIso);
                  setOpen(false);
                }}
              >
                <Text style={[styles.todayBtnText, { color: palette.accent }]}>Today</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setOpen(false)}>
                <Text style={[styles.closeBtnText, { color: palette.muted }]}>Close</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { marginBottom: 12 },
  label: { fontSize: 12.5, fontWeight: '600', marginBottom: 6 },
  required: { color: '#EF4444' },
  trigger: {
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  triggerText: { fontSize: 13.5, fontWeight: '600' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  navBtn: { padding: 4 },
  monthTitle: { fontSize: 15, fontWeight: '700' },
  weekRow: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingTop: 10,
    paddingBottom: 4,
  },
  weekLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11.5,
    fontWeight: '600',
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 8,
    paddingBottom: 10,
  },
  dayCell: {
    width: '14.2857%',
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: { fontSize: 13 },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  todayBtnText: { fontSize: 13, fontWeight: '700' },
  closeBtnText: { fontSize: 13, fontWeight: '600' },
});
