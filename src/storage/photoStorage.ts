import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system';
import { ProgressPhotoEntry, UserProfile } from '../types';

const PHOTO_DIR_NAME = 'progress_photos';

function getPhotoDirUri(): string | null {
  if (Platform.OS === 'web') return null;
  const base = FileSystem.documentDirectory;
  if (!base) return null;
  return `${base}${PHOTO_DIR_NAME}/`;
}

async function ensurePhotoDir(): Promise<string | null> {
  const dir = getPhotoDirUri();
  if (!dir) return null;
  try {
    const info = await FileSystem.getInfoAsync(dir);
    if (!info.exists) {
      await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    }
    return dir;
  } catch {
    return null;
  }
}

export function isBase64DataUri(uri?: string | null): boolean {
  return typeof uri === 'string' && uri.startsWith('data:image/');
}

export function resolvePhotoUri(photo: Pick<ProgressPhotoEntry, 'fileUri' | 'dataUri'>): string {
  return photo.fileUri || photo.dataUri || '';
}

/**
 * Persists a base64 dataUri progress photo to local disk via expo-file-system
 * so AsyncStorage never exceeds Android SQLite CursorWindow limits (~2 MB).
 * Falls back cleanly to original dataUri on web or if FS write fails.
 */
export async function persistProgressPhotoToDisk(id: string, dataUri: string): Promise<string> {
  if (!isBase64DataUri(dataUri)) return dataUri;
  const dir = await ensurePhotoDir();
  if (!dir) return dataUri;

  try {
    const match = /^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/s.exec(dataUri);
    if (!match) return dataUri;
    const rawExt = match[1].toLowerCase();
    const ext = rawExt === 'png' ? 'png' : rawExt === 'webp' ? 'webp' : 'jpg';
    const base64Payload = match[2];
    const safeId = String(id || `photo_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_');
    const targetUri = `${dir}${safeId}.${ext}`;

    await FileSystem.writeAsStringAsync(targetUri, base64Payload, {
      encoding: FileSystem.EncodingType.Base64,
    });
    return targetUri;
  } catch {
    return dataUri;
  }
}

/**
 * Lazy, idempotent migration that moves legacy base64 progress photos stored inside
 * AppDatabase JSON onto disk files, keeping backward-compatible dataUri populated with fileUri.
 */
export async function migrateProfilePhotosToDisk(
  profiles: UserProfile[]
): Promise<{ profiles: UserProfile[]; migratedCount: number }> {
  if (Platform.OS === 'web' || !Array.isArray(profiles) || profiles.length === 0) {
    return { profiles, migratedCount: 0 };
  }

  let migratedCount = 0;
  const nextProfiles: UserProfile[] = [];

  for (const profile of profiles) {
    const photos = profile.progressPhotos;
    if (!Array.isArray(photos) || photos.length === 0) {
      nextProfiles.push(profile);
      continue;
    }

    let profileChanged = false;
    const nextPhotos: ProgressPhotoEntry[] = [];
    for (const photo of photos) {
      if (photo.fileUri && !isBase64DataUri(photo.dataUri)) {
        nextPhotos.push(photo);
        continue;
      }
      if (isBase64DataUri(photo.dataUri)) {
        const savedUri = await persistProgressPhotoToDisk(photo.id, photo.dataUri);
        if (savedUri !== photo.dataUri) {
          migratedCount += 1;
          profileChanged = true;
          nextPhotos.push({
            ...photo,
            fileUri: savedUri,
            dataUri: savedUri,
          });
          continue;
        }
      }
      nextPhotos.push(photo);
    }

    nextProfiles.push(profileChanged ? { ...profile, progressPhotos: nextPhotos } : profile);
  }

  return { profiles: nextProfiles, migratedCount };
}
