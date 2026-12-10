const PRODUCT_IMAGE_TYPES = new Set([
  "image/avif",
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const MAX_SOURCE_SIZE = 20 * 1024 * 1024;
const MAX_OPTIMIZED_SIZE = 2 * 1024 * 1024;
const MAX_DIMENSIONS = [1440, 1200, 960];
const WEBP_QUALITIES = [0.8, 0.68, 0.56];
const PRODUCT_IMAGES_BUCKET = "productos";

export async function optimizeProductImage(file: File): Promise<Blob> {
  if (!PRODUCT_IMAGE_TYPES.has(file.type)) {
    throw new Error("Elige una imagen JPG, PNG, WebP o AVIF.");
  }
  if (file.size === 0 || file.size > MAX_SOURCE_SIZE) {
    throw new Error("La imagen original debe pesar menos de 20 MB.");
  }

  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No se pudo preparar la imagen en este navegador.");

    for (const maxDimension of MAX_DIMENSIONS) {
      const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      for (const quality of WEBP_QUALITIES) {
        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (result) => {
              if (result) resolve(result);
              else reject(new Error("No se pudo convertir la imagen a WebP."));
            },
            "image/webp",
            quality
          );
        });

        if (blob.type !== "image/webp") {
          throw new Error("Este navegador no permite convertir imágenes a WebP.");
        }
        if (blob.size <= MAX_OPTIMIZED_SIZE) return blob;
      }
    }

    throw new Error("La imagen sigue siendo demasiado pesada después de optimizarla.");
  } finally {
    bitmap.close();
  }
}

export function getProductImageStoragePath(imageUrl: string | null): string | null {
  if (!imageUrl) return null;

  const projectUrl = import.meta.env.VITE_SUPABASE_URL;
  const publicUrlPrefix = `${projectUrl}/storage/v1/object/public/${PRODUCT_IMAGES_BUCKET}/`;
  if (!imageUrl.startsWith(publicUrlPrefix)) return null;

  return imageUrl.slice(publicUrlPrefix.length).split(/[?#]/, 1)[0] || null;
}

export { PRODUCT_IMAGES_BUCKET };
