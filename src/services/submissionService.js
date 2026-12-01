import { requireSupabase } from "./supabase";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function dataUrlToBlob(dataUrl) {
  const [header, encoded] = dataUrl.split(",");
  const mime = header.match(/data:([^;]+)/)?.[1] || "image/webp";
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function describeError(error) {
  if (error?.code === "23505") return "Une proposition identique est déjà en attente. Contactez l’administrateur si vous souhaitez la compléter.";
  if (error?.code === "42501") return "Supabase a refusé cette opération. Vérifiez les politiques RLS et les droits de la migration.";
  return error?.message || "Une erreur est survenue lors de l’envoi.";
}

export async function submitPropertyProposal(form) {
  const supabase = requireSupabase();
  const id = crypto.randomUUID();
  const phone = String(form.ownerPhone).replace(/[\s+()-]/g, "");
  const { error: insertError } = await supabase.from("property_submissions").insert({
    id,
    owner_name: form.ownerName.trim(),
    owner_whatsapp: phone,
    owner_email: form.ownerEmail.trim() || null,
    title: form.title.trim(),
    description: form.description.trim(),
    city: form.city,
    neighborhood: form.area.trim(),
    price: Number(form.price),
    rental_period: form.period,
    bedrooms: Number(form.bedrooms),
    bathrooms: Number(form.bathrooms),
    property_type: form.type,
    amenities: form.features,
    conditions: form.conditions?.trim() || null,
    availability: Boolean(form.available),
  });
  if (insertError) throw new Error(describeError(insertError));

  const uploadedPaths = [];
  const metadataIds = [];
  try {
    for (const [position, dataUrl] of form.photos.entries()) {
      const blob = dataUrlToBlob(dataUrl);
      if (!/^image\/(jpeg|png|webp)$/.test(blob.type) || blob.size > MAX_IMAGE_BYTES) {
        throw new Error("Une photo ne respecte pas le format autorisé ou la limite de 5 Mo.");
      }
      const extension = blob.type === "image/jpeg" ? "jpg" : blob.type.split("/")[1];
      const path = `${id}/${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabase.storage.from("submission-images").upload(path, blob, {
        contentType: blob.type,
        cacheControl: "3600",
        upsert: false,
      });
      if (uploadError) throw new Error(`Le téléversement de la photo ${position + 1} a échoué : ${describeError(uploadError)}`);
      uploadedPaths.push(path);
      const imageId = crypto.randomUUID();
      const { error: metadataError } = await supabase.from("submission_images").insert({
        id: imageId, submission_id: id, storage_path: path, image_url: null, position,
      });
      if (metadataError) throw new Error(`L’association de la photo ${position + 1} à la proposition a échoué : ${describeError(metadataError)}`);
      metadataIds.push(imageId);
    }
  } catch (photoError) {
    const cleanupResults = await Promise.allSettled([
      uploadedPaths.length ? supabase.storage.from("submission-images").remove(uploadedPaths) : Promise.resolve({ error: null }),
      metadataIds.length ? supabase.from("submission_images").delete().in("id", metadataIds) : Promise.resolve({ error: null }),
    ]);
    const cleanupFailed = cleanupResults.some(result => result.status === "rejected" || result.value?.error);
    const message = cleanupFailed
      ? `La proposition est enregistrée, mais une photo n’a pas pu être traitée. Le nettoyage automatique a échoué : ${photoError.message}`
      : `La proposition est enregistrée, mais le téléversement des photos a échoué. Les fichiers incomplets ont été nettoyés : ${photoError.message}`;
    throw Object.assign(new Error(message), { submissionId: id, uploadedCount: cleanupFailed ? uploadedPaths.length : 0, partial: cleanupFailed });
  }
  return { id, uploadedCount: uploadedPaths.length };
}
