
# Functional Requirements

## 1. Customer Management
- Create customer records.
- View customer details.
- Update customer information.
- View customer quotations and invoices.

## 2. Quotation Management
- Create quotations for customers.
- Add services or materials.
- Enter quantity and unit price.
- Calculate subtotal.
- Apply discounts.
- Apply configurable tax.
- Save quotations as Draft.
- Send quotations to customers.
- Allow customers to Accept or Reject quotations.

## 3. Quotation Approval
- Managers can approve quotations.
- Staff cannot approve quotations.
- Only accepted and manager-approved quotations
  can be converted into invoices.

## 4. Invoice Management
- Convert approved quotations into invoices.
- Prevent duplicate invoice conversion.
- Preserve issued invoice totals.
- Generate printable PDF invoices.

## 5. Payment Management
- Record partial payments.
- Record full payments.
- Calculate outstanding balances.
- Prevent payments exceeding outstanding balances.
- Display invoice payment status.

## 6. Authentication and Authorization
- Users must log in.
- Use password hashing.
- Use JWT authentication.
- Restrict actions according to user roles.

## 7. Validation
- Validate all user inputs.
- Prevent negative prices and quantities.
- Validate payment amounts.
- Handle errors clearly.

# Non-Functional Requirements

1. Security
   - Passwords must be hashed.
   - APIs must be protected.
   - Users must have role-based permissions.

2. Performance
   - API responses should be reasonably fast.
   - Database queries should be efficient.

3. Reliability
   - Financial calculations must be accurate.
   - Payment records must be consistent.

4. Usability
   - The interface should be simple.
   - The system should be responsive.

5. Maintainability
   - Use a clear project structure.
   - Keep frontend and backend separate.
