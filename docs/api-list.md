# API Plan (base /api/v1, JSON, Swagger at /api/docs)
Lists: ?page&limit&search&sort&filter. Responses: { data, meta }.
Every route: authenticate + authorize(module, ACTION). /portal/* is auto-scoped to the caller's distributorId.

## auth
POST /auth/login | /auth/forgot-password | /auth/reset-password | /auth/change-password
POST /auth/2fa/setup | /auth/2fa/verify      GET /auth/me (user + permissions)
## users / roles / audit / settings
/users (+ reset-password, toggle-active, login-history)   /roles (+ PUT /roles/:id/permissions)   GET /permissions
GET /audit-logs   GET|PUT /settings   /announcements
GET /notifications (polled every 30s)   PATCH /notifications/:id/read   POST /notifications/read-all
POST /files/sign (Cloudinary signature)   POST /files (save URL record)   GET /search?q=
## cms (admin) + public
/cms/{pages,banners,news,gallery,faqs,jobs,job-applications,contact-messages,form-submissions,seo}
Public GET: /public/{home,pages/:slug,products,products/:slug,categories,news,news/:slug,gallery,jobs,jobs/:slug,faqs,distributors/locations,settings,sitemap.xml}
Public POST: /public/{contact,job-applications,distributor-applications}  (honeypot + reCAPTCHA + rate limit)
## inventory
/products /categories /warehouses /batches  GET /stock  GET /stock/movements  GET /stock/low
POST /stock/in|out|transfer|adjust   /stock-counts   POST /products/import   GET /products/export
## production
/boms /production-lines /production-orders (+release,start,complete,cancel,consume,output) /machine-downtimes
## quality
/inspection-templates /inspections /defects  POST /batches/:id/release|reject  /certificates (+PDF)
## procurement
/suppliers /purchase-requests (+submit,approve,reject) /purchase-orders (+submit,approve,send) /goods-receipts /supplier-payments
## sales
/customers /price-tiers /price-lists /quotations (+convert) /sales-orders (+approve,status) /invoices (+issue,pdf) /payments /sales-returns
## logistics
/vehicles /drivers /deliveries (+schedule,status,proof)
## finance
/ledger-accounts /journal-entries /expenses (+approve) /budgets /receivables /payables /reports/vat|profit|cashflow
## hr
/departments /employees /shifts /attendance (+check-in,check-out) /leave-types /leave-requests (+approve,reject)
/payroll-runs (+generate,approve) /payslips/:id/pdf /performance-notes /employees/:id/documents
## maintenance
/machines /maintenance-schedules /repair-requests /spare-part-usage
## internal
/tasks /messages /documents /tickets /approval-flows  GET /approvals/pending  POST /approvals/:id/approve|reject
GET /me/{profile,tasks,attendance,leaves,payslips}
## distributor portal (/portal/*)
GET /portal/dashboard   GET /portal/products (own tier price + availability)
/portal/orders (+reorder, timeline)   /portal/invoices (+pdf)   GET /portal/statements   GET /portal/payments
/portal/requests (+messages)   GET /portal/materials   GET|PATCH /portal/profile   /portal/users
Staff side: /requests inbox (+assign,approve,reject,reply)  /distributors (+approve application, credit limit, tier)
## reports
GET /dashboard/kpis   /reports/{sales,stock-valuation,production-efficiency,supplier-performance,distributor-ranking}?format=json|pdf|xlsx|csv
## payments (pluggable)
POST /payments/telebirr/initiate|callback   POST /payments/chapa/initiate|callback
## ops
GET /health    POST /cron/jobs (Vercel Cron, needs CRON_SECRET)