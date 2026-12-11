
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'

import Login from './pages/Login'
import Register from './pages/Register'
import Dashboard from './pages/Dashboard'
import Customers from './pages/Customers'
import Quotations from './pages/Quotations'
import MyQuotations from './pages/MyQuotations'
import Invoices from './pages/Invoices'
import MyInvoices from './pages/MyInvoices'
import Payments from './pages/Payments'
import Users from './pages/Users'

// All logged-in users
function ProtectedRoute({ children }) {
  const token = localStorage.getItem('token')

  return token ? children : <Navigate to="/login" replace />
}

// Admin, Manager and Staff only
function StaffRoute({ children }) {
  const token = localStorage.getItem('token')
  const user = JSON.parse(localStorage.getItem('user') || '{}')

  if (!token) {
    return <Navigate to="/login" replace />
  }

  if (!['admin', 'manager', 'staff'].includes(user.role)) {
    return <Navigate to="/" replace />
  }

  return children
}

// Admin only
function AdminRoute({ children }) {
  const token = localStorage.getItem('token')
  const user = JSON.parse(localStorage.getItem('user') || '{}')

  if (!token) {
    return <Navigate to="/login" replace />
  }

  if (user.role !== 'admin') {
    return <Navigate to="/" replace />
  }

  return children
}

// Customer only
function CustomerRoute({ children }) {
  const token = localStorage.getItem('token')
  const user = JSON.parse(localStorage.getItem('user') || '{}')

  if (!token) {
    return <Navigate to="/login" replace />
  }

  if (user.role !== 'customer') {
    return <Navigate to="/" replace />
  }

  return children
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/customers"
          element={
            <StaffRoute>
              <Customers />
            </StaffRoute>
          }
        />

        <Route
          path="/quotations"
          element={
            <StaffRoute>
              <Quotations />
            </StaffRoute>
          }
        />

        <Route
          path="/my-quotations"
          element={
            <CustomerRoute>
              <MyQuotations />
            </CustomerRoute>
          }
        />

        <Route
          path="/invoices"
          element={
            <StaffRoute>
              <Invoices />
            </StaffRoute>
          }
        />

        <Route
          path="/my-invoices"
          element={
            <CustomerRoute>
              <MyInvoices />
            </CustomerRoute>
          }
        />

        <Route
          path="/payments"
          element={
            <StaffRoute>
              <Payments />
            </StaffRoute>
          }
        />

        <Route
          path="/users"
          element={
            <AdminRoute>
              <Users />
            </AdminRoute>
          }
        />

        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
