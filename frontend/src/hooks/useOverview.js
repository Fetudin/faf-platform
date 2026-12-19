import { useQuery } from '@tanstack/react-query'
import api from '../services/api'

export const DEMO = {
  kpis: { sales: 4820000, orders: 128, stockValue: 12600000, output: 3420,
          salesDelta: 12, ordersDelta: 8, stockDelta: -3, outputDelta: 15 },
  salesTrend: [
    { m: 'Jun', sales: 2.9, target: 3.2 }, { m: 'Jul', sales: 3.4, target: 3.4 },
    { m: 'Aug', sales: 3.1, target: 3.6 }, { m: 'Sep', sales: 3.9, target: 3.8 },
    { m: 'Oct', sales: 4.2, target: 4.0 }, { m: 'Nov', sales: 4.5, target: 4.3 },
    { m: 'Dec', sales: 4.8, target: 4.6 },
  ],
  production: [
    { w: 'W1', output: 720, target: 800 }, { w: 'W2', output: 810, target: 800 },
    { w: 'W3', output: 790, target: 800 }, { w: 'W4', output: 900, target: 850 },
  ],
  stockByCategory: [
    { name: 'Toilets', value: 38 }, { name: 'Basins', value: 24 }, { name: 'Taps', value: 18 },
    { name: 'Pipes', value: 12 }, { name: 'Fittings', value: 8 },
  ],
  lowStock: [
    { name: 'Ceramic clay (kg)', qty: 120, min: 500 },
    { name: 'Chrome tap body', qty: 85, min: 200 },
    { name: 'PVC pipe 50mm', qty: 240, min: 400 },
    { name: 'Glaze - white (kg)', qty: 60, min: 150 },
  ],
  requests: [
    { id: 'REQ-1042', who: 'Abebe Trading', type: 'New order', status: 'pending' },
    { id: 'REQ-1041', who: 'Selam Distributors', type: 'Price quote', status: 'new' },
    { id: 'REQ-1039', who: 'Dire Sanitary', type: 'Return', status: 'approved' },
    { id: 'REQ-1036', who: 'Hawassa Build Co.', type: 'Sample', status: 'pending' },
  ],
}

export function useOverview() {
  return useQuery({
    queryKey: ['overview'],
    refetchInterval: 60000,
    queryFn: async () => {
      try {
        const r = await api.get('/reports/overview')
        return { ...(r.data.data || r.data), demo: false }
      } catch {
        return { ...DEMO, demo: true }
      }
    },
  })
}