import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../theme/ThemeContext';
import { AppColors } from '../theme/appTheme';

/**
 * Minimal, professional dropdown selector for React Native forms.
 * options: Array<{ value: string, label: string, subtitle?: string }>
 */
export const DropdownSelect = ({
  label,
  required = false,
  placeholder = 'Select an option',
  value,
  options = [],
  onSelect,
  error,
}) => {
  const { isDark } = useTheme();
  const [open, setOpen] = useState(false);

  const selected = options.find((opt) => String(opt.value) === String(value));

  const palette = {
    surface: isDark ? '#141B29' : '#F8FAFC',
    modalBg: isDark ? '#141B29' : '#FFFFFF',
    border: error ? '#EF4444' : isDark ? '#243044' : '#E2E8F0',
    text: isDark ? '#F8FAFC' : '#0F172A',
    muted: isDark ? '#94A3B8' : '#64748B',
    accent: AppColors.primaryColor,
    activeBg: isDark ? 'rgba(0, 56, 130, 0.22)' : '#EFF6FF',
  };

  return (
    <View style={styles.wrapper}>
      {label ? (
        <Text style={[styles.label, { color: isDark ? '#CBD5E1' : '#334155' }]}>
          {label} {required ? <Text style={styles.required}>*</Text> : null}
        </Text>
      ) : null}

      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => setOpen(true)}
        style={[
          styles.trigger,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Text
            style={[
              styles.triggerText,
              { color: selected ? palette.text : palette.muted },
            ]}
            numberOfLines={1}
          >
            {selected ? selected.label : placeholder}
          </Text>
          {selected?.subtitle ? (
            <Text style={[styles.triggerSub, { color: palette.muted }]} numberOfLines={1}>
              {selected.subtitle}
            </Text>
          ) : null}
        </View>
        <MaterialIcons name="keyboard-arrow-down" size={20} color={palette.muted} />
      </TouchableOpacity>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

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
              styles.sheet,
              { backgroundColor: palette.modalBg, borderColor: palette.border },
            ]}
          >
            <View style={[styles.sheetHeader, { borderBottomColor: palette.border }]}>
              <Text style={[styles.sheetTitle, { color: palette.text }]}>
                {label || 'Select Option'}
              </Text>
              <TouchableOpacity onPress={() => setOpen(false)}>
                <MaterialIcons name="close" size={20} color={palette.muted} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 340 }} showsVerticalScrollIndicator={false}>
              {options.map((opt) => {
                const isSelected = String(opt.value) === String(value);
                return (
                  <TouchableOpacity
                    key={String(opt.value)}
                    activeOpacity={0.8}
                    onPress={() => {
                      onSelect?.(opt.value, opt);
                      setOpen(false);
                    }}
                    style={[
                      styles.optionRow,
                      {
                        borderBottomColor: palette.border,
                        backgroundColor: isSelected ? palette.activeBg : 'transparent',
                      },
                    ]}
                  >
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text
                        style={[
                          styles.optionLabel,
                          {
                            color: isSelected ? palette.accent : palette.text,
                            fontWeight: isSelected ? '700' : '500',
                          },
                        ]}
                      >
                        {opt.label}
                      </Text>
                      {opt.subtitle ? (
                        <Text style={[styles.optionSub, { color: palette.muted }]}>
                          {opt.subtitle}
                        </Text>
                      ) : null}
                    </View>
                    {isSelected ? (
                      <MaterialIcons name="check" size={18} color={palette.accent} />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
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
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  triggerText: { fontSize: 13.5, fontWeight: '600' },
  triggerSub: { fontSize: 11.5, marginTop: 1 },
  errorText: { fontSize: 11.5, color: '#EF4444', marginTop: 4 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  sheet: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
  },
  sheetTitle: { fontSize: 15, fontWeight: '700' },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  optionLabel: { fontSize: 13.5 },
  optionSub: { fontSize: 11.5, marginTop: 2 },
});
