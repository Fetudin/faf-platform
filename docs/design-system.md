# Design System
Tokens live in frontend\src\styles\variables.css (plain CSS, no Tailwind).
Fonts: Inter (Latin), Noto Sans Ethiopic (Amharic). Breakpoints: 640 / 768 / 1024 / 1280. Mobile first.

Layouts
- Public: top nav + footer, max width 1200px.
- Admin / Staff / Portal: collapsible sidebar (menu built from the user's permissions), top bar (search, language, theme, notifications, user menu).

Components (src\components, plain React + CSS)
Button, Input, Select, DatePicker (Gregorian + Ethiopian toggle), Textarea, Checkbox, Switch, Modal, ConfirmDialog (required for destructive actions),
Tabs, Card, Badge, Toast, Skeleton, EmptyState, ErrorState, Breadcrumbs, DataTable (server-side sort/filter/pagination/export),
FormField, FileUpload (Cloudinary, type and size check), StatusTimeline, KpiCard, Chart wrappers (recharts), PermissionGate, LanguageSwitcher.

UX rules
- Every list has loading, empty and error states. Forms: inline validation, disabled while submitting.
- Menus and routes come from the permission set. Hiding is not enough, the API enforces it too.
- WCAG AA contrast, visible focus ring, keyboard navigation, aria labels.
- Formats: 1,234.50 ETB, phone +251 9XX XXX XXX, user-selected calendar.