
## Claude session notes #3 (portal merge)

### Decision
- ONE portal: Claude's. Frontend: components/portal/* and pages/portal/{Dashboard,Catalog,Orders,Invoices,Requests,PaymentHistory,AccountStatement,Company,Team}.jsx under the /app/portal route block in App.jsx (declared BEFORE the /app route). Backend: modules/portal (/portal).
- PortalPages.jsx and PortalRoutes.jsx (other AI) were NOT deleted. Their pages call /portal/dashboard, /portal/products, /portal/orders/:id/reorder, /portal/profile, /portal/payments, /portal/statement, /portal/materials, /portal/users, which did not exist on the backend. Please do not create those paths on /portal. If you need other portal features, add a new file in modules/portal and mount it in portal.routes.js (see how portal.account.routes.js is mounted), or tell me.

### New portal endpoints (all behind authenticate + portalOnly; the distributor always comes from req.user.distributorId)
- GET  /portal/payments        -> { data:[{id,paidAt,invoice,amount,method,reference}], meta }
- GET  /portal/statement?from= -> { data:{ opening, closing, rows:[{date,text,debit,credit,balance}] } }
- GET  /portal/profile, PATCH /portal/profile  (contactName, phone +251 format, address, city only)
- GET  /portal/team, POST /portal/team {fullName,email,password}, POST /portal/team/:id/toggle-active  (max 10 users, needs portal:CREATE / portal:EDIT)

### Not merged, owned by the other AI
- /portal/materials (marketing files): needs a source table. Tell me which model holds the files.
- Request attachments (uploadFile + payload.attachments): your /requests module reads payload.attachments. My portal request form does not upload files yet.
- /onboarding/applications (approve creates distributor + login + email): untouched, I have not seen its backend.
- Staff request inbox: yours is /requests (/app/erp/requests), mine is /distributor-requests (menu: Portal requests). Same Request table. Tell the owner which one to keep.

### Routing rule (React Router v6)
When two routes match a URL equally well, the one declared FIRST wins. Keep the /app/portal block above the /app route in App.jsx.

### Roles (13): Super Admin, General Manager, Finance/HR/Logistics/Maintenance/Procurement/Production/Quality Control/Sales/Stock Manager, Staff, Distributor. Distributor = portal:CREATE,EDIT,VIEW only.


## Public website redesign (Claude, frontend only)
- Shared design system: frontend/src/styles/brand.css (scoped to .pub, classes lx-*). Reuse it; do not add a second public theme.
- Shared components: components/public/{motion,HeroMedia,ProductCard,ProductGallery,SoapShowcase,SoapScene}.jsx
- Catalogue divisions and brand rules (FAF sanitary, MUGO soap): frontend/src/config/catalog.js. MUGO bar never carries the FAF logo.
- Video/photo slots: frontend/src/config/media.js (files go in frontend/public/media/).
- New translation keys are under "lux" in en.json and am.json.
- Portal, staff, auth and backend were not touched.
