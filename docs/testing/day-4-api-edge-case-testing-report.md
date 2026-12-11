# Day 4: API Edge Case Testing Report

## 1. Project Information

- **Project:** Quotation and Invoice Management System
- **Day:** Day 4
- **Task:** Validate Business Rules and Test Edge Cases
- **Testing Tool:** Postman

## 2. Testing Objective

To identify and test invalid inputs, unauthorized requests, and unusual conditions to ensure that the backend APIs handle errors correctly.

## 3. Quotation API Testing

The following edge cases were tested:

| Test Case | Description |
|---|---|
| TC-QTN-001 | Create quotation with empty items |
| TC-QTN-002 | Negative quantity |
| TC-QTN-003 | Negative unit price |
| TC-QTN-004 | Invalid discount rate |
| TC-QTN-005 | Invalid tax rate |
| TC-QTN-006 | Zero quantity |
| TC-QTN-007 | Empty description |
| TC-QTN-008 | Whitespace description |
| TC-QTN-009 | Invalid customer ID |
| TC-QTN-010 | Non-existing customer ID |
| TC-QTN-015 | Update non-existing quotation |
| TC-QTN-016 | Update quotation with invalid ID |

Additional quotation workflow and authorization test cases from TC-QTN-017 to TC-QTN-045 were also included.

## 4. Invoice API Testing

The following edge cases were tested:

- Create invoice without an approved quotation.
- Invalid customer ID.
- Non-existing customer ID.
- Non-existing quotation ID.
- Mismatched customer and quotation.
- Invalid due date.
- Issue a draft invoice.
- Update an issued invoice.
- Delete an issued invoice.

Test cases TC-INV-001 to TC-INV-011 were included in the testing collection.

## 5. Payment API Testing

Payment API tests covered:

- Payment creation.
- Required customer ID validation.
- Customer and invoice ownership validation.
- Payment retrieval.
- Invalid payment requests.

The Payment Postman collection contains 18 requests, including test cases TC-PAY-001 to TC-PAY-015.

## 6. Authentication and Authorization Testing

The authentication and user management APIs were tested for:

- User registration and login.
- JWT authentication.
- Protected API access.
- Role-based permissions.
- User role updates.
- User activation and deactivation.

## 7. Security Testing

Eight security test cases were verified:

| Test ID | Test Description | Result |
|---|---|---|
| TC-SEC-001 | Access another customer's quotation | PASS |
| TC-SEC-002 | Access another customer's invoice | PASS |
| TC-SEC-003 | Customer accesses admin users | PASS |
| TC-SEC-004 | Customer views all users | PASS |
| TC-SEC-005 | Invalid JWT token | PASS |
| TC-SEC-006 | Missing JWT token | PASS |
| TC-SEC-007 | Staff updates user role | PASS |
| TC-SEC-008 | Staff updates user status | PASS |

## 8. Testing Tools

- Postman
- Node.js
- Express.js
- MongoDB
- Git and GitHub

## 9. Conclusion

Day 4 API edge case testing was completed for the major modules of the Quotation and Invoice Management System.

The verified test cases passed their expected validation and authorization checks.

The Postman collections were exported and committed to the project's GitHub repository.

**Day 4 Testing Status: Completed**