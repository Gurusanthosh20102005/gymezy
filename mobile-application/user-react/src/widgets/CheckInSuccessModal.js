import React from 'react';
import { Modal, View, Text, TouchableOpacity } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';

export const CheckInSuccessModal = ({ visible, gymName, checkInTime, actionType = 'CHECK_IN', onClose }) => {
  const { isDark } = useTheme();
  const isCheckOut = actionType === 'CHECK_OUT';
  const formattedTime = checkInTime
    ? new Date(checkInTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
    : new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  return (
    <Modal visible={Boolean(visible)} transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(15, 23, 42, 0.55)',
          justifyContent: 'center',
          alignItems: 'center',
          paddingHorizontal: 24,
        }}
      >
        <View
          style={{
            width: '100%',
            maxWidth: 340,
            borderRadius: 20,
            padding: 24,
            alignItems: 'center',
            backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
            borderWidth: 1,
            borderColor: isDark ? '#334155' : '#E2E8F0',
          }}
        >
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 32,
              backgroundColor: isDark ? 'rgba(16, 185, 129, 0.16)' : '#ECFDF5',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 14,
            }}
          >
            <MaterialIcons name="check-circle" size={40} color="#10B981" />
          </View>
          <Text
            style={{
              fontSize: 18,
              fontWeight: '800',
              color: isDark ? '#F8FAFC' : '#0F172A',
              marginBottom: 6,
              textAlign: 'center',
            }}
          >
            {isCheckOut ? 'Check-Out Successful!' : 'Check-In Successful!'}
          </Text>
          <Text
            style={{
              fontSize: 13.5,
              color: isDark ? '#CBD5E1' : '#475569',
              textAlign: 'center',
              lineHeight: 20,
              marginBottom: 18,
            }}
          >
            {isCheckOut
              ? `Your check-out from ${gymName || 'the gym'} was recorded at ${formattedTime}. See you next time!`
              : `Welcome to ${gymName || 'the gym'}! Your entry was verified at ${formattedTime}. Have a great workout!`}
          </Text>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={onClose}
            style={{
              width: '100%',
              paddingVertical: 12,
              borderRadius: 12,
              backgroundColor: '#10B981',
              alignItems: 'center',
            }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700' }}>Done</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};
