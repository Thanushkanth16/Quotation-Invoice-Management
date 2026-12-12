# Business Rules
## Quotation and Invoice Management System

### 1. User and Role Rules
- Every user must log in before accessing protected features.
- Admin can manage system users and settings.
- Staff can review service requests, prepare quotations and verify customer payments.
- Manager is responsible for approving quotations and issuing invoices.
- Customers can view only their own quotations and invoices.
- Customers can accept or reject quotations sent to them.

### 2. Customer Rules
- Every quotation must belong to an existing customer.
- Customer email addresses should be valid.
- Customer information must be stored correctly.
- A customer cannot access another customer's information.
- A customer can submit service requests with service details, quantity, requirements, priority, notes and optional reference files.
- Up to five PDF, JPG or PNG reference files (2 MB each) may be attached and are authorized against the owning request.

### 2.1 Service Request Rules
- Every request belongs to one customer and has a status history.
- A linked quotation and invoice use the same five-digit workflow sequence as their service request while retaining their REQ, QUO or INV prefix.
- Additional quotations for the same request use the same sequence with a revision suffix, such as QUO-00012-R02; the linked invoice carries that sequence and revision.
- Standalone quotations retain their own sequence. Audit history and notifications resolve document numbers from the current records.
- Staff and managers can review requests; preparing a quotation moves a submitted request under review.
- A quotation may be prepared only for a non-cancelled request owned by the selected customer.
- Service request changes and submission create in-app notifications and audit entries.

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
- Sent quotations include delivery time, payment terms and a validity date when supplied.
- Customer rejection and manager rejection require a recorded reason.
- Managers can review customer-accepted and customer-rejected quotations and their approval history.

### 4. Quotation Approval Rules
- Only Managers can approve or reject quotations.
- Only accepted and manager-approved quotations can be converted into invoices.
- A rejected quotation cannot be converted into an invoice.
- Manager approval or rejection is recorded with its actor, time and reason.

### 5. Invoice Rules
- Every invoice must have a unique invoice number.
- One quotation can generate only one invoice.
- Invoice details must be copied from the approved quotation.
- Issued invoice totals must not change.
- An invoice can have Unpaid, Partially Paid, Paid or Overdue status.
- The system must generate a printable PDF invoice.
- Invoices record an invoice date, due date and customer-facing payment instructions.
- Customers cannot view invoice drafts.

### 6. Payment Rules
- Payment amount must be greater than zero.
- Customers cannot pay more than the outstanding balance.
- Multiple partial payments are allowed.
- Before service completion, customers may choose to pay 50% of the invoice upfront or pay the full invoice total upfront. If they choose 50%, the remaining balance becomes payable after completion.
- Customers may submit bank transfers with a receipt or pay by card through PayHere's hosted checkout. Bank transfer references are not required.
- Card payments reserve the invoice balance while awaiting PayHere's signed server notification; only a verified notification updates the invoice.
- Card numbers and security codes are collected only by PayHere and are never stored or processed by this application.
- Uploaded payment receipts are limited to PDF, JPG or PNG files up to 5 MB.
- Staff verify or reject payment submissions. Pending or rejected payments do not reduce invoice balances.
- Only verified payments update the paid amount and outstanding balance.
- Payment statuses are Unpaid, Partially Paid, Paid or Overdue; verified outcomes notify the customer.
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
