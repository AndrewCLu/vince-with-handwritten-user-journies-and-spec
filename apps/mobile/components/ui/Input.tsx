import React, { useState } from 'react';
import { View, Text, TextInput, type TextInputProps } from 'react-native';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  hint?: string;
}

export function Input({ label, error, hint, className, ...props }: InputProps) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View className="w-full">
      {label && <Text className="text-sm font-medium text-text-primary mb-1.5">{label}</Text>}
      <TextInput
        className={`w-full px-4 py-3 rounded-lg border text-base text-text-primary bg-card ${
          error ? 'border-destructive' : isFocused ? 'border-primary' : 'border-border'
        } ${className ?? ''}`}
        placeholderTextColor="#94A3B8"
        onFocus={(e) => {
          setIsFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setIsFocused(false);
          props.onBlur?.(e);
        }}
        {...props}
      />
      {error && <Text className="text-sm text-destructive mt-1">{error}</Text>}
      {hint && !error && <Text className="text-sm text-text-secondary mt-1">{hint}</Text>}
    </View>
  );
}
