export default function Pagination({ meta, onPage }) {
  if (!meta) return null;
  return (
    <div className="pager">
      <span>{meta.total} total{meta.totalPages > 1 ? ` · page ${meta.page} of ${meta.totalPages}` : ''}</span>
      {meta.totalPages > 1 && (
        <div>
          <button className="btn btn-sm" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>Previous</button>
          <button className="btn btn-sm" disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}