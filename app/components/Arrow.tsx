import React from 'react';
import { StyleSheet, View } from 'react-native';

interface ArrowProps {
  rotation: number;
  color?: string;
  size?: number;
}

const Arrow = ({
  rotation,
  color = '#0f172a',
  size = 150
}: ArrowProps): React.JSX.Element => {
  const tipWidth = Math.max(10, size * 0.1);
  const tipHeight = Math.max(24, size * 0.24);
  const shaftWidth = Math.max(5, size * 0.05);
  const shaftHeight = Math.max(40, size * 0.32);

  return (
    <View
      style={[
        styles.wrapper,
        {
          transform: [{ rotate: `${rotation}deg` }]
        }
      ]}
    >
      <View
        style={[
          styles.tip,
          {
            borderLeftWidth: tipWidth,
            borderRightWidth: tipWidth,
            borderBottomWidth: tipHeight,
            borderBottomColor: color
          }
        ]}
      />
      <View
        style={[
          styles.shaft,
          {
            width: shaftWidth,
            height: shaftHeight,
            backgroundColor: color
          }
        ]}
      />
      <View
        style={[
          styles.base,
          {
            borderColor: color
          }
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center'
  },
  tip: {
    width: 0,
    height: 0,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent'
  },
  shaft: {
    marginTop: -2,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8
  },
  base: {
    marginTop: 8,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    backgroundColor: '#f8fafc'
  }
});

export default Arrow;
