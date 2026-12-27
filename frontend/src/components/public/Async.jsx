import { useTranslation } from 'react-i18next';

export function Skeleton() {
  return <div className="lx-grid" aria-hidden="true">{[0, 1, 2, 3].map((i) => <div key={i} className="lx-skel" />)}</div>;
}

export default function Async({ loading, error, reload, children }) {
  const { t } = useTranslation();
  if (loading) return <div role="status" aria-label={t('common.loading')}><Skeleton /></div>;
  if (error) return <div className="form-error">{error} <button className="btn btn-sm" onClick={reload}>{t('common.retry')}</button></div>;
  return children;
}