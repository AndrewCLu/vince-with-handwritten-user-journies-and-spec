import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Modal, FlatList, SafeAreaView } from 'react-native';

interface SelectOption {
  label: string;
  value: string | number;
}

export interface SelectProps {
  label?: string;
  placeholder?: string;
  options: SelectOption[];
  value?: string | number | null;
  onChange: (value: string | number) => void;
  error?: string;
  disabled?: boolean;
}

export function Select({
  label,
  placeholder = 'Select an option',
  options,
  value,
  onChange,
  error,
  disabled,
}: SelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const selectedOption = options.find((opt) => opt.value === value);

  return (
    <View className="w-full" style={disabled ? { opacity: 0.6 } : undefined}>
      {label && <Text className="text-sm font-medium text-text-primary mb-1.5">{label}</Text>}
      <TouchableOpacity
        className={`w-full px-4 py-3 rounded-lg border bg-card flex-row items-center justify-between ${
          error ? 'border-destructive' : 'border-border'
        }`}
        onPress={() => !disabled && setIsOpen(true)}
        activeOpacity={disabled ? 1 : 0.7}
      >
        <Text
          className={`text-base ${selectedOption ? 'text-text-primary' : 'text-text-secondary'}`}
        >
          {selectedOption?.label ?? placeholder}
        </Text>
        <Text className="text-text-secondary text-base">&#x25BE;</Text>
      </TouchableOpacity>
      {error && <Text className="text-sm text-destructive mt-1">{error}</Text>}

      <Modal visible={isOpen} animationType="slide" transparent>
        <TouchableOpacity
          className="flex-1 bg-black/40"
          activeOpacity={1}
          onPress={() => setIsOpen(false)}
        >
          <View className="flex-1" />
          <SafeAreaView className="bg-card rounded-t-2xl max-h-[60%]">
            <View className="px-4 py-3 border-b border-border flex-row items-center justify-between">
              <Text className="text-lg font-semibold text-text-primary">{label ?? 'Select'}</Text>
              <TouchableOpacity onPress={() => setIsOpen(false)}>
                <Text className="text-primary text-base font-medium">Done</Text>
              </TouchableOpacity>
            </View>
            <FlatList
              data={options}
              keyExtractor={(item) => String(item.value)}
              renderItem={({ item }) => (
                <TouchableOpacity
                  className={`px-4 py-3.5 border-b border-border flex-row items-center justify-between ${
                    item.value === value ? 'bg-primary-50' : ''
                  }`}
                  onPress={() => {
                    onChange(item.value);
                    setIsOpen(false);
                  }}
                >
                  <Text
                    className={`text-base ${
                      item.value === value ? 'text-primary font-semibold' : 'text-text-primary'
                    }`}
                  >
                    {item.label}
                  </Text>
                  {item.value === value && <Text className="text-primary text-base">&#x2713;</Text>}
                </TouchableOpacity>
              )}
            />
          </SafeAreaView>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}
