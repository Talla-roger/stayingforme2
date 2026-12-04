import { requireSupabase } from "./supabase";
import { createPropertyImageUrls, removePropertyPhotos, uploadPropertyPhoto } from "./storageService";

function friendlyError(error) {
  if (error?.code === "23514" && /200/.test(error.message || "")) return new Error("La limite de 200 annonces publiées est atteinte.");
  if (error?.code === "23505") return new Error("Une photo ou une annonce avec ces informations existe déjà.");
  if (error?.code === "42501") return new Error("Accès refusé par les règles RLS. Vérifiez que ce compte est l’administrateur Supabase.");
  return new Error(error?.message || "Une erreur Supabase est survenue.");
}

export async function fetchDashboardStats() {
  const supabase = requireSupabase();
  const count = (table, filters = [], column = "id") => {
    let request = supabase.from(table).select(column, { count: "exact", head: true });
    filters.forEach(([field, value]) => { request = request.eq(field, value); });
    return request;
  };
  const checks = await Promise.all([
    count("properties", [["published", true]]),
    count("properties", [["published", true], ["availability", true]]),
    count("properties", [["published", true], ["availability", false]]),
    count("properties", [["published", true], ["featured", true]]),
    count("property_submissions", [["status", "pending"]]),
    count("property_submissions", [["status", "accepted"]]),
    count("property_submissions", [["status", "rejected"]]),
    count("site_visitors", [], "visitor_id"),
    count("whatsapp_clicks"),
  ]);
  const failed = checks.find(result => result.error);
  if (failed) throw friendlyError(failed.error);
  return { published: checks[0].count || 0, available: checks[1].count || 0, unavailable: checks[2].count || 0, featured: checks[3].count || 0, pending: checks[4].count || 0, accepted: checks[5].count || 0, rejected: checks[6].count || 0, visitors: checks[7].count || 0, whatsappClicks: checks[8].count || 0 };
}

export async function fetchPublishedProperties() {
  const supabase=requireSupabase();
  const {data,error}=await supabase.from("properties")
    .select("id,title,description,city,neighborhood,address,price,rental_period,bedrooms,bathrooms,property_type,amenities,conditions,owner_whatsapp,availability,featured,published,created_at,property_images(storage_path,position)")
    .eq("published",true).order("created_at",{ascending:false});
  if(error)throw friendlyError(error);
  const rows=data||[];
  const paths=rows.flatMap(row=>(row.property_images||[]).sort((a,b)=>a.position-b.position).map(image=>image.storage_path));
  let signed={};
  try { signed=await createPropertyImageUrls(paths); }
  catch(error) { throw friendlyError(error); }
  return rows.map(row=>({
    id:row.id,title:row.title,description:row.description,city:row.city,area:row.neighborhood,neighborhood:row.neighborhood,
    address:row.address,price:Number(row.price),period:row.rental_period,bedrooms:row.bedrooms,bathrooms:row.bathrooms,
    type:row.property_type,features:row.amenities||[],conditions:row.conditions,ownerPhone:row.owner_whatsapp,
    available:row.availability,featured:row.featured,status:"published",createdAt:new Date(row.created_at).getTime(),
    photos:(row.property_images||[]).sort((a,b)=>a.position-b.position).map(image=>signed[image.storage_path]).filter(Boolean),
  }));
}

export async function fetchAdminProperties({ page = 1, pageSize = 20, search = "", status = "all" } = {}) {
  const supabase = requireSupabase();
  const start = (page - 1) * pageSize;
  let request = supabase.from("properties")
    .select("id,title,city,neighborhood,price,rental_period,bedrooms,bathrooms,availability,featured,published,created_at,property_images(storage_path,position)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(start, start + pageSize - 1);
  if (status === "published") request = request.eq("published", true);
  if (status === "draft") request = request.eq("published", false);
  if (search.trim()) request = request.ilike("title", `%${search.trim()}%`);
  const [result, countResult] = await Promise.all([
    request,
    supabase.from("properties").select("id", { count: "exact", head: true }).eq("published", true),
  ]);
  if (result.error) throw friendlyError(result.error);
  if (countResult.error) throw friendlyError(countResult.error);
  const rows = result.data || [];
  const paths = rows.flatMap(row => (row.property_images || []).sort((a, b) => a.position - b.position).map(image => image.storage_path));
  const signed = await createPropertyImageUrls(paths);
  return {
    items: rows.map(row => ({ ...row, photos: (row.property_images || []).sort((a, b) => a.position - b.position).map(image => ({ path: image.storage_path, url: signed[image.storage_path] || "" })) })),
    total: result.count || 0,
    publishedCount: countResult.count || 0,
  };
}

export async function fetchAdminProperty(id) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from("admin_properties")
    .select("*")
    .eq("id", id).single();
  if (error) throw friendlyError(error);
  const { data: imageRows, error: imageError } = await supabase.from("property_images")
    .select("id,storage_path,position").eq("property_id", id).order("position");
  if (imageError) throw friendlyError(imageError);
  const images = imageRows || [];
  const signed = await createPropertyImageUrls(images.map(image => image.storage_path));
  return {
    id: data.id,
    initialImages: images.map(image => ({ path: image.storage_path, url: signed[image.storage_path] || "" })),
    form: {
      title: data.title, description: data.description, city: data.city, area: data.neighborhood, address: data.address || "",
      price: String(data.price), period: data.rental_period, bedrooms: String(data.bedrooms), bathrooms: String(data.bathrooms),
      type: data.property_type, features: data.amenities || [], conditions: data.conditions || "", ownerName: data.owner_name,
      ownerPhone: data.owner_whatsapp, available: data.availability, featured: data.featured, published: data.published,
    },
  };
}

export async function saveAdminProperty({ id, form, initialImages = [] }) {
  const supabase = requireSupabase();
  const propertyId = id || crypto.randomUUID();
  const targetPublished = Boolean(form.published);
  const record = {
    title: form.title.trim(), description: form.description.trim(), city: form.city.trim(), neighborhood: form.area.trim(), address: form.address.trim() || null,
    price: Number(form.price), rental_period: form.period, bedrooms: Number(form.bedrooms), bathrooms: Number(form.bathrooms),
    property_type: form.type, amenities: form.features, conditions: form.conditions.trim() || null, owner_name: form.ownerName.trim(),
    owner_whatsapp: form.ownerPhone.replace(/[\s+()-]/g, ""), availability: Boolean(form.available), featured: Boolean(form.featured),
  };

  let previousPublished = false;
  if (id) {
    const { data, error } = await supabase.from("properties").select("published").eq("id", id).single();
    if (error) throw friendlyError(error);
    previousPublished = data.published;
    const { error: updateError } = await supabase.from("properties").update({ ...record, published: previousPublished }).eq("id", id);
    if (updateError) throw friendlyError(updateError);
  } else {
    const { error } = await supabase.from("properties").insert({ id: propertyId, ...record, published: false });
    if (error) throw friendlyError(error);
  }

  const oldPaths = initialImages.map(image => image.path);
  const retainedPaths = (form.photos || []).filter(image => image.existing).map(image => image.path);
  const newPaths = [];
  let metadataCleared = false;
  try {
    for (const photo of (form.photos || []).filter(image => !image.existing)) newPaths.push(await uploadPropertyPhoto(propertyId, photo));
    let newPathIndex = 0;
    const finalPaths = (form.photos || []).map(image => image.existing ? image.path : newPaths[newPathIndex++]);
    const { error: clearError } = await supabase.from("property_images").delete().eq("property_id", propertyId);
    if (clearError) throw clearError;
    metadataCleared = true;
    const imageRows = finalPaths.map((path, position) => ({ property_id: propertyId, storage_path: path, position }));
    if (imageRows.length) {
      const { error: imageError } = await supabase.from("property_images").insert(imageRows);
      if (imageError) throw imageError;
    }
  } catch (error) {
    if (metadataCleared && initialImages.length) {
      try { await supabase.from("property_images").insert(initialImages.map((image, position) => ({ property_id: propertyId, storage_path: image.path, position }))); } catch { /* keep the primary save error */ }
    }
    if (newPaths.length) await removePropertyPhotos(newPaths).catch(() => {});
    throw friendlyError(error);
  }

  const { error: publishError } = await supabase.from("properties").update({ published: targetPublished }).eq("id", propertyId);
  if (publishError) {
    await supabase.from("property_images").delete().eq("property_id", propertyId);
    if (initialImages.length) await supabase.from("property_images").insert(initialImages.map((image, position) => ({ property_id: propertyId, storage_path: image.path, position })));
    if (newPaths.length) await removePropertyPhotos(newPaths).catch(() => {});
    throw friendlyError(publishError);
  }

  const removedPaths = oldPaths.filter(path => !retainedPaths.includes(path));
  let cleanupWarning = "";
  try { await removePropertyPhotos(removedPaths); }
  catch (error) { cleanupWarning = `L’annonce a été enregistrée, mais certaines anciennes photos n’ont pas été supprimées : ${error.message}`; }
  return { id: propertyId, cleanupWarning };
}

export async function updateAdminProperty(id, changes) {
  const { error } = await requireSupabase().from("properties").update(changes).eq("id", id);
  if (error) throw friendlyError(error);
}

export async function deleteAdminProperty(id) {
  const supabase = requireSupabase();
  const { data: images, error: imageError } = await supabase.from("property_images").select("storage_path").eq("property_id", id);
  if (imageError) throw friendlyError(imageError);
  await removePropertyPhotos((images || []).map(image => image.storage_path));
  const { error } = await supabase.from("properties").delete().eq("id", id);
  if (error) throw friendlyError(error);
}
