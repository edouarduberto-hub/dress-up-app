// Changing the full-length photo used for the try-on, from wherever it is shown.
// Each new photo is checked by the AI: whole body, facing the camera, alone, well lit.
import { Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { Lang, Strings } from './i18n';
import { getProfile, saveProfile } from './profile';
import { callFunction } from './supabase';
import { smallJpegBase64 } from './images';
import { saveBodyPhoto } from './wardrobe';

type PhotoCheck = { ok: boolean; tips: string[] };

const OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };

async function pick(camera: boolean, t: Strings) {
  if (camera) {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(t.add.cameraTitle, t.add.cameraText);
      return null;
    }
  }
  const result = camera ? await ImagePicker.launchCameraAsync(OPTIONS) : await ImagePicker.launchImageLibraryAsync(OPTIONS);
  return result.canceled ? null : result.assets[0];
}

function ask(title: string, message: string, buttons: { text: string; value: string; cancel?: boolean }[]) {
  return new Promise<string | null>((resolve) =>
    Alert.alert(
      title,
      message,
      buttons.map((b) => ({ text: b.text, style: b.cancel ? 'cancel' : 'default', onPress: () => resolve(b.value) })),
      { cancelable: true, onDismiss: () => resolve(null) },
    ),
  );
}

export type BodyPhotoResult = { name: string; ok: boolean | null };

/**
 * Asks "Take a photo / Gallery", checks the photo, explains what to fix and lets the
 * person retake it, then keeps it in the profile. Resolves with null if nothing changed.
 */
export async function changeBodyPhoto(
  db: SQLiteDatabase,
  t: Strings,
  language: Lang,
  onChecking?: (checking: boolean) => void,
): Promise<BodyPhotoResult | null> {
  const source = await ask(t.profile.bodyPhoto, t.profile.bodyPhotoHint, [
    { text: t.profile.takePhoto, value: 'camera' },
    { text: t.profile.gallery, value: 'gallery' },
    { text: t.outfits.cancel, value: 'cancel', cancel: true },
  ]);
  if (source !== 'camera' && source !== 'gallery') return null;

  for (;;) {
    const asset = await pick(source === 'camera', t);
    if (!asset) return null;

    onChecking?.(true);
    const image = await smallJpegBase64(asset.uri, 1024).catch(() => '');
    const check = image ? await callFunction<PhotoCheck>('check-photo', { image, language }) : null;
    onChecking?.(false);

    let ok: boolean | null = check ? check.ok === true : null;
    if (check && !check.ok) {
      const tips = check.tips?.length ? check.tips.map((tip) => `• ${tip}`).join('\n') : t.profile.badGeneric;
      const choice = await ask(t.profile.badTitle, tips, [
        { text: t.profile.retake, value: 'retake' },
        { text: t.profile.useAnyway, value: 'keep' },
        { text: t.outfits.cancel, value: 'cancel', cancel: true },
      ]);
      if (choice === 'retake') continue;
      if (choice !== 'keep') return null;
      ok = false;
    }

    const profile = await getProfile(db);
    const name = await saveBodyPhoto(asset.uri, profile.bodyPhoto);
    await saveProfile(db, { ...profile, bodyPhoto: name, bodyPhotoOk: ok });
    return { name, ok };
  }
}
