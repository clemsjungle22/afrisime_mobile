import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';
import { fontFamilies, minTouchSize, useTheme } from '@/theme';

/** Recherche dans le marché : la liste se filtre pendant la saisie, sans changer d'écran ni réseau. */
export function MarketSearchField({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<TextInputInstance>(null);
  return (
    <View
      style={[
        styles.wrap,
        {
          borderRadius: theme.radius.pill,
          borderColor: focused ? theme.colors.primary : theme.colors.border,
          backgroundColor: theme.colors.surface,
          paddingLeft: theme.spacing.lg,
        },
      ]}
    >
      <Ionicons name="search" size={21} color={theme.colors.primary} />
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder="Gombo, adémè, piment…"
        placeholderTextColor={theme.colors.textMuted}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        maxLength={60}
        accessibilityLabel="Rechercher au marché local"
        style={[styles.input, { color: theme.colors.text, fontFamily: fontFamilies.medium }]}
      />
      {value.length > 0 ? (
        <Pressable
          onPress={() => {
            onChange('');
            inputRef.current?.focus();
          }}
          accessibilityRole="button"
          accessibilityLabel="Effacer la recherche"
          style={styles.clear}
        >
          <Ionicons name="close-circle" size={20} color={theme.colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: minTouchSize + 4,
    borderWidth: 1.5,
  },
  input: {
    flex: 1,
    fontSize: 16,
    paddingHorizontal: 10,
    minHeight: minTouchSize,
  },
  clear: {
    width: minTouchSize,
    height: minTouchSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
