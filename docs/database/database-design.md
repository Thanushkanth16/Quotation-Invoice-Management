
# Database Design
## Quotation and Invoice Management System

### Database
MongoDB

### Database Name
quotation_invoice_db

---

## 1. Users Collection

Purpose:
Stores login information and user roles.

Fields:
- _id: ObjectId
- name: String
- email: String (Unique)
- password: String
- role: String
- isActive: Boolean
- createdAt: Date

Roles:
- admin
- manager
- staff
- customer

---

## 2. Customers Collection

Purpose:
Stores customer profile and contact information.

Fields:
- _id: ObjectId
- userId: ObjectId (Reference to Users)
- name: String
- email: String
- phone: String
- address: String
- createdAt: Date

Relationship:
One customer profile belongs to one login account.

---

## 3. Quotations Collection

Purpose:
Stores customer quotations and their approval details.

Fields:
- _id: ObjectId
- quotationNumber: String (Unique)
- customerId: ObjectId
- createdBy: ObjectId
- items: Array
- subtotal: Decimal128
- discountRate: Decimal128
- discountAmount: Decimal128
- taxRate: Decimal128
- taxAmount: Decimal128
- total: Decimal128
- status: String
- managerApproval: String
- approvedBy: ObjectId
- createdAt: Date

Quotation Status:
- draft
- sent
- accepted
- rejected

Manager Approval:
- pending
- approved
- rejected

---

## 4. Invoices Collection

Purpose:
Stores issued invoices and outstanding balances.

Fields:
- _id: ObjectId
- invoiceNumber: String (Unique)
- quotationId: ObjectId (Unique)
- customerId: ObjectId
- items: Array
- subtotal: Decimal128
- discountAmount: Decimal128
- taxAmount: Decimal128
- total: Decimal128
- paidAmount: Decimal128
- balance: Decimal128
- status: String
- issuedAt: Date

Invoice Status:
- unpaid
- partially_paid
- paid

---

## 5. Payments Collection

Purpose:
Stores customer payment transaction records.

Fields:
- _id: ObjectId
- invoiceId: ObjectId
- amount: Decimal128
- paymentMethod: String
- paymentDate: Date
- reference: String
- recordedBy: ObjectId
- createdAt: Date

Payment Methods:
- cash
- bank_transfer
- card

---

## Database Relationships

1. Users and Customers
   - A customer profile belongs to a user account.

2. Customers and Quotations
   - One customer can have many quotations.

3. Users and Quotations
   - Staff creates quotations.
   - Managers approve quotations.

4. Quotations and Invoices
   - One quotation can generate one invoice.

5. Invoices and Payments
   - One invoice can have multiple payments.

---

## Database Indexes

- Users: Unique index on email.
- Quotations: Unique index on quotationNumber.
- Invoices: Unique index on invoiceNumber.
- Invoices: Unique index on quotationId.

---

## Important Business Rules

1. One quotation can generate only one invoice.
2. Only accepted and manager-approved quotations
   can be converted into invoices.
3. Invoice amounts must be preserved after issuance.
4. Customers can only access their own records.
5. Payments cannot exceed the outstanding balance.
6. Financial amounts must use decimal-safe storage.
