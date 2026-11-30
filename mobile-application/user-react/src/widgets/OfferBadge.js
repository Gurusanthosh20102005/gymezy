import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';

/**
 * Red scalloped promotional offer tag badge (e.g. "30% OFF", "₹500 OFF").
 */
export const OfferBadge = ({ label, size = 44 }) => {
  if (!label) return null;
  const parts = String(label).trim().split(/\s+/);
  const line1 = parts[0] || '';
  const line2 = parts.slice(1).join(' ');

  return (
    <View style={[styles.container, { width: size, height: size }]} pointerEvents="none">
      <Svg width={size} height={size} viewBox="0 0 100 100">
        {/* Scalloped red tag */}
        <Path
          d="M50 4 C57 4 61 11 67 13 C73 15 80 12 85 17 C90 22 87 29 89 35 C91 41 97 45 97 52 C97 59 91 63 89 69 C87 75 90 82 85 87 C80 92 73 89 67 91 C61 93 57 98 50 98 C43 98 39 93 33 91 C27 89 20 92 15 87 C10 82 13 75 11 69 C9 63 3 59 3 52 C3 45 9 41 11 35 C13 29 10 22 15 17 C20 12 27 15 33 13 C39 11 43 4 50 4 Z"
          fill="#EF232A"
        />
        {/* Tag hole */}
        <Circle cx="68" cy="24" r="4.5" fill="#FFFFFF" />
        {/* Tag string */}
        <Path
          d="M70 22 Q86 6 93 11 Q96 15 72 25"
          stroke="#2D1E1E"
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        />
      </Svg>
      <View style={styles.labelWrap}>
        <Text style={styles.line1} numberOfLines={1}>
          {line1}
        </Text>
        {!!line2 && (
          <Text style={styles.line2} numberOfLines={1}>
            {line2}
          </Text>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  labelWrap: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 4,
  },
  line1: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
    lineHeight: 11,
  },
  line2: {
    color: '#FFFFFF',
    fontSize: 8,
    fontWeight: '800',
    lineHeight: 9,
  },
});

export default OfferBadge;
