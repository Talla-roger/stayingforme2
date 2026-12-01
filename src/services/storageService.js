import { requireSupabase } from "./supabase";

const BUCKET = "property-images";
const asBlob = dataUrl => {
  const [header, encoded] = dataUrl.split(",");
  const mime = header.match(/data:([^;]+)/)?.[1] || "image/webp";
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
};

export async function uploadPropertyPhoto(propertyId, photo) {
  const supabase = requireSupabase();
  const blob = photo.file || asBlob(photo.dataUrl);
  if (!/^image\/(jpeg|png|webp)$/.test(blob.type) || blob.size > 5 * 1024 * 1024) {
    throw new Error("Chaque photo doit être JPG, PNG ou WEBP et faire 5 Mo maximum.");
  }
  const extension = blob.type === "image/jpeg" ? "jpg" : blob.type.split("/")[1];
  const path = `${propertyId}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, upsert: false, cacheControl: "3600" });
  if (error) throw error;
  return path;
}

export async function removePropertyPhotos(paths) {
  if (!paths.length) return;
  const { error } = await requireSupabase().storage.from(BUCKET).remove(paths);
  if (error) throw error;
}

export async function createPropertyImageUrls(paths, expiresIn = 3600) {
  if (!paths.length) return {};
  const { data, error } = await requireSupabase().storage.from(BUCKET).createSignedUrls(paths, expiresIn);
  if (error) throw error;
  return Object.fromEntries((data || []).filter(image => image.signedUrl).map(image => [image.path, image.signedUrl]));
}
