import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import { AppDatabase, ProgressPhotoEntry } from '../types';
import { localIsoDate } from '../utils/week';

const PHOTO_DIRECTORY = `${FileSystem.documentDirectory || ''}iron-forge-progress-photos/`;
const MAX_PHOTO_BYTES = 12 * 1024 * 1024;
const BASE64_DATA_URI = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/]*={0,2})$/;

function extensionFor(mimeType?: string | null, fileName?: string | null): string {
  const match = fileName?.match(/\.([a-z0-9]{2,5})$/i);
  const fromName = match?.[1]?.toLowerCase();
  if (fromName && ['jpg', 'jpeg', 'png', 'webp', 'heic', 'avif', 'gif'].includes(fromName)) return fromName;
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/webp') return 'webp';
  if (mimeType === 'image/heic') return 'heic';
  if (mimeType === 'image/avif') return 'avif';
  if (mimeType === 'image/gif') return 'gif';
  return 'jpg';
}

function mimeForUri(uri: string): string {
  const clean = uri.split('?')[0].toLowerCase();
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.heic')) return 'image/heic';
  if (clean.endsWith('.avif')) return 'image/avif';
  if (clean.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

function normalizedImageMime(mimeType: string): string | null {
  const mime = mimeType.toLowerCase().split(';')[0];
  if (mime === 'image/jpg') return 'image/jpeg';
  return ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/avif', 'image/gif'].includes(mime)
    ? mime
    : null;
}

function safePhotoId(): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `ph_${Date.now()}_${random}`;
}

function isSafeManagedPhotoUri(uri: string): boolean {
  if (!uri.startsWith(PHOTO_DIRECTORY)) return false;
  const relative = uri.slice(PHOTO_DIRECTORY.length);
  if (!relative || relative.includes('\\') || relative.includes('%')) return false;
  const segments = relative.split('/');
  return segments.every((segment) => /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9]{1,5})?$/.test(segment)) &&
    /\.[A-Za-z0-9]{2,5}$/.test(segments[segments.length - 1]);
}

function estimateBase64Bytes(value: string): number {
  const payload = value.replace(/\s/g, '');
  if (!payload || payload.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(payload)) return -1;
  return Math.max(0, Math.floor(payload.length * 3 / 4) - (payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0));
}

function validateDataImageUri(uri: string): { mime: string; base64: string; bytes: number } {
  const match = uri.match(BASE64_DATA_URI);
  if (!match) throw new Error('Фотография в резервной копии имеет неверный формат.');
  const bytes = estimateBase64Bytes(match[2]);
  if (bytes <= 0) throw new Error('Данные фотографии пусты или повреждены.');
  if (bytes > MAX_PHOTO_BYTES) throw new Error('Фотография превышает лимит 12 МБ.');
  return { mime: match[1], base64: match[2], bytes };
}

async function ensurePhotoDirectory(): Promise<void> {
  if (!FileSystem.documentDirectory) throw new Error('Папка приложения недоступна.');
  const info = await FileSystem.getInfoAsync(PHOTO_DIRECTORY);
  if (!info.exists) await FileSystem.makeDirectoryAsync(PHOTO_DIRECTORY, { intermediates: true });
}

export async function pickAndStoreProgressPhoto(
  weight: number,
  note: string
): Promise<ProgressPhotoEntry | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'image/*',
    multiple: false,
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets?.[0]) return null;

  const asset = result.assets[0];
  const candidateName = asset.name || asset.uri;
  const knownImageExtension = /\.(jpe?g|png|webp|heic)$/i.test(candidateName.split('?')[0]);
  const imageMime = asset.mimeType?.startsWith('image/')
    ? normalizedImageMime(asset.mimeType)
    : (knownImageExtension ? mimeForUri(candidateName) : null);
  if (!imageMime) {
    throw new Error('Не удалось определить формат изображения. Выбери JPG, PNG, WebP или HEIC.');
  }
  if (typeof asset.size === 'number' && asset.size > MAX_PHOTO_BYTES) {
    throw new Error('Размер фотографии превышает 12 МБ. Выбери изображение меньшего размера.');
  }

  await ensurePhotoDirectory();
  const id = safePhotoId();
  const destination = `${PHOTO_DIRECTORY}${id}.${extensionFor(imageMime, asset.name)}`;
  await FileSystem.copyAsync({ from: asset.uri, to: destination });

  const info = await FileSystem.getInfoAsync(destination);
  if (!info.exists) throw new Error('Не удалось сохранить фотографию в памяти приложения.');
  if (typeof info.size === 'number' && info.size > MAX_PHOTO_BYTES) {
    await FileSystem.deleteAsync(destination, { idempotent: true });
    throw new Error('Размер фотографии превышает лимит 12 МБ.');
  }

  return {
    id,
    date: localIsoDate(new Date()),
    weight,
    note: note.trim() || 'Контроль формы',
    dataUri: destination,
  };
}

/** Convert native file URIs to portable base64 data URIs before JSON export. */
export async function createPortableDatabase(database: AppDatabase): Promise<AppDatabase> {
  const profiles = await Promise.all(database.profiles.map(async (profile) => {
    const photos = await Promise.all((profile.progressPhotos || []).map(async (photo) => {
      if (photo.dataUri.startsWith('data:image/')) {
        validateDataImageUri(photo.dataUri);
        return photo;
      }
      if (Platform.OS === 'web') {
        // Web photos should already be stored as FileReader data URIs. Blob URLs are
        // temporary and cannot safely be embedded into a portable backup.
        throw new Error(`Фото «${photo.note}» ещё не сохранено в переносимом формате. Повтори добавление фото.`);
      }
      if (!isSafeManagedPhotoUri(photo.dataUri)) {
        throw new Error(`Фото «${photo.note}» находится вне безопасного хранилища приложения МОЙЯ.`);
      }
      const info = await FileSystem.getInfoAsync(photo.dataUri);
      if (!info.exists) throw new Error(`Файл фото «${photo.note}» отсутствует в памяти приложения.`);
      if (typeof info.size === 'number' && info.size > MAX_PHOTO_BYTES) {
        throw new Error(`Фото «${photo.note}» превышает лимит 12 МБ.`);
      }
      const base64 = await FileSystem.readAsStringAsync(photo.dataUri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const bytes = estimateBase64Bytes(base64);
      if (bytes <= 0 || bytes > MAX_PHOTO_BYTES) {
        throw new Error(`Фото «${photo.note}» повреждено или превышает лимит 12 МБ.`);
      }
      return { ...photo, dataUri: `data:${mimeForUri(photo.dataUri)};base64,${base64}` };
    }));
    return { ...profile, progressPhotos: photos };
  }));
  return { ...database, profiles };
}

/**
 * Restore all embedded photos into an isolated batch directory. On any failure the
 * batch is removed, so an unsuccessful import cannot leave a half-written photo set.
 */
export async function restorePortableDatabase(database: AppDatabase): Promise<AppDatabase> {
  const allPhotos = database.profiles.flatMap((profile) => profile.progressPhotos || []);
  if (Platform.OS === 'web') {
    allPhotos.forEach((photo) => {
      if (photo.dataUri.startsWith('data:image/')) validateDataImageUri(photo.dataUri);
      else if (!/^https:\/\//i.test(photo.dataUri)) throw new Error(`Фото «${photo.note}» не является переносимым.`);
    });
    return database;
  }

  await ensurePhotoDirectory();
  const batchId = `restore_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const batchDirectory = `${PHOTO_DIRECTORY}${batchId}/`;
  await FileSystem.makeDirectoryAsync(batchDirectory, { intermediates: true });

  try {
    const profiles = await Promise.all(database.profiles.map(async (profile, profileIndex) => {
      const photos = await Promise.all((profile.progressPhotos || []).map(async (photo, index) => {
        const dataMatch = photo.dataUri.match(BASE64_DATA_URI);
        if (dataMatch) {
          const { mime, base64 } = validateDataImageUri(photo.dataUri);
          const ext = mime === 'image/jpeg' ? 'jpg' : mime.split('/')[1];
          // Use generated path names. Never interpolate imported IDs into filesystem paths.
          const destination = `${batchDirectory}photo_${profileIndex}_${index}.${ext}`;
          await FileSystem.writeAsStringAsync(destination, base64, {
            encoding: FileSystem.EncodingType.Base64,
          });
          const info = await FileSystem.getInfoAsync(destination);
          if (!info.exists || (typeof info.size === 'number' && info.size > MAX_PHOTO_BYTES)) {
            throw new Error(`Не удалось восстановить фото «${photo.note}».`);
          }
          return { ...photo, dataUri: destination };
        }

        // Backups created by older app versions may contain file URIs. Accept only
        // files already inside the app's own photo directory on this same device.
        if (isSafeManagedPhotoUri(photo.dataUri)) {
          const info = await FileSystem.getInfoAsync(photo.dataUri);
          if (!info.exists) throw new Error(`Фото «${photo.note}» отсутствует в резервной копии.`);
          return photo;
        }
        throw new Error(`Фото «${photo.note}» имеет неподдерживаемый формат резервной копии.`);
      }));
      return { ...profile, progressPhotos: photos };
    }));
    return { ...database, profiles };
  } catch (error) {
    await FileSystem.deleteAsync(batchDirectory, { idempotent: true }).catch(() => undefined);
    throw error;
  }
}

export async function deleteStoredProgressPhoto(uri: string): Promise<void> {
  // Restrict deletion to the app's dedicated photo directory. Imported or malformed
  // URIs must never be able to delete arbitrary files from the app document folder.
  if (Platform.OS === 'web' || !isSafeManagedPhotoUri(uri)) return;
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch (error) {
    console.warn('Could not delete stored progress photo:', error);
  }
}
