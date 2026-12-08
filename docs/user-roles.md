
# User Roles and Permissions

## 1. Admin

Admin is responsible for managing the system.

Responsibilities:
- Create and manage user accounts.
- View all customers.
- Manage system settings.
- Access management features.

## 2. Manager

Manager is responsible for quotation approval
and invoice issuance.

Responsibilities:
- View quotations.
- Approve accepted quotations.
- Issue invoices.
- Manage payments.
- View business reports.

## 3. Staff

Staff is responsible for customer and
quotation management.

Responsibilities:
- Register customers.
- Update customer information.
- Create quotations.
- Add services and materials.
- Send quotations to customers.
- Record customer payments.

## 4. Customer

Customer is the person who purchases
services from the company.

Responsibilities:
- Login to the system.
- View own quotations.
- Accept quotations.
- Reject quotations.
- View own invoices.
- View payment history.


# Permission Matrix

| Feature             | Admin | Manager | Staff | Customer |
|---------------------|:-----:|:-------:|:-----:|:--------:|
| Manage Users        | Yes   | No      | No    | No       |
| Create Customer     | Yes   | Yes     | Yes   | No       |
| View Customers      | Yes   | Yes     | Yes   | No       |
| Create Quotation    | Yes   | Yes     | Yes   | No       |
| Send Quotation      | Yes   | Yes     | Yes   | No       |
| Accept Quotation    | No    | No      | No    | Own Only |
| Reject Quotation    | No    | No      | No    | Own Only |
| Approve Quotation   | Yes   | Yes     | No    | No       |
| Issue Invoice       | Yes   | Yes     | No    | No       |
| Record Payment      | Yes   | Yes     | Yes   | No       |
| View Invoices       | All   | All     | All   | Own Only |
| View Payments       | All   | All     | All   | Own Only |
