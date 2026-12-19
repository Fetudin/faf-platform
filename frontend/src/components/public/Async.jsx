import { useTranslation } from 'react-i18next';

export default function Async({ loading, error, reload, children }) {
  const { t } = useTranslation();
  if (loading) return <p className="muted" style={{ padding: 24 }}>{t('common.loading')}</p>;
  if (error) return <div className="form-error">{error} <button className="btn btn-sm" onClick={reload}>{t('common.retry')}</button></div>;
  return children;
}