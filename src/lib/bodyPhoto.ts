// Changing the full-length photo used for the try-on, from wherever it is shown.
import { Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { Strings } from './i18n';
import { getProfile, saveProfile } from './profile';
import { saveBodyPhoto } from './wardrobe';

async function pick(camera: boolean, t: Strings): Promise<string | null> {
  if (camera) {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(t.add.cameraTitle, t.add.cameraText);
      return null;
    }
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6 };
  const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  return result.canceled ? null : result.assets[0].uri;
}

/**
 * Asks "Take a photo / Gallery", then keeps the new photo in the profile.
 * Resolves with the new file name, or null if nothing changed.
 */
export function changeBodyPhoto(db: SQLiteDatabase, t: Strings): Promise<string | null> {
  return new Promise((resolve) => {
    const run = async (camera: boolean) => {
      try {
        const uri = await pick(camera, t);
        if (!uri) return resolve(null);
        const profile = await getProfile(db);
        const name = await saveBodyPhoto(uri, profile.bodyPhoto);
        await saveProfile(db, { ...profile, bodyPhoto: name });
        resolve(name);
      } catch {
        resolve(null);
      }
    };
    Alert.alert(
      t.profile.bodyPhoto,
      undefined,
      [
        { text: t.profile.takePhoto, onPress: () => run(true) },
        { text: t.profile.gallery, onPress: () => run(false) },
        { text: t.outfits.cancel, style: 'cancel', onPress: () => resolve(null) },
      ],
      { cancelable: true, onDismiss: () => resolve(null) },
    );
  });
}
