# Day 4: Business Rules Validation Report

## 1. Project Information

- **Project:** Quotation and Invoice Management System
- **Day:** Day 4
- **Task:** Validate Business Rules and Test Edge Cases
- **Testing Type:** Functional Testing and Business Rule Validation
- **Tools Used:** Postman, Node.js, MongoDB

## 2. Objective

The objective of Day 4 was to validate the application's business rules and test different edge cases to ensure that the system handles valid and invalid requests correctly.

## 3. Testing Scope

The following modules were tested:

1. Authentication
2. Customer Management
3. User Management
4. Quotation Management
5. Invoice Management
6. Payment Management
7. Security and Authorization

## 4. Business Rules Validation

The following business rules were verified:

| No. | Business Rule | Result |
|---|---|---|
| 1 | Only sent quotations can be approved. | Passed |
| 2 | Only draft invoices can be updated. | Passed |
| 3 | Only draft invoices can be deleted. | Passed |
| 4 | Payment customer must match the invoice customer. | Passed |
| 5 | A valid customer ID is required when creating a payment. | Passed |
| 6 | Users must have the required permissions to access protected operations. | Passed |

## 5. Edge Case Testing

The following test categories were covered:

- Empty quotation items
- Negative and zero quantities
- Negative unit prices
- Invalid discount and tax rates
- Invalid and non-existing customer IDs
- Invalid quotation and invoice IDs
- Invalid invoice due dates
- Unauthorized API requests
- Invalid and missing JWT tokens
- Role-based access restrictions
- Customer data access restrictions

The Quotation, Invoice, Payment, Authentication, Customer and User Management test suites were executed using Postman.

## 6. Security Testing

Eight security test cases were verified.

| Test Case | Description | Expected Result |
|---|---|---|
| TC-SEC-001 | Customer B accesses Customer A's quotation | Access denied |
| TC-SEC-002 | Customer B accesses another customer's invoice | Access denied |
| TC-SEC-003 | Customer accesses admin users | 403 Forbidden |
| TC-SEC-004 | Customer views all users | 403 Forbidden |
| TC-SEC-005 | Access API with invalid JWT | 401 Unauthorized |
| TC-SEC-006 | Access API without JWT | 401 Unauthorized |
| TC-SEC-007 | Staff updates user role | 403 Forbidden |
| TC-SEC-008 | Staff updates user status | 403 Forbidden |

**Result:** All eight security test cases passed.

## 7. Tools and Technologies

- Postman – API testing
- Node.js – Backend syntax validation
- MongoDB – Database
- Express.js – Backend API
- Git and GitHub – Version control

## 8. Conclusion

Day 4 testing activities were completed successfully. Business rules, API validations, edge cases and security restrictions were tested.

The tested API modules returned the expected responses for the verified test cases.

The Postman test collections and Day 4 backend changes were committed and pushed to the GitHub repository.

## 9. GitHub Repository

[Quotation-Invoice-Management](https://github.com/Thanushkanth16/Quotation-Invoice-Management)

**Day 4 Status: Completed**