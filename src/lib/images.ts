// Shrinks photos before they are sent to a server: faster, cheaper, and within size limits.
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/** JPEG of the image with its longest side at most `max` pixels, as base64 (no data: prefix). */
export async function smallJpegBase64(uri: string, max = 1280): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  const source = await context.renderAsync();
  const scale = Math.min(1, max / Math.max(source.width, source.height));
  const image = scale < 1
    ? await ImageManipulator.manipulate(uri)
        .resize(source.width >= source.height ? { width: Math.round(source.width * scale) } : { height: Math.round(source.height * scale) })
        .renderAsync()
    : source;
  const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true });
  return result.base64 ?? '';
}
