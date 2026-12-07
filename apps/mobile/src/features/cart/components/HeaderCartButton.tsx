import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Text } from '@/components/ui';
import { palette, useTheme } from '@/theme';
import { useCartCount } from '../store';

/**
 * Panier en haut de l'écran (à côté des notifications) : badge du nombre d'articles, qui rebondit
 * à chaque ajout. `onDark` : sur l'en-tête vert de l'accueil.
 */
export function HeaderCartButton({ tone = 'onLight' }: { tone?: 'onDark' | 'onLight' }) {
  const theme = useTheme();
  const count = useCartCount();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  useEffect(() => {
    if (count > 0 && !reduceMotion) {
      scale.value = withSequence(withTiming(1.3, { duration: 120 }), withSpring(1, { damping: 8, stiffness: 260 }));
    }
  }, [count, reduceMotion, scale]);
  const badgeStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const dark = tone === 'onDark';
  return (
    <Pressable
      onPress={() => router.navigate('/panier')}
      accessibilityRole="button"
      accessibilityLabel={count > 0 ? `Panier, ${count} article${count > 1 ? 's' : ''}` : 'Panier'}
      hitSlop={4}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: dark ? 'rgba(255,255,255,0.12)' : theme.colors.surfaceAlt, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Ionicons name={count > 0 ? 'cart' : 'cart-outline'} size={22} color={dark ? palette.white : theme.colors.text} />
      {count > 0 ? (
        <Animated.View style={[styles.badge, { backgroundColor: theme.colors.accent }, badgeStyle]}>
          <Text
            variant="caption"
            style={{ color: theme.colors.onAccent, fontSize: 11, lineHeight: 14, fontWeight: '700' }}
            maxFontSizeMultiplier={1.1}
          >
            {count > 99 ? '99+' : count}
          </Text>
        </Animated.View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 3,
    right: 2,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
