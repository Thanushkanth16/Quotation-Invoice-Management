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
| GET | /quotations | Get quotations |
| POST | /quotations | Create quotation |
| GET | /quotations/:id | Get quotation by ID |
| PUT | /quotations/:id | Update quotation |
| PUT | /quotations/:id/send | Send quotation to customer |
| PUT | /quotations/:id/respond | Accept or reject quotation |
| PUT | /quotations/:id/approve | Manager approves quotation |

## 4. Invoice APIs

| Method | Endpoint | Description |
|---|---|---|
| GET | /invoices | Get invoices |
| GET | /invoices/:id | Get invoice by ID |
| POST | /invoices/convert/:quotationId | Convert quotation into invoice |
| GET | /invoices/:id/pdf | Generate invoice PDF |

## 5. Payment APIs

| Method | Endpoint | Description |
|---|---|---|
| GET | /payments | Get all payments |
| POST | /payments | Record a payment |
| GET | /invoices/:id/payments | Get payments for an invoice |

## 6. Authorization Rules

- Admin: Manage users and system settings.
- Manager: Approve quotations and issue invoices.
- Staff: Manage customers and create quotations.
- Customer: View own quotations, accept or reject quotations, and view own invoices.

## 7. HTTP Status Codes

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

## 8. Security

- JWT authentication.
- Role-based authorization.
- Server-side input validation.
- Customers can access only their own records.
- Passwords must be hashed.
