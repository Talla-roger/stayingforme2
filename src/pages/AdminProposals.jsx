import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { deleteSubmission, fetchAdminSubmissions, updateSubmissionStatus } from "../services/proposalService";
import Pagination from "../components/Pagination";

const PAGE_SIZE = 20;
const statusLabels = { pending: "En attente", accepted: "Acceptée", rejected: "Refusée" };
const periodLabels = { night: "nuit", week: "semaine", month: "mois" };
const phoneLink = phone => `https://wa.me/${String(phone || "").replace(/[\s+()-]/g, "")}`;

export default function AdminProposals() {
  const [status, setStatus] = useState("pending");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await fetchAdminSubmissions({ status, page, pageSize: PAGE_SIZE });
      setItems(result.items);
      setTotal(result.total);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [status, page]);

  useEffect(() => { void reload(); }, [reload]);

  const decide = async (item, nextStatus) => {
    setBusyId(item.id);
    setError("");
    setNotice("");
    try {
      const propertyId=await updateSubmissionStatus(item.id, nextStatus);
      setSelected(current => current?.id === item.id ? { ...current, status: nextStatus, ...(propertyId?{converted_property_id:propertyId}:{}) } : current);
      setNotice(nextStatus === "accepted" ? "Annonce publiée sur le site et proposition acceptée." : "Proposition refusée.");
      await reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId("");
    }
  };

  const remove = async item => {
    if (!window.confirm(`Supprimer définitivement la proposition de « ${item.owner_name} » et ses photos ?`)) return;
    setBusyId(item.id);
    setError("");
    try {
      await deleteSubmission(item.id);
      setSelected(null);
      setNotice("Proposition supprimée.");
      await reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId("");
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return <main className="page-wrap admin-proposals">
    <div className="admin-head">
      <div><div className="eyebrow dark"><span /> ADMINISTRATION</div><h1>Propositions reçues</h1><p>Accepter une proposition publie immédiatement l’annonce sur le site.</p></div>
      <div className="admin-toolbar"><Link className="secondary-button" to="/admin/dashboard">Tableau de bord</Link><Link className="secondary-button" to="/admin/properties">Gérer les annonces</Link></div>
    </div>
    {notice && <div className="admin-notice" role="status">{notice}</div>}
    {error && <div className="admin-error" role="alert">{error}<button onClick={reload}>Réessayer</button></div>}
    <div className="admin-list-controls">
      <label>Statut <select value={status} onChange={event => { setPage(1); setStatus(event.target.value); setSelected(null); }}><option value="pending">En attente</option><option value="accepted">Acceptées</option><option value="rejected">Refusées</option><option value="all">Toutes</option></select></label>
      <span className="proposal-result-count">{total} proposition(s)</span>
    </div>
    {loading ? <div className="admin-loading">Chargement des propositions…</div> : items.length ? <>
      <div className="admin-property-list">
        {items.map(item => <article className="admin-property-row proposal-row" key={item.id}>
          <img src={item.photos[0]?.url || ""} alt="" />
          <div className="admin-property-summary"><b>{item.title}</b><span>{item.owner_name} · {item.city}, {item.neighborhood}</span><span>{new Intl.NumberFormat("fr-FR").format(item.price)} FCFA / {periodLabels[item.rental_period]}</span></div>
          <span className={`status-pill ${item.status}`}>{statusLabels[item.status]}</span>
          <div className="admin-row-actions">
            <button onClick={() => setSelected(item)}>Consulter</button>
            {item.status === "pending" && <><button disabled={busyId === item.id} onClick={() => void decide(item, "accepted")}>Accepter et publier</button><button disabled={busyId === item.id} onClick={() => void decide(item, "rejected")}>Refuser</button></>}
            {item.status === "accepted" && (item.converted_property_id ? <Link to={`/admin/properties/${item.converted_property_id}/edit`}>Voir l’annonce associée</Link> : <Link to={`/admin/properties/new?submission=${item.id}`}>Préremplir une annonce</Link>)}
            <button disabled={busyId === item.id} onClick={() => void remove(item)}>Supprimer</button>
          </div>
        </article>)}
      </div>
      <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
    </> : <div className="empty-state"><h2>Aucune proposition</h2><p>Il n’y a pas de demande avec ce statut.</p></div>}

    {selected && <div className="modal-backdrop" role="presentation" onClick={() => setSelected(null)}>
      <section className="submission-detail-modal" role="dialog" aria-modal="true" aria-label="Détail de la proposition" onClick={event => event.stopPropagation()}>
        <button className="modal-close" onClick={() => setSelected(null)} aria-label="Fermer">×</button>
        <div className="submission-detail-head"><div className="eyebrow dark"><span /> {statusLabels[selected.status]?.toUpperCase()}</div><h2>{selected.title}</h2><div className="listing-location">{selected.city} · {selected.neighborhood}</div></div>
        <div className="submission-detail-content">
          <div className="photo-previews">{selected.photos.map((photo, index) => <div key={photo.path}><img src={photo.url} alt={`${selected.title}, photo ${index + 1}`} /></div>)}</div>
          <div className="form-grid">
            <p><b>Propriétaire</b><br />{selected.owner_name}</p>
            <p><b>WhatsApp</b><br /><a href={phoneLink(selected.owner_whatsapp)} target="_blank" rel="noreferrer">{selected.owner_whatsapp} ↗</a></p>
            {selected.owner_email && <p><b>E-mail</b><br /><a href={`mailto:${selected.owner_email}`}>{selected.owner_email}</a></p>}
            <p><b>Prix</b><br />{new Intl.NumberFormat("fr-FR").format(selected.price)} FCFA / {periodLabels[selected.rental_period]}</p>
            <p><b>Logement</b><br />{selected.property_type} · {selected.bedrooms} chambre(s) · {selected.bathrooms} salle(s) de bains</p>
            <p><b>Disponibilité</b><br />{selected.availability ? "Disponible" : "Indisponible"}</p>
            <p><b>Date de soumission</b><br />{new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short" }).format(new Date(selected.created_at))}</p>
            <p><b>Statut</b><br />{statusLabels[selected.status]}</p>
          </div>
          <section><h3>Description</h3><p>{selected.description}</p></section>
          {selected.amenities?.length > 0 && <section><h3>Équipements</h3><div className="amenities">{selected.amenities.map(value => <span key={value}>{value}</span>)}</div></section>}
          {selected.conditions && <section><h3>Conditions</h3><p>{selected.conditions}</p></section>}
        </div>
        <div className="submission-detail-actions">
          {selected.status === "pending" && <><button className="secondary-button" disabled={busyId === selected.id} onClick={() => void decide(selected, "rejected")}>Refuser</button><button className="primary-button" disabled={busyId === selected.id} onClick={() => void decide(selected, "accepted")}>Accepter et publier</button></>}
          {selected.status === "accepted" && (selected.converted_property_id ? <Link className="primary-button" to={`/admin/properties/${selected.converted_property_id}/edit`}>Ouvrir l’annonce associée</Link> : <Link className="primary-button" to={`/admin/properties/new?submission=${selected.id}`}>Préremplir une annonce</Link>)}
          <button className="secondary-button" disabled={busyId === selected.id} onClick={() => void remove(selected)}>Supprimer</button>
        </div>
      </section>
    </div>}
  </main>;
}
