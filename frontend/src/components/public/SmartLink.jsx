import { Link } from 'react-router-dom';

export default function SmartLink({ to, children, ...p }) {
  return /^https?:/i.test(to) ? <a href={to} target="_blank" rel="noreferrer" {...p}>{children}</a> : <Link to={to} {...p}>{children}</Link>;
}