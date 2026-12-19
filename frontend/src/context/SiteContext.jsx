import { createContext, useContext } from 'react';
import { useApi } from '../services/useApi';

const Ctx = createContext({});
export function SiteProvider({ children }) {
  const { data } = useApi('/public/settings');
  return <Ctx.Provider value={data || {}}>{children}</Ctx.Provider>;
}
export const useSite = () => useContext(Ctx);