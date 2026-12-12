
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import AppLayout from './components/AppLayout'

import Login from './pages/Login'
import Register from './pages/Register'
import Home from './pages/Home'
import Dashboard from './pages/Dashboard'
import Customers from './pages/Customers'
import Quotations from './pages/Quotations'
import MyQuotations from './pages/MyQuotations'
import Invoices from './pages/Invoices'
import MyInvoices from './pages/MyInvoices'
import Payments from './pages/Payments'
import Users from './pages/Users'
import ServiceRequests from './pages/ServiceRequests'
import StaffServiceRequests from './pages/StaffServiceRequests'
import AuditLogs from './pages/AuditLogs'
import Profile from './pages/Profile'
import Reports from './pages/Reports'
import Settings from './pages/Settings'

function getStoredUser() {
  try {
    return JSON.parse(localStorage.getItem('user') || '{}')
  } catch {
    return {}
  }
}

// All logged-in users
function ProtectedRoute({ children }) {
  const token = localStorage.getItem('token')

  return token ? children : <Navigate to="/login" replace />
}

// Admin, Manager and Staff only
function StaffRoute({ children }) {
  const token = localStorage.getItem('token')
  const user = getStoredUser()

  if (!token) {
    return <Navigate to="/login" replace />
  }

  if (!['admin', 'manager', 'staff'].includes(user.role)) {
    return <Navigate to="/dashboard" replace />
  }

  return children
}

// Admin only
function AdminRoute({ children }) {
  const token = localStorage.getItem('token')
  const user = getStoredUser()

  if (!token) {
    return <Navigate to="/login" replace />
  }

  if (user.role !== 'admin') {
    return <Navigate to="/dashboard" replace />
  }

  return children
}

function StaffWorkflowRoute({ children }) {
  const token = localStorage.getItem('token')
  const user = getStoredUser()

  if (!token) {
    return <Navigate to="/login" replace />
  }

  if (!['admin', 'staff'].includes(user.role)) {
    return <Navigate to="/dashboard" replace />
  }

  return children
}

// Customer only
function CustomerRoute({ children }) {
  const token = localStorage.getItem('token')
  const user = getStoredUser()

  if (!token) {
    return <Navigate to="/login" replace />
  }

  if (user.role !== 'customer') {
    return <Navigate to="/dashboard" replace />
  }

  return children
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/customers" element={<AdminRoute><Customers /></AdminRoute>} />
          <Route path="/quotations" element={<StaffRoute><Quotations /></StaffRoute>} />
          <Route path="/my-quotations" element={<CustomerRoute><MyQuotations /></CustomerRoute>} />
          <Route path="/invoices" element={<StaffRoute><Invoices /></StaffRoute>} />
          <Route path="/my-invoices" element={<CustomerRoute><MyInvoices /></CustomerRoute>} />
          <Route path="/service-requests" element={<CustomerRoute><ServiceRequests /></CustomerRoute>} />
          <Route path="/requests" element={<StaffWorkflowRoute><StaffServiceRequests /></StaffWorkflowRoute>} />
          <Route path="/payments" element={<Payments />} />
          <Route path="/users" element={<AdminRoute><Users /></AdminRoute>} />
          <Route path="/audit-logs" element={<AdminRoute><AuditLogs /></AdminRoute>} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/reports" element={<StaffRoute><Reports /></StaffRoute>} />
        </Route>

        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
