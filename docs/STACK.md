# FAF Platform: Stack (same as the attendance project)
Frontend: React + Vite, react-router-dom, axios, react-icons, plain CSS (variables.css), react-i18next, recharts
Backend: Node.js + Express (JavaScript), zod, bcryptjs, jsonwebtoken, helmet, cors, express-rate-limit, pdfkit, exceljs
DB: PostgreSQL on Neon + Prisma 6 (prisma-client-js), migrations, seed.js
Auth: JWT + bcryptjs. authenticate + authorize(module, action) using role permissions stored in the DB
Files: Cloudinary (backend signs, browser uploads directly, API stores the URL)
Jobs: DB "Job" table processed by Vercel Cron. Notifications: polling every 30s
Hosting: Vercel (2 projects: frontend, backend) + GitHub
Rule: never create package.json in the project root. frontend and backend each have their own.