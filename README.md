# Quotation and Invoice Management System

## Project Overview

The Quotation and Invoice Management System is a web-based application designed for service companies to create quotations, generate invoices, and track customer payments.

The system helps businesses manage customers, quotations, invoices, and payments efficiently.

## Main Features

- User authentication and authorization
- Customer management
- Create and manage quotations
- Calculate subtotal, discounts, taxes, and totals
- Send quotations to customers
- Accept or reject quotations
- Manager quotation approval
- Convert approved quotations into invoices
- Record partial and full payments
- Track outstanding balances
- Generate printable PDF invoices

## User Roles

| Role | Responsibilities |
|---|---|
| Admin | Manage users and system settings |
| Manager | Approve quotations and issue invoices |
| Staff | Manage customers and create quotations |
| Customer | View, accept or reject own quotations and view invoices |

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React.js |
| Styling | Tailwind CSS |
| Backend | Node.js and Express.js |
| Database | MongoDB |
| Authentication | JWT |
| API Testing | Postman |
| Version Control | Git and GitHub |

## Project Structure

```text
quotation-invoice-management/
├── backend/
├── frontend/
├── docs/
│   ├── api/
│   ├── database/
│   ├── diagrams/
│   ├── requirements.md
│   └── business-rules.md
├── README.md
└── .gitignore
```

## Database Design

The system uses MongoDB with the following collections:

1. Users
2. Customers
3. Quotations
4. Invoices
5. Payments

## Installation and Setup

### Prerequisites

- Node.js
- npm
- MongoDB
- Git

### Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd quotation-invoice-management
```

### Backend Setup

```bash
cd backend
npm install
```

### Frontend Setup

```bash
cd frontend
npm install
```

## Environment Variables

Create a `.env` file inside the backend folder.

Example:

```env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_secret_key
```

Never commit your real `.env` file or secret keys to GitHub.

## Documentation

- Database Design: `docs/database/database-design.md`
- ER Diagram: `docs/diagrams/database-erd.png`
- API Design: `docs/api/api-design.md`
- Business Rules: `docs/business-rules.md`

## Project Status


- Day 1: Requirements Analysis and System Design - Completed
- Day 2: Backend Development and Authentication - Completed
- Day 3: Frontend Development and API Integration - Completed
- Day 4: Business Rules and Edge Case Testing - Pending
- Day 5: Final Fixes, Documentation and Demo - Pending

## Author

Thanushkanth Jeyaseelan
