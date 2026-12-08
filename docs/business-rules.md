# Business Rules
## Quotation and Invoice Management System

### 1. User and Role Rules
- Every user must log in before accessing protected features.
- Admin can manage system users and settings.
- Staff can create and manage customer details and quotations.
- Manager is responsible for approving quotations and issuing invoices.
- Customers can view only their own quotations and invoices.
- Customers can accept or reject quotations sent to them.

### 2. Customer Rules
- Every quotation must belong to an existing customer.
- Customer email addresses should be valid.
- Customer information must be stored correctly.
- A customer cannot access another customer's information.

### 3. Quotation Rules
- Every quotation must have a unique quotation number.
- A quotation must contain at least one item.
- Each item must have a description, quantity and unit price.
- Quantity must be greater than zero.
- Unit price cannot be negative.
- The system must calculate subtotal, discount, tax and final total.
- Discount must be applied before tax.
- All monetary values must be rounded to two decimal places.
- A quotation can have Draft, Sent, Accepted or Rejected status.
- Customers can accept or reject only quotations sent to them.

### 4. Quotation Approval Rules
- Only Managers can approve or reject quotations.
- Only accepted and manager-approved quotations can be converted into invoices.
- A rejected quotation cannot be converted into an invoice.

### 5. Invoice Rules
- Every invoice must have a unique invoice number.
- One quotation can generate only one invoice.
- Invoice details must be copied from the approved quotation.
- Issued invoice totals must not change.
- An invoice can have Unpaid, Partially Paid or Paid status.
- The system must generate a printable PDF invoice.

### 6. Payment Rules
- Payment amount must be greater than zero.
- Customers cannot pay more than the outstanding balance.
- Multiple partial payments are allowed.
- The system must update the paid amount and outstanding balance after each payment.
- Payment records must include payment date and payment method.

### 7. Security Rules
- Passwords must be stored using secure hashing.
- Protected API endpoints must require authentication.
- Role-based authorization must be enforced on the backend.
- All incoming data must be validated on the server.

### 8. Error Handling Rules
- Invalid input must return an appropriate error message.
- Unauthorized users must not access restricted operations.
- Duplicate invoice conversion must be prevented.
- Missing customers, quotations or invoices must return a not-found response.
