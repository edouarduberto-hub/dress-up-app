// Changing the full-length photo used for the try-on, from wherever it is shown.
// Each new photo is checked by the AI: whole body, facing the camera, alone, well lit.
// Or the photo is made from a photo of the face and the measurements of the profile.
import { Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { Lang, Strings } from './i18n';
import { File, Paths } from 'expo-file-system';
import { getProfile, saveProfile, type Profile } from './profile';
import { callFunction, callFunctionDetailed } from './supabase';
import { smallJpegBase64 } from './images';
import { saveBodyPhoto } from './wardrobe';

type PhotoCheck = { ok: boolean; tips: string[] };

const OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };

async function pick(camera: boolean, t: Strings, selfie = false) {
  if (camera) {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(t.add.cameraTitle, t.add.cameraText);
      return null;
    }
  }
  const result = camera
    ? await ImagePicker.launchCameraAsync(selfie ? { ...OPTIONS, cameraType: ImagePicker.CameraType.front } : OPTIONS)
    : await ImagePicker.launchImageLibraryAsync(OPTIONS);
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
/** What the app is doing while the photo is being changed, to show it on screen. */
export type PhotoBusy = 'checking' | 'generating' | null;

/**
 * Asks how to get the photo: a full-length photo (checked by the AI, with tips to retake it),
 * or a photo of the face from which a full-length photo is made with the profile's measurements.
 * Keeps the new photo in the profile. Resolves with null if nothing changed.
 * `current` is the profile being edited on screen, if any (it may not be saved yet).
 */
export async function changeBodyPhoto(
  db: SQLiteDatabase,
  t: Strings,
  language: Lang,
  onBusy?: (busy: PhotoBusy) => void,
  current?: Profile,
): Promise<BodyPhotoResult | null> {
  const kind = await ask(t.profile.bodyPhoto, t.profile.photoKindText, [
    { text: t.profile.fullPhoto, value: 'full' },
    { text: t.profile.fromFace, value: 'face' },
    { text: t.outfits.cancel, value: 'cancel', cancel: true },
  ]);
  if (kind === 'face') return fromFace(db, t, onBusy, current);
  if (kind !== 'full') return null;

  const source = await ask(t.profile.fullPhoto, t.profile.bodyPhotoHint, [
    { text: t.profile.takePhoto, value: 'camera' },
    { text: t.profile.gallery, value: 'gallery' },
    { text: t.outfits.cancel, value: 'cancel', cancel: true },
  ]);
  if (source !== 'camera' && source !== 'gallery') return null;

  for (;;) {
    const asset = await pick(source === 'camera', t);
    if (!asset) return null;

    onBusy?.('checking');
    const image = await smallJpegBase64(asset.uri, 1024).catch(() => '');
    const check = image ? await callFunction<PhotoCheck>('check-photo', { image, language }) : null;
    onBusy?.(null);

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

    return keep(db, asset.uri, ok, current);
  }
}

/** Saves the new photo in the profile (with the profile being edited, if any). */
async function keep(db: SQLiteDatabase, uri: string, ok: boolean | null, current?: Profile) {
  const profile = current ?? (await getProfile(db));
  const name = await saveBodyPhoto(uri, profile.bodyPhoto);
  await saveProfile(db, { ...profile, bodyPhoto: name, bodyPhotoOk: ok });
  return { name, ok };
}

/** Makes a full-length photo from a photo of the face and the measurements of the profile. */
async function fromFace(
  db: SQLiteDatabase,
  t: Strings,
  onBusy?: (busy: PhotoBusy) => void,
  current?: Profile,
): Promise<BodyPhotoResult | null> {
  const profile = current ?? (await getProfile(db));
  if (!profile.gender || !profile.heightCm.trim()) {
    Alert.alert(t.profile.needInfoTitle, t.profile.needInfoText);
    return null;
  }
  const source = await ask(t.profile.facePhotoTitle, t.profile.facePhotoText, [
    { text: t.profile.takePhoto, value: 'camera' },
    { text: t.profile.gallery, value: 'gallery' },
    { text: t.outfits.cancel, value: 'cancel', cancel: true },
  ]);
  if (source !== 'camera' && source !== 'gallery') return null;
  const asset = await pick(source === 'camera', t, true);
  if (!asset) return null;

  onBusy?.('generating');
  try {
    const face = await smallJpegBase64(asset.uri, 1024);
    const { data, error } = await callFunctionDetailed<{ image: string }>('generate-body', {
      face: `data:image/jpeg;base64,${face}`,
      gender: profile.gender,
      height: profile.heightCm,
      weight: profile.weight,
      chest: profile.chest,
      bra: profile.gender === 'woman' ? profile.braSize : '',
      waist: profile.waist,
      hips: profile.hips,
      shape: profile.morphology,
    });
    if (!data?.image?.startsWith('https://')) throw new Error(error ?? 'no picture returned');
    const temp = new File(Paths.cache, `generated-${Date.now().toString(36)}.jpg`);
    await File.downloadFileAsync(data.image, temp);
    // Made for the try-on (whole body, facing the camera, plain background): no check needed.
    const result = await keep(db, temp.uri, true, profile);
    temp.delete();
    return result;
  } catch (e) {
    Alert.alert(t.profile.bodyPhoto, `${t.profile.generateFailed}\n\n(${e instanceof Error ? e.message : String(e)})`);
    return null;
  } finally {
    onBusy?.(null);
  }
}
