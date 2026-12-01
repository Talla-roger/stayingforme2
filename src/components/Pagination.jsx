import { ChevronLeft, ChevronRight } from "lucide-react";

export default function Pagination({ page, totalPages, onPageChange }) {
  if (totalPages <= 1) return null;
  return <nav className="pagination" aria-label="Pagination des annonces">
    <button type="button" disabled={page <= 1} onClick={() => onPageChange(page - 1)} aria-label="Page précédente"><ChevronLeft size={16} /></button>
    <span>Page {page} sur {totalPages}</span>
    <button type="button" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)} aria-label="Page suivante"><ChevronRight size={16} /></button>
  </nav>;
}
