# REST API Design
## Quotation and Invoice Management System

**Base URL:** `/api`

## 1. Authentication APIs

| Method | Endpoint | Description |
|---|---|---|
| POST | /auth/register | Register a user |
| POST | /auth/login | Login |
| GET | /auth/me | Get logged-in user |

## 2. Customer APIs

| Method | Endpoint | Description |
|---|---|---|
| GET | /customers | Get all customers |
| POST | /customers | Create customer |
| GET | /customers/:id | Get customer by ID |
| PUT | /customers/:id | Update customer |
| DELETE | /customers/:id | Delete customer |

## 3. Quotation APIs

| Method | Endpoint | Description |
|---|---|---|
| GET | /quotations | Get role-scoped quotations and decision history |
| POST | /quotations | Staff creates a quotation |
| GET | /quotations/:id | Get quotation by ID |
| GET | /quotations/:id/pdf | Download quotation PDF |
| PUT | /quotations/:id | Update a draft quotation |
| PATCH | /quotations/:id/send | Send a quotation to the customer |
| PATCH | /quotations/:id/accept | Customer accepts |
| PATCH | /quotations/:id/reject | Customer rejects with a reason |
| PATCH | /quotations/:id/approve | Manager approves customer-accepted quotation |
| PATCH | /quotations/:id/reject-approval | Manager rejects with a reason |

## 4. Service Request APIs

| Method | Endpoint | Description |
|---|---|---|
| GET | /service-requests | Get role-scoped service requests |
| POST | /service-requests | Customer submits request and optional reference files (multipart) |
| PATCH | /service-requests/:id/status | Staff updates status, assignment or notes |
| PATCH | /service-requests/:id/cancel | Customer cancels an eligible request |
| GET | /service-requests/:id/files/:fileId | Authorized download of a request reference file |

## 5. Invoice APIs

| Method | Endpoint | Description |
|---|---|---|
| GET | /invoices | Get invoices |
| GET | /invoices/:id | Get invoice by ID |
| POST | /invoices | Manager creates a draft from an approved quotation |
| PUT | /invoices/:id | Update a draft invoice |
| PATCH | /invoices/:id/issue | Issue invoice and notify the customer |
| PATCH | /invoices/:id/cancel | Cancel an eligible invoice |
| GET | /invoices/:id/pdf | Download invoice PDF |

## 6. Payment APIs

| Method | Endpoint | Description |
|---|---|---|
| GET | /payments | Get role-scoped payment history |
| GET | /payments/:id | Get payment details |
| POST | /payments | Customer submits a bank transfer (multipart receipt) or staff records cash/bank transfer |
| POST | /payments/payhere/checkout | Authenticated customer creates a reserved card-payment order and signed hosted-checkout fields |
| POST | /payments/payhere/notify | Public PayHere callback; verifies the merchant signature before settling or releasing a payment |
| PATCH | /payments/:id/verify | Staff verifies payment and updates invoice balance |
| PATCH | /payments/:id/reject | Staff rejects payment and releases reserved balance |
| GET | /payments/:id/receipt | Download uploaded payment evidence |
| GET | /payments/:id/receipt.pdf | Download generated payment receipt |

## 7. Notifications and Audit APIs

| Method | Endpoint | Description |
|---|---|---|
| GET | /notifications | Get current user's notifications |
| PATCH | /notifications/:id/read | Mark own notification as read |
| GET | /audit-logs | Admin audit history |

## 8. Analytics APIs

| Method | Endpoint | Description |
|---|---|---|
| GET | /analytics/:section?range=week\|month\|quarter\|year | Get live, role-scoped dashboard or page analytics |

Supported sections are `dashboard`, `reports`, `requests`, `quotations`, `invoices`, `payments`, `customers`, `users`, and `audit`. The authenticated user's role determines which sections are accessible; customer analytics are restricted to that customer's records, and user/audit analytics are admin-only.

Successful responses contain `summary` metrics (`key`, `label`, `value`, and optional `format`) and `charts` (`key`, `title`, `type`, and `items` with `label` and `value`). Time-series charts are zero-filled for the selected range. Invalid ranges return `400`; inaccessible sections return `403`.

## 9. Authorization Rules

- Admin: Manage users and system settings.
- Manager: Approve quotations and create/issue invoices only from customer-accepted, manager-approved quotations.
- Staff: Review requests, create/send quotations, view issued invoices, and verify or reject customer payments.
- Customer: Submit requests, view own quotations/invoices/payments, decide on quotations, and submit payments.

## 10. HTTP Status Codes

| Status Code | Meaning |
|---|---|
| 200 | Successful request |
| 201 | Resource created |
| 400 | Invalid request |
| 401 | Unauthorized |
| 403 | Forbidden |
| 404 | Resource not found |
| 409 | Conflict |
| 500 | Internal server error |

## 11. Security

- JWT authentication.
- Role-based authorization.
- Server-side input validation.
- Customers can access only their own records.
- PayHere merchant secrets remain backend-only; card details are entered on PayHere's hosted checkout and are never handled by this API.
- Passwords must be hashed.
