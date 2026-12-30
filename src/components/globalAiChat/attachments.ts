import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';

export const MAX_ATTACHMENTS = 6;

export interface ChatAttachment {
  id: string;
  kind: 'image' | 'file';
  name: string;
  mimeType: string;
  uri?: string;
  base64?: string;
  textContent?: string;
}

export async function pickChatPhotos(currentCount: number): Promise<ChatAttachment[]> {
  const remaining = Math.max(1, MAX_ATTACHMENTS - currentCount);
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    selectionLimit: remaining,
    quality: 0.78,
    base64: true,
  });
  if (res.canceled || !res.assets?.length) return [];
  type PickedAsset = {
    uri?: string;
    fileName?: string | null;
    mimeType?: string | null;
    base64?: string | null;
  };
  return (res.assets as PickedAsset[])
    .filter((a: PickedAsset): a is PickedAsset & { uri: string } => !!a.uri)
    .map((a, idx: number) => ({
      id: `att_img_${Date.now()}_${idx}`,
      kind: 'image' as const,
      name: a.fileName || `Фото ${idx + 1}`,
      mimeType: a.mimeType || 'image/jpeg',
      uri: a.uri,
      base64: a.base64 || undefined,
    }));
}

export async function pickChatDocument(): Promise<ChatAttachment | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['text/*', 'application/json', 'application/pdf', 'image/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (res.canceled || !res.assets?.[0]) return null;
  const doc = res.assets[0];
  const mime = doc.mimeType || 'text/plain';
  const isImg = mime.startsWith('image/');
  const isPdf = mime === 'application/pdf';
  let base64: string | undefined;
  let textContent: string | undefined;

  if (Platform.OS === 'web') {
    const resp = await fetch(doc.uri);
    if (isImg || isPdf) {
      const blob = await resp.blob();
      base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const s = String(reader.result || '');
          resolve(s.includes(',') ? s.split(',')[1] : s);
        };
        reader.readAsDataURL(blob);
      });
    } else {
      textContent = (await resp.text()).slice(0, 14000);
    }
  } else if (isImg || isPdf) {
    base64 = await FileSystem.readAsStringAsync(doc.uri, { encoding: 'base64' as any });
  } else {
    textContent = (await FileSystem.readAsStringAsync(doc.uri)).slice(0, 14000);
  }

  return {
    id: `att_doc_${Date.now()}`,
    kind: isImg ? 'image' : 'file',
    name: doc.name || 'Файл',
    mimeType: mime,
    uri: doc.uri,
    base64,
    textContent,
  };
}

export async function pickChatCameraPhoto(): Promise<ChatAttachment | null> {
  if (Platform.OS === 'web') {
    const picked = await pickChatPhotos(0);
    return picked[0] || null;
  }
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) return null;
  const res = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    quality: 0.78,
    base64: true,
  });
  if (res.canceled || !res.assets?.[0]?.uri) return null;
  const a = res.assets[0];
  return {
    id: `att_cam_${Date.now()}`,
    kind: 'image',
    name: a.fileName || 'Фото с камеры',
    mimeType: a.mimeType || 'image/jpeg',
    uri: a.uri,
    base64: a.base64 || undefined,
  };
}
