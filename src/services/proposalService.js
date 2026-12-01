import { requireSupabase } from "./supabase";

const IMAGE_BUCKET = "submission-images";

function friendlyError(error) {
  if (error?.code === "42501") return new Error("Accès refusé par les règles RLS. Vérifiez que ce compte possède le rôle administrateur.");
  if (error?.code === "23505") return new Error("Cette proposition est déjà associée à une annonce.");
  return new Error(error?.message || "Une erreur Supabase est survenue.");
}

async function signImages(rows) {
  const paths = rows.flatMap(row => (row.submission_images || []).sort((a,b)=>a.position-b.position).map(image=>image.storage_path));
  if (!paths.length) return rows.map(row=>({...row,photos:[]}));
  const { data, error } = await requireSupabase().storage.from(IMAGE_BUCKET).createSignedUrls(paths, 3600);
  if (error) throw friendlyError(error);
  const signed = Object.fromEntries((data||[]).filter(image=>image.signedUrl).map(image=>[image.path,image.signedUrl]));
  return rows.map(row=>({...row,photos:(row.submission_images||[]).sort((a,b)=>a.position-b.position).map(image=>({path:image.storage_path,url:signed[image.storage_path]||""}))}));
}

export async function fetchAdminSubmissions({ status="all", page=1, pageSize=20 }={}) {
  const supabase=requireSupabase();
  let query=supabase.from("property_submissions")
    .select("id,owner_name,owner_whatsapp,owner_email,title,description,city,neighborhood,price,rental_period,bedrooms,bathrooms,property_type,amenities,conditions,availability,status,converted_property_id,created_at,submission_images(storage_path,position)",{count:"exact"})
    .order("created_at",{ascending:false})
    .range((page-1)*pageSize,page*pageSize-1);
  if(status!=="all")query=query.eq("status",status);
  const {data,error,count}=await query;
  if(error)throw friendlyError(error);
  return {items:await signImages(data||[]),total:count||0};
}

export async function updateSubmissionStatus(id,status) {
  if(!["pending","accepted","rejected"].includes(status))throw new Error("Statut de proposition invalide.");
  const {error}=await requireSupabase().from("property_submissions").update({status}).eq("id",id);
  if(error)throw friendlyError(error);
}

export async function deleteSubmission(id) {
  const supabase=requireSupabase();
  const {data:images,error:imageError}=await supabase.from("submission_images").select("storage_path").eq("submission_id",id);
  if(imageError)throw friendlyError(imageError);
  const {data:storedFiles,error:listError}=await supabase.storage.from(IMAGE_BUCKET).list(id,{limit:10});
  if(listError)throw friendlyError(listError);
  const paths=[...new Set([
    ...(images||[]).map(image=>image.storage_path),
    ...(storedFiles||[]).filter(file=>file.name).map(file=>`${id}/${file.name}`),
  ])];
  if(paths.length){const {error}=await supabase.storage.from(IMAGE_BUCKET).remove(paths);if(error)throw friendlyError(error);}
  const {error}=await supabase.from("property_submissions").delete().eq("id",id);
  if(error)throw friendlyError(error);
}

const blobToDataUrl=blob=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});

export async function fetchSubmissionForPropertyDraft(id) {
  const supabase=requireSupabase();
  const {data,error}=await supabase.from("property_submissions")
    .select("id,owner_name,owner_whatsapp,title,description,city,neighborhood,price,rental_period,bedrooms,bathrooms,property_type,amenities,conditions,availability,status,converted_property_id,submission_images(storage_path,position)")
    .eq("id",id).single();
  if(error)throw friendlyError(error);
  if(data.status!=="accepted")throw new Error("Seules les propositions acceptées peuvent préremplir une annonce.");
  if(data.converted_property_id)throw new Error("Cette proposition a déjà été associée à une annonce.");
  const images=await Promise.all((data.submission_images||[]).sort((a,b)=>a.position-b.position).map(async image=>{
    const {data:blob,error:downloadError}=await supabase.storage.from(IMAGE_BUCKET).download(image.storage_path);
    if(downloadError)throw friendlyError(downloadError);
    return {file:blob,preview:await blobToDataUrl(blob),fromSubmission:true};
  }));
  return {
    submissionId:data.id,
    form:{title:data.title,description:data.description,city:data.city,area:data.neighborhood,address:"",price:String(data.price),period:data.rental_period,bedrooms:String(data.bedrooms),bathrooms:String(data.bathrooms),type:data.property_type,features:data.amenities||[],conditions:data.conditions||"",ownerName:data.owner_name,ownerPhone:data.owner_whatsapp,available:data.availability,featured:false,published:false,photos:images},
  };
}

export async function markSubmissionConverted(submissionId,propertyId) {
  const {data,error}=await requireSupabase().from("property_submissions").update({converted_property_id:propertyId}).eq("id",submissionId).eq("status","accepted").is("converted_property_id",null).select("id").maybeSingle();
  if(error)throw friendlyError(error);
  if(!data)throw new Error("La proposition n’est plus disponible pour être associée à cette annonce.");
}
