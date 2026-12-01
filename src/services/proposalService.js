import { requireSupabase } from "./supabase";
import { removePropertyPhotos, uploadPropertyPhoto } from "./storageService";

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
  if(status==="accepted")return publishAcceptedSubmission(id);
  const {error}=await requireSupabase().from("property_submissions").update({status}).eq("id",id);
  if(error)throw friendlyError(error);
}

async function publishAcceptedSubmission(id) {
  const supabase=requireSupabase();
  const {data:submission,error:submissionError}=await supabase.from("property_submissions")
    .select("id,owner_name,owner_whatsapp,title,description,city,neighborhood,price,rental_period,bedrooms,bathrooms,property_type,amenities,conditions,availability,status,converted_property_id,submission_images(storage_path,position)")
    .eq("id",id).single();
  if(submissionError)throw friendlyError(submissionError);
  if(submission.status!=="pending")throw new Error("Cette proposition n’est plus en attente.");
  if(submission.converted_property_id)throw new Error("Cette proposition est déjà associée à une annonce.");

  const propertyId=crypto.randomUUID();
  const propertyPaths=[];
  let propertyCreated=false;
  let submissionAccepted=false;
  try {
    const {error:propertyError}=await supabase.from("properties").insert({
      id:propertyId,title:submission.title,description:submission.description,city:submission.city,
      neighborhood:submission.neighborhood,address:null,price:submission.price,rental_period:submission.rental_period,
      bedrooms:submission.bedrooms,bathrooms:submission.bathrooms,property_type:submission.property_type,
      amenities:submission.amenities||[],conditions:submission.conditions,owner_name:submission.owner_name,
      owner_whatsapp:submission.owner_whatsapp,availability:submission.availability,featured:false,published:false,
    });
    if(propertyError)throw friendlyError(propertyError);
    propertyCreated=true;

    const images=(submission.submission_images||[]).sort((a,b)=>a.position-b.position);
    for(const image of images) {
      const {data:blob,error:downloadError}=await supabase.storage.from(IMAGE_BUCKET).download(image.storage_path);
      if(downloadError)throw friendlyError(downloadError);
      const fileName=image.storage_path.split("/").pop();
      const extension=fileName.split(".").pop();
      const type=blob.type||(extension==="jpg"?"image/jpeg":`image/${extension}`);
      const imageBlob=blob.type?blob:new Blob([blob],{type});
      const path=await uploadPropertyPhoto(propertyId,{file:imageBlob});
      propertyPaths.push(path);
      const {error:imageError}=await supabase.from("property_images").insert({property_id:propertyId,storage_path:path,position:image.position});
      if(imageError)throw friendlyError(imageError);
    }

    const {data:accepted,error:acceptError}=await supabase.from("property_submissions")
      .update({status:"accepted",converted_property_id:propertyId})
      .eq("id",id).eq("status","pending").is("converted_property_id",null).select("id").maybeSingle();
    if(acceptError)throw friendlyError(acceptError);
    if(!accepted)throw new Error("Un autre administrateur a déjà traité cette proposition. Actualisez la page.");
    submissionAccepted=true;

    const {error:publishError}=await supabase.from("properties").update({published:true}).eq("id",propertyId);
    if(publishError)throw friendlyError(publishError);
  } catch(error) {
    if(submissionAccepted) {
      const {error:rollbackError}=await supabase.from("property_submissions").update({status:"pending",converted_property_id:null}).eq("id",id).eq("converted_property_id",propertyId);
      if(rollbackError)throw new Error(`${error.message} La proposition n’a pas pu être remise en attente : ${rollbackError.message}`);
    }
    if(propertyCreated) {
      const {error:deleteError}=await supabase.from("properties").delete().eq("id",propertyId);
      if(deleteError)throw new Error(`${error.message} Le nettoyage de l’annonce incomplète a échoué : ${deleteError.message}`);
    }
    if(propertyPaths.length) {
      try { await removePropertyPhotos(propertyPaths); }
      catch(cleanupError) { throw new Error(`${error.message} Certaines photos copiées n’ont pas pu être nettoyées : ${cleanupError.message}`); }
    }
    throw error;
  }
  return propertyId;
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
