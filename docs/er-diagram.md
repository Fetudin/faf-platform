# ER Diagram (core relationships)

```mermaid
erDiagram
  USER ||--o{ USER_ROLE : has
  ROLE ||--o{ USER_ROLE : grants
  ROLE ||--o{ ROLE_PERMISSION : has
  PERMISSION ||--o{ ROLE_PERMISSION : in
  USER ||--o| EMPLOYEE : "is staff"
  DISTRIBUTOR ||--o{ USER : "has users"
  DEPARTMENT ||--o{ EMPLOYEE : employs
  EMPLOYEE ||--o{ ATTENDANCE : logs
  EMPLOYEE ||--o{ LEAVE_REQUEST : files
  EMPLOYEE ||--o{ PAYSLIP : receives
  PAYROLL_RUN ||--o{ PAYSLIP : contains

  CATEGORY ||--o{ PRODUCT : groups
  PRODUCT ||--o{ STOCK_LEVEL : "stocked as"
  WAREHOUSE ||--o{ STOCK_LEVEL : holds
  PRODUCT ||--o{ STOCK_MOVEMENT : moves
  PRODUCT ||--o{ BATCH : "produced in"
  PRODUCT ||--o{ BOM : "has recipe"
  BOM ||--o{ BOM_ITEM : needs
  BOM ||--o{ PRODUCTION_ORDER : drives
  PRODUCTION_ORDER ||--o{ PRODUCTION_OUTPUT : yields
  PRODUCTION_ORDER ||--o{ PRODUCTION_CONSUMPTION : consumes
  BATCH ||--o{ INSPECTION : tested
  INSPECTION_TEMPLATE ||--o{ INSPECTION : uses
  INSPECTION ||--o{ DEFECT : finds
  BATCH ||--o{ CERTIFICATE : certified

  SUPPLIER ||--o{ PURCHASE_ORDER : receives
  PURCHASE_REQUEST ||--o{ PURCHASE_ORDER : becomes
  PURCHASE_ORDER ||--o{ PURCHASE_ORDER_ITEM : lists
  PURCHASE_ORDER ||--o{ GOODS_RECEIPT : "received by"
  PURCHASE_ORDER ||--o{ SUPPLIER_PAYMENT : paid

  PRICE_TIER ||--o{ DISTRIBUTOR : prices
  PRICE_TIER ||--o{ PRICE_LIST_ITEM : defines
  DISTRIBUTOR ||--o{ SALES_ORDER : places
  CUSTOMER ||--o{ SALES_ORDER : places
  SALES_ORDER ||--o{ SALES_ORDER_ITEM : lists
  SALES_ORDER ||--o{ ORDER_STATUS_HISTORY : tracks
  SALES_ORDER ||--o{ INVOICE : billed
  INVOICE ||--o{ PAYMENT : settled
  SALES_ORDER ||--o{ DELIVERY : shipped
  VEHICLE ||--o{ DELIVERY : carries
  DRIVER ||--o{ DELIVERY : drives
  DISTRIBUTOR ||--o{ REQUEST : sends
  REQUEST ||--o{ REQUEST_MESSAGE : thread

  MACHINE ||--o{ MAINTENANCE_SCHEDULE : scheduled
  MACHINE ||--o{ REPAIR_REQUEST : repaired
  MACHINE ||--o{ MACHINE_DOWNTIME : stops
  PRODUCTION_LINE ||--o{ MACHINE : includes
  LEDGER_ACCOUNT ||--o{ JOURNAL_LINE : posted
  JOURNAL_ENTRY ||--o{ JOURNAL_LINE : has
  APPROVAL_FLOW ||--o{ APPROVAL_STEP : steps
  APPROVAL_FLOW ||--o{ APPROVAL_REQUEST : instances
  JOB_POSTING ||--o{ JOB_APPLICATION : receives
```

## Key rules
- Every FK column is indexed, and extra composite indexes are listed in schema.prisma.
- StockLevel: unique(product, warehouse, batch), plus a partial unique index WHERE batchId IS NULL (added in the migration SQL).
- Stock changes happen only inside a DB transaction: movement row + stock level update together.
- Distributor isolation: every /portal query is filtered by user.distributorId in the service layer, with tests for cross-distributor reads.
- Soft delete: deletedAt on User, Employee, Product, Supplier, Customer, Distributor, SalesOrder.