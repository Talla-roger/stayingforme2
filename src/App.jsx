import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Header from "./components/Header";
import Footer from "./components/Footer";
import Home from "./pages/Home";
import Properties from "./pages/Properties";
import PropertyDetails from "./pages/PropertyDetails";
import AdminDashboard from "./pages/AdminDashboard";
import AdminProperties from "./pages/AdminProperties";
import AdminPropertyForm from "./pages/AdminPropertyForm";
import AdminProposals from "./pages/AdminProposals";
import { getSettings, saveSettings } from "./services/storage";
import { fetchPublishedProperties } from "./services/propertyService";
import { recordSiteVisit } from "./services/analyticsService";
import { submitPropertyProposal } from "./services/submissionService";
import { useAuth } from "./hooks/useAuth";

const emptyForm = { title:"", city:"Douala", area:"", type:"Appartement", period:"night", price:"", bedrooms:"1", bathrooms:"1", description:"", ownerName:"", ownerPhone:"", ownerEmail:"", features:[], available:true, featured:false, draft:false, photos:[] };
const newMathChallenge = () => { const left = Math.floor(Math.random() * 8) + 2; const right = Math.floor(Math.random() * 8) + 2; return { left, right, answer: left + right }; };
const cities = ["Douala","Yaoundé","Bafoussam","Kribi","Limbé","Garoua","Bamenda","Bertoua","Ebolowa","Maroua","Ngaoundéré"];
const normalized = value => String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("fr");
const toData = file => new Promise((resolve,reject) => { const r=new FileReader(); r.onload=()=>resolve(r.result); r.onerror=reject; r.readAsDataURL(file); });
const compressImage = async file => {
  if (!window.createImageBitmap) return toData(file);
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let quality = 0.84;
  let blob = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", quality));
  while (blob && blob.size > 5 * 1024 * 1024 && quality > 0.4) {
    quality -= 0.12;
    blob = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", quality));
  }
  if (!blob || blob.size > 5 * 1024 * 1024) throw new Error("Cette photo reste trop volumineuse après compression.");
  return toData(blob);
};
const validPhone = phone => /^237\d{9}$/.test(phone.replace(/[\s+()-]/g,""));
const slugify = value => value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
const propertyPath = property => `/properties/${slugify(property.title)}-${encodeURIComponent(property.id)}`;

export default function App() {
  const location = useLocation();
  const routerNavigate = useNavigate();
  const { isAdmin, user: authUser, loading: authLoading, configured: authConfigured, requestAdminMagicLink, beginAdminMfa, verifyAdminMfa, cancelAdminLogin, updatePassword, passwordRecovery } = useAuth();
  const [items,setItems]=useState([]); const [ready,setReady]=useState(false); const [settings,setSettings]=useState(getSettings);
  const [page,setPage]=useState("home"); const [selected,setSelected]=useState(null); const [currency,setCurrency]=useState("XAF");
  const [city,setCity]=useState("Toutes les villes"); const [neighborhood,setNeighborhood]=useState(""); const [period,setPeriod]=useState("Tous"); const [type,setType]=useState("Tous les types"); const [query,setQuery]=useState(""); const [minPrice,setMinPrice]=useState(""); const [maxPrice,setMaxPrice]=useState(""); const [bedrooms,setBedrooms]=useState(""); const [availability,setAvailability]=useState("all"); const [sort,setSort]=useState("recent"); const [resultPage,setResultPage]=useState(1);
  const [form,setForm]=useState(emptyForm); const [notice,setNotice]=useState(""); const [pending,setPending]=useState(null); const [isSubmitting,setIsSubmitting]=useState(false); const [isLoggingIn,setIsLoggingIn]=useState(false); const [login,setLogin]=useState({email:""}); const [emailLinkSent,setEmailLinkSent]=useState(false); const [mathChallenge,setMathChallenge]=useState(newMathChallenge); const [mathAnswer,setMathAnswer]=useState(""); const [mfaStep,setMfaStep]=useState(null); const [mfaCode,setMfaCode]=useState(""); const [newPassword,setNewPassword]=useState(""); const [confirmPassword,setConfirmPassword]=useState(""); const mfaStartedForUser=useRef("");
  const reload=async()=>{try { setItems(await fetchPublishedProperties()); setNotice(""); setReady(true); } catch(e){setNotice(`Impossible de charger les annonces : ${e.message}`);setReady(true);}};
  useEffect(()=>{reload();},[]);
  useEffect(()=>{if(!location.pathname.startsWith("/admin")&&!isAdmin)void recordSiteVisit();},[location.pathname,isAdmin]);
  useEffect(()=>{const path=location.pathname;if(path.startsWith("/properties/")){setPage("detail");const found=items.find(item=>path.endsWith(`-${encodeURIComponent(item.id)}`)&&(item.status!=="draft"||isAdmin));if(found)setSelected(found);else if(ready)setSelected(null);return;}setPage(path==="/"?"home":path==="/properties"?"catalog":path==="/submit"?"submit":path==="/admin/login"?"login":path==="/admin/dashboard"?"admin-dashboard":path==="/admin/properties"?"admin-properties":path==="/admin/proposals"?"admin-proposals":path==="/admin/settings"?"settings":path.startsWith("/admin/properties/")?"admin-property-form":"home");},[location.pathname,items,ready,isAdmin]);
  useEffect(()=>{
    if(page!=="login"||!authUser||isAdmin||authLoading||mfaStep||mfaStartedForUser.current===authUser.id)return;
    mfaStartedForUser.current=authUser.id;
    setIsLoggingIn(true);
    setNotice("");
    void beginAdminMfa().then(step=>{
      setEmailLinkSent(false);
      setMfaCode("");
      setMfaStep(step);
    }).catch(error=>{
      mfaStartedForUser.current="";
      setNotice(error.message||"Impossible de préparer la vérification à deux facteurs.");
    }).finally(()=>setIsLoggingIn(false));
  },[page,authUser,isAdmin,authLoading,mfaStep,beginAdminMfa]);
  useEffect(()=>{
    const property=page==="detail"?selected:null;
    const title=property?`${property.title} | ${settings.platformName}`:`${settings.platformName} — Appartements meublés au Cameroun`;
    const description=(property?.description||"Trouvez votre appartement meublé au Cameroun avec Stayingforme.").replace(/\s+/g," ").slice(0,160);
    document.title=title;
    const setMeta=(selector,attribute,value)=>{const element=document.querySelector(selector);if(element)element.setAttribute(attribute,value);};
    setMeta('meta[name="description"]',"content",description);
    setMeta('meta[property="og:title"]',"content",title);
    setMeta('meta[property="og:description"]',"content",description);
    setMeta('meta[property="og:url"]',"content",`https://www.stayingforme.com${location.pathname}`);
    const canonical=document.querySelector('link[rel="canonical"]');
    if(canonical)canonical.href=`https://www.stayingforme.com${location.pathname}`;
  },[page,selected,settings.platformName,location.pathname]);
  const navigate=next=>{const paths={home:"/",catalog:"/properties",submit:"/submit",login:"/admin/login",admin:"/admin/dashboard","admin-properties":"/admin/properties",settings:"/admin/settings"};const path=paths[next]||"/";const pageName={admin:"admin-dashboard"}[next]||next;setPage(pageName);routerNavigate(path);setSelected(null);setNotice("");window.scrollTo(0,0);};
  const openDetails=property=>{setSelected(property);setPage("detail");routerNavigate(propertyPath(property));setNotice("");window.scrollTo(0,0);};
  const formatPrice=(price)=>{const value=currency==="EUR"?Number(price)/655.957:Number(price);return `${new Intl.NumberFormat("fr-FR",{maximumFractionDigits:0}).format(Math.round(value))} ${currency==="EUR"?"€":"FCFA"}`;};
  const published=items.filter(x=>x.status!=="draft");
  const filtered=useMemo(()=>published.filter(x=>{
    const q=normalized(query.trim()); const rate=currency==="EUR"?655.957:1; const low=minPrice?Number(minPrice)*rate:0; const high=maxPrice?Number(maxPrice)*rate:Infinity;
    const cityMatches=city==="Toutes les villes"||(city==="Autres villes"?!cities.some(c=>normalized(c)===normalized(x.city)):normalized(x.city)===normalized(city));
    const searchable=normalized(`${x.title} ${x.city} ${x.area||x.neighborhood} ${(x.features||x.amenities||[]).join(" ")}`);
    return cityMatches&&(!neighborhood||normalized(x.area||x.neighborhood).includes(normalized(neighborhood)))&&(period==="Tous"||x.period===period)&&(type==="Tous les types"||x.type===type)&&Number(x.price)>=low&&Number(x.price)<=high&&(!bedrooms||Number(x.bedrooms)>=Number(bedrooms))&&(availability==="all"||(availability==="available"&&x.available!==false)||(availability==="unavailable"&&x.available===false))&&(!q||searchable.includes(q));
  }).sort((a,b)=>sort==="asc"?a.price-b.price:sort==="desc"?b.price-a.price:Number(b.createdAt||b.created_at||0)-Number(a.createdAt||a.created_at||0)),[items,city,neighborhood,period,type,minPrice,maxPrice,currency,query,sort,bedrooms,availability]);
  const pageSize=9; const totalPages=Math.max(1,Math.ceil(filtered.length/pageSize)); const pageItems=filtered.slice((resultPage-1)*pageSize,resultPage*pageSize);
  useEffect(()=>{setResultPage(1);},[city,neighborhood,period,type,minPrice,maxPrice,query,sort,bedrooms,availability,currency]);
  useEffect(()=>{setResultPage(current=>Math.min(current,totalPages));},[totalPages]);
  const reset=()=>{setCity("Toutes les villes");setNeighborhood("");setPeriod("Tous");setType("Tous les types");setQuery("");setMinPrice("");setMaxPrice("");setBedrooms("");setAvailability("all");setResultPage(1);};
  const recent=[...published].sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
  const featured=recent.filter(item=>item.featured);
  const openSubmit=()=>{setPending(null);setForm(emptyForm);navigate("submit");};
  const handleAdminLogin=async e=>{e.preventDefault();if(isLoggingIn)return;if(!login.email.trim()){setNotice("Saisissez votre adresse e-mail.");return;}if(Number(mathAnswer)!==mathChallenge.answer){setMathChallenge(newMathChallenge());setMathAnswer("");setNotice("Réponse incorrecte au calcul. Essayez le nouveau calcul.");return;}setIsLoggingIn(true);setNotice("");try{await requestAdminMagicLink({email:login.email});setEmailLinkSent(true);setMathChallenge(newMathChallenge());setMathAnswer("");setNotice("Si cette adresse correspond au compte administrateur, un lien de connexion vient d’être envoyé.");}catch(error){setNotice(error.message||"Impossible d’envoyer le lien.");}finally{setIsLoggingIn(false);}};
  const handleMfaVerify=async e=>{e.preventDefault();if(isLoggingIn||!mfaStep)return;if(!/^\d{6}$/.test(mfaCode)){setNotice("Saisissez le code à 6 chiffres de votre application d’authentification.");return;}setIsLoggingIn(true);setNotice("");try{await verifyAdminMfa({...mfaStep,code:mfaCode,needsChallenge:mfaStep.mode==="enroll"});setMfaStep(null);setMfaCode("");navigate("admin");}catch(error){setNotice(error.message||"La vérification a échoué.");}finally{setIsLoggingIn(false);}};
  const handlePasswordUpdate=async e=>{e.preventDefault();if(newPassword.length<8){setNotice("Choisissez un mot de passe d’au moins 8 caractères.");return;}if(newPassword!==confirmPassword){setNotice("Les deux mots de passe ne correspondent pas.");return;}setIsLoggingIn(true);setNotice("");try{await updatePassword(newPassword);setNewPassword("");setConfirmPassword("");setNotice("Mot de passe modifié. Pour accéder à l’espace privé, demandez un lien par e-mail.");}catch(error){setNotice(error.message||"Impossible de modifier le mot de passe.");}finally{setIsLoggingIn(false);}};
  const cancelMfa=async()=>{mfaStartedForUser.current="";await cancelAdminLogin();setMfaStep(null);setMfaCode("");setEmailLinkSent(false);setNotice("");};
  const phoneLink=(phone,message)=>`https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  const changePhotos=async e=>{const files=Array.from(e.target.files||[]);e.target.value="";const accepted=files.filter(f=>/^image\/(jpeg|png|webp)$/.test(f.type));if(form.photos.length+files.length>3){setNotice("Vous pouvez joindre 3 photos maximum.");return;}if(accepted.length!==files.length){setNotice("Formats autorisés : JPG, JPEG, PNG et WEBP.");return;}const oversized=accepted.find(f=>f.size>5*1024*1024);if(oversized){setNotice(`« ${oversized.name} » dépasse la limite de 5 Mo.`);return;}try{const newPhotos=await Promise.all(accepted.map(compressImage));setForm(f=>({...f,photos:[...f.photos,...newPhotos]}));setNotice("");}catch(error){setNotice(error.message||"Impossible de compresser une photo.");}};
  const submitProposal=async e=>{e.preventDefault();if(isSubmitting)return;if(!form.title.trim()||!form.area.trim()||!form.price||!form.ownerName.trim()||!form.description.trim()){setNotice("Veuillez renseigner tous les champs obligatoires.");return;}if(!Number.isFinite(Number(form.price))||Number(form.price)<=0){setNotice("Le prix doit être un montant supérieur à zéro.");return;}if(!validPhone(form.ownerPhone)){setNotice("Saisissez un numéro WhatsApp camerounais au format 237XXXXXXXXX.");return;}if(form.photos.length>3){setNotice("Trois photos maximum sont autorisées.");return;}setNotice("");setIsSubmitting(true);try{const result=await submitPropertyProposal(form);setPending({...result,photos:form.photos,adminPhone:settings.adminPhone,partial:false});}catch(error){if(error.submissionId){setPending({id:error.submissionId,uploadedCount:error.uploadedCount||0,photos:form.photos,adminPhone:settings.adminPhone,partial:true,message:error.message});}else setNotice(error.message||"La proposition n’a pas pu être envoyée.");}finally{setIsSubmitting(false);}};
  const saveConfig=e=>{e.preventDefault();try{saveSettings(settings);setNotice("Paramètres enregistrés sur cet appareil.");}catch{setNotice("Impossible d’enregistrer les paramètres.");}};
  const header=<Header platformName={settings.platformName} logo={settings.logo} isAdmin={isAdmin} onSubmit={openSubmit}/>;
  return <div className="app-shell">{header}{notice&&<div className="notice" role="status">{notice}<button onClick={()=>setNotice("")}>×</button></div>}{!ready?<main className="page-wrap">Chargement des annonces…</main>:<>
    {page==="home"&&<Home platformName={settings.platformName} featured={featured} recent={recent} formatPrice={formatPrice} onOpen={openDetails} onSearch={()=>navigate("catalog")} query={query} setQuery={setQuery} city={city} setCity={setCity} maxPrice={maxPrice} setMaxPrice={setMaxPrice} currency={currency} onSubmit={openSubmit}/>}
    {page==="catalog"&&<Properties items={pageItems} totalCount={filtered.length} formatPrice={formatPrice} onOpen={openDetails} city={city} setCity={setCity} neighborhood={neighborhood} setNeighborhood={setNeighborhood} period={period} setPeriod={setPeriod} type={type} setType={setType} query={query} setQuery={setQuery} minPrice={minPrice} setMinPrice={setMinPrice} maxPrice={maxPrice} setMaxPrice={setMaxPrice} bedrooms={bedrooms} setBedrooms={setBedrooms} availability={availability} setAvailability={setAvailability} sort={sort} setSort={setSort} reset={reset} currency={currency} setCurrency={setCurrency} resultPage={resultPage} totalPages={totalPages} onPageChange={setResultPage}/>}
    {page==="detail"&&<PropertyDetails property={selected} formatPrice={formatPrice} onBack={()=>navigate("catalog")}/>}
    {page==="submit"&&<main className="page-wrap"><div className="page-title"><div className="eyebrow dark"><span/> PROPOSITION DE LOGEMENT</div><h1>Présentez votre appartement</h1><p>Envoyez votre proposition à l’équipe {settings.platformName}. Elle sera examinée avant toute publication.</p></div>{pending?<div className="form-panel submission-confirmation"><div className="confirmation-mark">✓</div><h2>{pending.partial?"Proposition reçue, photos incomplètes":"Proposition reçue"}</h2><p>Votre référence : <strong>{pending.id}</strong></p><p>Le statut initial de votre demande est <strong>En attente</strong>. Nombre de photos téléversées : {pending.uploadedCount} sur {pending.photos.length}.</p>{pending.message&&<p className="technical-note">{pending.message}</p>}<p>Les photos correctement envoyées sont conservées dans l’espace privé de la plateforme.</p>{pending.adminPhone&&validPhone(pending.adminPhone)&&<a className="whatsapp-cta" href={phoneLink(pending.adminPhone.replace(/[\s+()-]/g,""),`Bonjour, ma proposition Stayingforme (${pending.id}) est envoyée. Je souhaite compléter les informations si nécessaire.`)} target="_blank" rel="noreferrer">Contacter l’administrateur sur WhatsApp ↗</a>}<button className="secondary-button" onClick={()=>{setPending(null);setForm(emptyForm);}}>Proposer un autre appartement</button></div>:<form className="form-panel" onSubmit={submitProposal}><PropertyFields form={form} setForm={setForm} changePhotos={changePhotos}/><p className="technical-note">Photos : JPG, PNG ou WEBP, 5 Mo maximum chacune, jusqu’à 3 photos. Elles seront compressées dans votre navigateur avant envoi.</p><button className="primary-button" type="submit" disabled={isSubmitting}>{isSubmitting?"Envoi en cours…":"Envoyer ma proposition"}</button></form>}</main>}
    {page==="login"&&<main className="page-wrap narrow"><div className="form-panel"><div className="eyebrow dark"><span/> ESPACE PRIVÉ</div><h1>Espace privé</h1>{passwordRecovery?<><p>Choisissez un nouveau mot de passe pour votre compte privé.</p><form onSubmit={handlePasswordUpdate}><label>Nouveau mot de passe<input required type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={e=>setNewPassword(e.target.value)}/></label><label>Confirmer le mot de passe<input required type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/></label><button className="primary-button" disabled={isLoggingIn}>{isLoggingIn?"Modification…":"Enregistrer le nouveau mot de passe"}</button></form></>:!mfaStep?<><p>{authLoading?"Restauration de la session…":emailLinkSent?"Consultez votre boîte e-mail et cliquez sur le lien pour vous connecter.":"Recevez un lien de connexion à usage unique par e-mail."}</p><form onSubmit={handleAdminLogin}><label>Adresse e-mail<input required type="email" autoComplete="username" value={login.email} onChange={e=>setLogin({email:e.target.value})} disabled={emailLinkSent}/></label><label><span className="math-challenge">Combien font {mathChallenge.left} + {mathChallenge.right} ?</span><input aria-label="Réponse au calcul" required type="number" inputMode="numeric" min="0" max="18" value={mathAnswer} onChange={e=>setMathAnswer(e.target.value)} /></label><button className="primary-button" disabled={isLoggingIn||authLoading||!authConfigured||!mathAnswer}>{isLoggingIn?"Envoi du lien…":emailLinkSent?"Renvoyer le lien":"Recevoir le lien de connexion"}</button>{emailLinkSent&&<button className="secondary-button" type="button" disabled={isLoggingIn} onClick={()=>{setEmailLinkSent(false);setNotice("");}}>Changer d’adresse e-mail</button>}<p className="technical-note">Aucune inscription publique n’est proposée. Après le lien e-mail, la double authentification de l’administrateur reste active.</p></form></>:<><p>{mfaStep.mode==="enroll"?"Configurez la double authentification avant votre première connexion.":"Saisissez le code de votre application d’authentification."}</p>{mfaStep.mode==="enroll"&&<div className="mfa-enrollment"><img src={mfaStep.qrCode} alt="QR code de configuration de l’application d’authentification"/><p>Scannez ce QR code avec Google Authenticator, Microsoft Authenticator, 1Password ou une application compatible.</p><p>Si le scan ne fonctionne pas, saisissez cette clé dans l’application :</p><code>{mfaStep.secret}</code></div>}<form onSubmit={handleMfaVerify}><label>Code à 6 chiffres<input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={mfaCode} onChange={e=>setMfaCode(e.target.value.replace(/\D/g,"").slice(0,6))}/></label><button className="primary-button" disabled={isLoggingIn||mfaCode.length!==6}>{isLoggingIn?"Vérification…":mfaStep.mode==="enroll"?"Activer et continuer":"Vérifier et continuer"}</button><button className="secondary-button" type="button" onClick={cancelMfa} disabled={isLoggingIn}>Annuler</button></form></>}</div></main>}
    {page==="admin-dashboard"&&isAdmin&&<AdminDashboard/>}
    {page==="admin-properties"&&isAdmin&&<AdminProperties/>}
    {page==="admin-proposals"&&isAdmin&&<AdminProposals/>}
    {page==="admin-property-form"&&isAdmin&&<AdminPropertyForm/>}
    {page==="settings"&&isAdmin&&<main className="page-wrap narrow"><div className="form-panel"><h1>Paramètres</h1><form onSubmit={saveConfig}><label>Nom de la plateforme<input value={settings.platformName} onChange={e=>setSettings({...settings,platformName:e.target.value})}/></label><label>Logo (PNG, JPG ou WEBP, 1 Mo max.)<input type="file" accept="image/png,image/jpeg,image/webp" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>1024*1024){setNotice("Le logo doit faire 1 Mo maximum.");return;}setSettings({...settings,logo:await toData(file)});}}/></label>{settings.logo&&<div className="photo-previews"><div><img src={settings.logo} alt="Aperçu du logo"/><button type="button" onClick={()=>setSettings({...settings,logo:""})}>Retirer le logo</button></div></div>}<label>WhatsApp administrateur (237XXXXXXXXX)<input value={settings.adminPhone} onChange={e=>setSettings({...settings,adminPhone:e.target.value})} placeholder="237..."/></label><label>E-mail de contact<input type="email" value={settings.contactEmail} onChange={e=>setSettings({...settings,contactEmail:e.target.value})}/></label><button className="primary-button">Enregistrer</button></form><p className="technical-note">Les paramètres sont enregistrés localement dans ce navigateur, comme les autres données du site.</p></div></main>}
    <Footer platformName={settings.platformName} contactEmail={settings.contactEmail}/></>}</div>;
}

function PropertyFields({form,setForm,changePhotos}){
 const features=["Wi-Fi","Climatisation","Parking","Cuisine équipée","Gardiennage","Piscine","Terrasse","Eau chaude"];
 return <><div className="form-section"><h2>Propriétaire</h2><div className="form-grid"><label>Nom et prénom *<input required value={form.ownerName} onChange={e=>setForm({...form,ownerName:e.target.value})}/></label><label>WhatsApp (237XXXXXXXXX) *<input required value={form.ownerPhone} onChange={e=>setForm({...form,ownerPhone:e.target.value})}/></label><label>E-mail<input type="email" value={form.ownerEmail} onChange={e=>setForm({...form,ownerEmail:e.target.value})}/></label></div></div><div className="form-section"><h2>Logement</h2><div className="form-grid"><label>Titre *<input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label><label>Ville<select value={form.city} onChange={e=>setForm({...form,city:e.target.value})}>{cities.map(c=><option key={c}>{c}</option>)}</select></label><label>Quartier *<input required value={form.area} onChange={e=>setForm({...form,area:e.target.value})}/></label><label>Type<select value={form.type} onChange={e=>setForm({...form,type:e.target.value})}>{["Studio","Appartement","Villa","Duplex"].map(t=><option key={t}>{t}</option>)}</select></label><label>Prix FCFA *<input required type="number" min="1" value={form.price} onChange={e=>setForm({...form,price:e.target.value})}/></label><label>Période<select value={form.period} onChange={e=>setForm({...form,period:e.target.value})}><option value="night">Nuit</option><option value="week">Semaine</option><option value="month">Mois</option></select></label><label>Chambres<input type="number" min="0" value={form.bedrooms} onChange={e=>setForm({...form,bedrooms:e.target.value})}/></label><label>Salles de bains<input type="number" min="0" value={form.bathrooms} onChange={e=>setForm({...form,bathrooms:e.target.value})}/></label></div><label>Description *<textarea required rows="4" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label><fieldset><legend>Équipements</legend><div className="feature-options">{features.map(f=><label key={f}><input type="checkbox" checked={form.features.includes(f)} onChange={e=>setForm({...form,features:e.target.checked?[...form.features,f]:form.features.filter(x=>x!==f)})}/>{f}</label>)}</div></fieldset><label className="check-row"><input type="checkbox" checked={form.available} onChange={e=>setForm({...form,available:e.target.checked})}/> Disponible</label></div><div className="form-section"><h2>Photos (3 maximum)</h2><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={changePhotos}/><div className="photo-previews">{form.photos.map((src,i)=><div key={`${i}-${src.slice(0,20)}`}><img src={src} alt={`Aperçu ${i+1}`}/><button type="button" onClick={()=>setForm({...form,photos:form.photos.filter((_,j)=>i!==j)})}>Supprimer</button></div>)}</div></div></>;
}
