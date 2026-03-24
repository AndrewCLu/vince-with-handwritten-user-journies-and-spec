import React, { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { api } from '../../lib/api';
import type { UploadUrlResponse } from '@spectra/shared';

interface FileUploadProps {
  label?: string;
  accept?: 'image' | 'document' | 'both';
  multiple?: boolean;
  value?: string | string[] | null;
  onChange: (value: string | string[] | null) => void;
  folder: string;
  disabled?: boolean;
}

function generateId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function getFileName(key: string): string {
  const parts = key.split('/');
  const fullName = parts[parts.length - 1];
  const uuidPrefixLen = 37;
  return fullName.length > uuidPrefixLen ? fullName.substring(uuidPrefixLen) : fullName;
}

export function FileUpload({
  label,
  accept = 'both',
  multiple = false,
  value,
  onChange,
  folder,
  disabled = false,
}: FileUploadProps) {
  const [uploading, setUploading] = useState(false);

  const currentValues: string[] = Array.isArray(value) ? value : value ? [value] : [];

  const uploadFile = useCallback(
    async (uri: string, name: string, mimeType: string) => {
      const key = `${folder}/${generateId()}-${name}`;

      const { data } = await api.post<{ data: UploadUrlResponse }>('/api/storage/upload-url', {
        key,
        contentType: mimeType,
      });

      const resp = await fetch(uri);
      const blob = await resp.blob();
      await fetch(data.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': mimeType },
        body: blob,
      });

      return data.fileUrl;
    },
    [folder],
  );

  const pickImage = useCallback(async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Please allow access to your photo library.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: multiple,
      quality: 0.8,
    });

    if (result.canceled) return;

    setUploading(true);
    try {
      const keys: string[] = [];
      for (const asset of result.assets) {
        const name = asset.fileName || `photo-${Date.now()}.jpg`;
        const mimeType = asset.mimeType || 'image/jpeg';
        const key = await uploadFile(asset.uri, name, mimeType);
        keys.push(key);
      }

      if (multiple) {
        onChange([...currentValues, ...keys]);
      } else {
        onChange(keys[0] ?? null);
      }
    } catch {
      Alert.alert('Upload failed', 'Please try again.');
    } finally {
      setUploading(false);
    }
  }, [multiple, currentValues, onChange, uploadFile]);

  const pickDocument = useCallback(async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/*'],
      multiple,
    });

    if (result.canceled) return;

    setUploading(true);
    try {
      const keys: string[] = [];
      for (const asset of result.assets) {
        const name = asset.name || `document-${Date.now()}`;
        const mimeType = asset.mimeType || 'application/octet-stream';
        const key = await uploadFile(asset.uri, name, mimeType);
        keys.push(key);
      }

      if (multiple) {
        onChange([...currentValues, ...keys]);
      } else {
        onChange(keys[0] ?? null);
      }
    } catch {
      Alert.alert('Upload failed', 'Please try again.');
    } finally {
      setUploading(false);
    }
  }, [multiple, currentValues, onChange, uploadFile]);

  const handlePress = useCallback(() => {
    if (accept === 'image') {
      pickImage();
    } else if (accept === 'document') {
      pickDocument();
    } else {
      Alert.alert('Upload', 'Choose a source', [
        { text: 'Photo Library', onPress: pickImage },
        { text: 'Document', onPress: pickDocument },
        { text: 'Cancel', style: 'cancel' },
      ]);
    }
  }, [accept, pickImage, pickDocument]);

  const handleRemove = useCallback(
    (index: number) => {
      if (multiple) {
        const updated = currentValues.filter((_, i) => i !== index);
        onChange(updated.length > 0 ? updated : null);
      } else {
        onChange(null);
      }
    },
    [multiple, currentValues, onChange],
  );

  return (
    <View className="w-full">
      {label && <Text className="text-sm font-medium text-text-primary mb-1.5">{label}</Text>}

      {/* Existing files */}
      {currentValues.map((key, i) => (
        <View
          key={key}
          className="flex-row items-center justify-between rounded-lg border border-border bg-card px-3 py-2 mb-2"
        >
          <Text className="text-sm text-text-primary flex-1 mr-2" numberOfLines={1}>
            {getFileName(key)}
          </Text>
          {!disabled && (
            <TouchableOpacity onPress={() => handleRemove(i)}>
              <Text className="text-destructive text-sm font-medium">Remove</Text>
            </TouchableOpacity>
          )}
        </View>
      ))}

      {/* Upload button */}
      {(multiple || currentValues.length === 0) && !disabled && (
        <TouchableOpacity
          onPress={handlePress}
          disabled={uploading}
          className="flex-row items-center justify-center rounded-lg border-2 border-dashed border-border px-4 py-4"
          activeOpacity={0.7}
        >
          {uploading ? (
            <ActivityIndicator size="small" color="#6366F1" />
          ) : (
            <Text className="text-sm text-text-secondary">
              {accept === 'image'
                ? 'Add Photo'
                : accept === 'document'
                  ? 'Add Document'
                  : 'Add File'}
            </Text>
          )}
        </TouchableOpacity>
      )}
    </View>
  );
}
