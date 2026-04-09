import React, { useMemo, useState } from 'react';
import { Image, ImageStyle, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

interface AvatarBadgeProps {
  avatar: string;
  size: number;
  style?: StyleProp<ViewStyle>;
  imageStyle?: StyleProp<ImageStyle>;
  textSize?: number;
}

const IMAGE_AVATAR_PATTERN = /^(https?:\/\/|file:\/\/|data:image\/)/i;

const AvatarBadge = ({
  avatar,
  size,
  style,
  imageStyle,
  textSize
}: AvatarBadgeProps): React.JSX.Element => {
  const [failedToLoad, setFailedToLoad] = useState(false);

  const isImageAvatar = useMemo(
    () => IMAGE_AVATAR_PATTERN.test(avatar.trim()),
    [avatar]
  );

  const resolvedTextSize = textSize ?? Math.max(14, Math.round(size * 0.52));

  return (
    <View
      style={[
        styles.wrapper,
        {
          width: size,
          height: size,
          borderRadius: size / 2
        },
        style
      ]}
    >
      {isImageAvatar && !failedToLoad ? (
        <Image
          source={{ uri: avatar }}
          onError={() => setFailedToLoad(true)}
          style={[styles.image, { borderRadius: size / 2 }, imageStyle]}
        />
      ) : (
        <Text style={[styles.text, { fontSize: resolvedTextSize }]}>{avatar}</Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden'
  },
  image: {
    width: '100%',
    height: '100%'
  },
  text: {
    color: '#f8fafc'
  }
});

export default AvatarBadge;
