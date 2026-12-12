# Quotation and Invoice Management System (QIMS)

## Project Overview

The Quotation and Invoice Management System (QIMS) is a web-based business application designed to streamline service requests, quotation preparation, invoice generation, payment processing, and financial tracking.

The system provides role-based access for Admins, Managers, Staff, and Customers, helping service-based businesses manage their financial workflows efficiently.

## Main Features

- Secure user authentication and role-based authorization
- Customer and user management
- Customer service requests with reference-file uploads and status tracking
- Create, manage, and send quotations
- Calculate subtotals, discounts, additional charges, taxes, and totals
- Customer quotation acceptance and rejection
- Manager quotation approval
- Invoice generation from approved quotations
- Invoice issue dates, due dates, and payment instructions
- Partial and full payment management
- Sample PayHere hosted checkout integration
- Manual Bank Transfer and Cash payment methods
- Payment verification and receipt management
- PDF generation for quotations, invoices, and financial documents
- Analytics dashboard and financial reports
- In-app notifications and audit logs
- Document numbering and workflow tracking

## User Roles

| Role | Responsibilities |
|---|---|
| Admin | Manage users, permissions, and system settings |
| Manager | Review customer quotation decisions, approve quotations, and issue invoices |
| Staff | Review service requests, prepare quotations, and verify applicable payment records |
| Customer | Submit service requests, accept or reject quotations, view invoices, and make payments |

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React.js, Vite |
| Styling | Tailwind CSS |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Authentication | JSON Web Token (JWT) |
| Payment Gateway | PayHere (Sample Integration) |
| PDF Generation | PDFKit |
| API Testing | Postman |
| Automated Testing | Node.js Test Runner |
| Version Control | Git and GitHub |

## Project Structure

```text
quotation-invoice-management/
├── backend/
│   ├── scripts/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   └── utils/
│   ├── test/
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── pages/
│   │   └── services/
│   └── package.json
├── docs/
│   ├── api/
│   ├── database/
│   ├── diagrams/
│   ├── demo-videos/
│   ├── postman/
│   ├── screenshots/
│   └── testing/
├── postman/
├── README.md
└── .gitignore
```

## Database Design

The system uses MongoDB with the following main collections:

1. Users and customer profiles
2. Service requests
3. Quotations and approval history
4. Invoices and outstanding balances
5. Payments and receipt files
6. Notifications and audit logs
7. Document number sequences

For detailed database information, refer to:

- `docs/database/database-design.md`
- `docs/database/database-erd.md`
- `docs/diagrams/database-erd.png`

## Installation and Setup

### Prerequisites

Install the following tools:

- Node.js (LTS version)
- npm
- MongoDB Community Server
- Git
- Visual Studio Code (recommended)

### 1. Clone the Repository

```bash
git clone https://github.com/Thanushkanth16/Quotation-Invoice-Management.git

cd Quotation-Invoice-Management
```

### 2. Backend Setup

```bash
cd backend

npm install
```

Create your environment configuration file:

```bash
cp .env.example .env
```

Open `backend/.env` and configure the required environment variables.

### 3. Environment Variables

| Variable | Description |
|---|---|
| PORT | Backend server port |
| MONGODB_URI | MongoDB connection string |
| JWT_SECRET | Secure JWT signing secret |
| JWT_EXPIRES_IN | JWT token expiration |
| PAYHERE_MODE | Payment mode: sandbox or live |
| PAYHERE_MERCHANT_ID | PayHere merchant ID |
| PAYHERE_MERCHANT_SECRET | PayHere merchant secret |
| PAYHERE_RETURN_URL | Customer return URL |
| PAYHERE_CANCEL_URL | Customer cancellation URL |
| PAYHERE_NOTIFY_URL | Public HTTPS payment notification URL |

Never commit your actual `.env` file, passwords, or secret keys to GitHub.

### 4. PayHere Configuration

The project includes a sample PayHere hosted checkout integration.

- Sandbox mode is configured by default.
- Valid PayHere Merchant ID and Merchant Secret are required.
- The notification URL must be publicly accessible over HTTPS.
- Actual payment processing has not been tested with PayHere merchant credentials.
- Live payments require valid merchant credentials and production configuration.
- Do not use placeholder URLs for actual payment verification.

PayHere card details are collected through PayHere's hosted checkout page. The application should never collect or store card numbers or security codes.

### 5. Start the Backend

From the `backend/` directory:

```bash
npm run dev
```

Backend API:

```text
http://localhost:5000
```

API health check:

```text
http://localhost:5000/
```

### 6. Frontend Setup

Open a new terminal:

```bash
cd frontend

npm install

npm run dev
```

Open the Vite development URL shown in the terminal, normally:

```text
http://localhost:5173
```

The frontend communicates with the backend API at:

```text
http://localhost:5000/api
```

## Testing

### Backend Automated Tests

From the `backend/` directory:

```bash
npm test
```

Latest verification result:

- Total tests: 23
- Passed: 23
- Failed: 0
- Skipped: 0

### Frontend Production Build

From the `frontend/` directory:

```bash
npm run build
```

### Frontend Code Quality

From the `frontend/` directory:

```bash
npm run lint
```

Latest frontend production build and ESLint checks completed successfully.

### API Testing

Import the available Postman collections from the `postman/` and `docs/postman/` directories.

Configure the required environment variables and test accounts before executing the API requests.

## Database Migration

To align existing quotation and invoice document numbers, back up the database and stop the backend before running the migration.

Run a dry run:

```bash
cd backend

npm run migrate:document-numbers
```

Review the migration results before applying:

```bash
npm run migrate:document-numbers -- --apply
```

## Demonstration Workflow

The application supports the following business workflow:

1. Customer registers and logs in.
2. Customer submits a service request with the required details.
3. Staff reviews the service request.
4. Staff prepares and sends a quotation.
5. Customer accepts or rejects the quotation.
6. Manager reviews and approves the accepted quotation.
7. Manager issues the invoice.
8. Customer makes a partial or full payment, according to the payment rules.
9. Staff verifies applicable payment records.
10. Invoice balance and payment status are updated.
11. Admin and Manager review analytics, reports, and audit logs.

## Demo Videos

The complete application workflow is demonstrated in two video parts.

- [QIMS Demo – Part 1](docs/demo-videos/QIMS_Demo_Part1.mov)
- [QIMS Demo – Part 2](docs/demo-videos/QIMS_Demo_Part2.mov)

Both demonstration videos are stored using Git LFS.

## Documentation

| Document | Location |
|---|---|
| Requirements | `docs/requirements.md` |
| User Roles | `docs/user-roles.md` |
| Business Rules | `docs/business-rules.md` |
| API Design | `docs/api/api-design.md` |
| Database Design | `docs/database/database-design.md` |
| ER Diagram | `docs/diagrams/database-erd.png` |
| Testing Reports | `docs/testing/` |
| Postman Collections | `docs/postman/` |
| Application Screenshots | `docs/screenshots/` |
| Demo Videos | `docs/demo-videos/` |

## Project Status

| Day | Task | Status |
|---|---|---|
| Day 1 | Requirements Analysis and System Design | Completed |
| Day 2 | Backend Development and Authentication | Completed |
| Day 3 | Frontend Development and API Integration | Completed |
| Day 4 | Business Rules and Edge Case Testing | Completed |
| Day 5 | Final Fixes, Documentation and Demonstration | Completed |

## Application Screenshots

### Login Page

![Login Page](docs/screenshots/screenshot-01.png)

### Admin Dashboard

![Admin Dashboard](docs/screenshots/screenshot-02.png)

### Staff Dashboard

![Staff Dashboard](docs/screenshots/screenshot-03.png)

### Manager Dashboard

![Manager Dashboard](docs/screenshots/screenshot-04.png)

### Customer Dashboard

![Customer Dashboard](docs/screenshots/screenshot-05.png)

### Payment Management

![Payment Management](docs/screenshots/screenshot-06.png)

## Known Limitations

- **PayHere Integration:** The application includes a sample PayHere payment integration. Real merchant credentials have not been configured, so live payment transactions have not been tested.
- **Email Notifications:** SMTP email notification functionality has not yet been implemented.
- **Manual Payment Verification:** Payments made through manual payment methods require staff verification before they are confirmed.

## Demo Accounts

The application supports the following user roles:

- **Admin** – System administration and user management.
- **Manager** – Quotation approval, invoice management and business reports.
- **Staff** – Customer service requests, quotation preparation and payment verification.
- **Customer** – Service requests, quotation approval and invoice payments.

Demo account credentials are configured locally and are not published in this public repository.

To create the Admin, Manager and Staff demo accounts, refer to the backend user creation script.

For academic demonstration, demo login credentials should be shared separately with the lecturer through a private channel.

## Author

**Thanushkanth Jeyaseelan**

GitHub: [Thanushkanth16](https://github.com/Thanushkanth16)

Project Repository: [Quotation-Invoice-Management](https://github.com/Thanushkanth16/Quotation-Invoice-Management)
