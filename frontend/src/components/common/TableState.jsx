// A table row for loading / error / empty states
export default function TableState({ cols, loading, error, onRetry, emptyText = 'Nothing to show yet.' }) {
  return (
    <tr>
      <td colSpan={cols} className="state-cell">
        {loading ? 'Loading...' : error ? (
          <>
            {error} <button className="btn btn-sm" onClick={onRetry}>Retry</button>
          </>
        ) : emptyText}
      </td>
    </tr>
  );
}