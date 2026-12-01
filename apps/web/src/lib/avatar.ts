import { AVATAR_SIZE, MAX_AVATAR_BYTES } from '@formeo/shared';

/** Carré centré le plus grand d'une image. */
export function centerSquare(width: number, height: number) {
  const side = Math.min(width, height);
  return { x: (width - side) / 2, y: (height - side) / 2, side };
}

const read = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Fichier illisible.'));
    reader.readAsDataURL(file);
  });

const decode = (source: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Ce fichier n’est pas une image lisible.'));
    // « data: » et non « blob: » : la politique de sécurité du site n'admet que la première.
    image.src = source;
  });

/** Recadre au centre et réduit la photo sur l'appareil : seul le petit résultat est envoyé. */
export async function prepareAvatar(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choisissez une image.');
  if (file.size > 20_000_000) throw new Error('Image trop lourde (20 Mo maximum).');
  const image = await decode(await read(file));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = AVATAR_SIZE;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Ce navigateur ne permet pas de préparer la photo.');
  // Fond blanc sous les images transparentes.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
  const { x, y, side } = centerSquare(image.naturalWidth, image.naturalHeight);
  context.drawImage(image, x, y, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  for (const quality of [0.9, 0.75, 0.55]) {
    const result = canvas.toDataURL('image/jpeg', quality);
    if (result.length * 0.75 <= MAX_AVATAR_BYTES) return result;
  }
  throw new Error('Impossible de réduire assez cette photo.');
}
