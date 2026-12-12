
import { useEffect, useState } from 'react'
import API from '../services/api'

function Users() {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [updatingId, setUpdatingId] = useState(null)

  const currentUser = JSON.parse(localStorage.getItem('user') || '{}')

  const fetchUsers = async () => {
    try {
      setLoading(true)
      setError('')

      const response = await API.get('/users')
      setUsers(response.data.users || [])
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load users')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    const loadUsers = async () => {
      try {
        const response = await API.get('/users')
        if (active) setUsers(response.data.users || [])
      } catch (err) {
        if (active) setError(err.response?.data?.message || 'Failed to load users')
      } finally {
        if (active) setLoading(false)
      }
    }
    loadUsers()
    return () => {
      active = false
    }
  }, [])

  const handleRoleChange = async (userId, role) => {
    try {
      setUpdatingId(userId)
      await API.patch(`/users/${userId}/role`, { role })
      await fetchUsers()
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update user role')
    } finally {
      setUpdatingId(null)
    }
  }

  const handleStatusChange = async (user) => {
    const action = user.isActive ? 'deactivate' : 'activate'

    if (!window.confirm(`Are you sure you want to ${action} ${user.name}?`)) {
      return
    }

    try {
      setUpdatingId(user._id)

      await API.patch(`/users/${user._id}/status`, {
        isActive: !user.isActive
      })

      await fetchUsers()
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update user status')
    } finally {
      setUpdatingId(null)
    }
  }

  const filteredUsers = users.filter((user) => {
    const searchText = search.toLowerCase()

    const matchesSearch =
      user.name.toLowerCase().includes(searchText) ||
      user.email.toLowerCase().includes(searchText)

    const matchesRole =
      roleFilter === 'all' || user.role === roleFilter

    return matchesSearch && matchesRole
  })

  const roleStyle = (role) => {
    const styles = {
      admin: 'bg-blue-100 text-blue-700',
      manager: 'bg-blue-100 text-blue-700',
      staff: 'bg-orange-100 text-orange-700',
      customer: 'bg-green-100 text-green-700'
    }

    return styles[role] || 'bg-gray-100 text-gray-700'
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">
          User Management
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          Manage system users, roles and account status.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">Total Users</p>
          <h2 className="mt-2 text-2xl font-bold">{users.length}</h2>
        </div>

        <div className="rounded-xl bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">Active Users</p>
          <h2 className="mt-2 text-2xl font-bold text-green-600">
            {users.filter(user => user.isActive).length}
          </h2>
        </div>

        <div className="rounded-xl bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">Inactive Users</p>
          <h2 className="mt-2 text-2xl font-bold text-red-600">
            {users.filter(user => !user.isActive).length}
          </h2>
        </div>
      </div>

      <div className="rounded-xl bg-white p-5 shadow-sm">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            placeholder="Search by name or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-4 py-2 outline-none focus:border-blue-500"
          />

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-lg border border-gray-300 px-4 py-2"
          >
            <option value="all">All Roles</option>
            <option value="admin">Admin</option>
            <option value="manager">Manager</option>
            <option value="staff">Staff</option>
            <option value="customer">Customer</option>
          </select>
        </div>

        {error && (
          <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">
            {error}
          </div>
        )}

        {loading ? (
          <p className="py-8 text-center text-gray-500">
            Loading users...
          </p>
        ) : filteredUsers.length === 0 ? (
          <p className="py-8 text-center text-gray-500">
            No users found.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px] text-left">
              <thead>
                <tr className="border-b bg-gray-50 text-sm text-gray-600">
                  <th className="p-3">User</th>
                  <th className="p-3">Role</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Joined Date</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredUsers.map((user) => (
                  <tr key={user._id} className="border-b text-sm">
                    <td className="p-3">
                      <p className="font-semibold text-gray-800">
                        {user.name}
                      </p>
                      <p className="text-gray-500">{user.email}</p>
                    </td>

                    <td className="p-3">
                      <span className={`rounded-full px-3 py-1 text-xs font-medium ${roleStyle(user.role)}`}>
                        {user.role}
                      </span>
                    </td>

                    <td className="p-3">
                      <span className={`rounded-full px-3 py-1 text-xs font-medium ${
                        user.isActive
                          ? 'bg-green-100 text-green-700'
                          : 'bg-red-100 text-red-700'
                      }`}>
                        {user.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>

                    <td className="p-3 text-gray-600">
                      {new Date(user.createdAt).toLocaleDateString()}
                    </td>

                    <td className="p-3">
                      <div className="flex flex-col gap-2">
                        <select
                          value={user.role}
                          disabled={
                            updatingId === user._id ||
                            user._id === currentUser.id
                          }
                          onChange={(e) =>
                            handleRoleChange(user._id, e.target.value)
                          }
                          className="rounded border border-gray-300 px-2 py-1 text-xs"
                        >
                          <option value="admin">Admin</option>
                          <option value="manager">Manager</option>
                          <option value="staff">Staff</option>
                          <option value="customer">Customer</option>
                        </select>

                        <button
                          onClick={() => handleStatusChange(user)}
                          disabled={
                            updatingId === user._id ||
                            user._id === currentUser.id
                          }
                          className={`rounded px-3 py-1 text-xs font-medium text-white disabled:cursor-not-allowed disabled:opacity-50 ${
                            user.isActive
                              ? 'bg-red-500 hover:bg-red-600'
                              : 'bg-green-600 hover:bg-green-700'
                          }`}
                        >
                          {user.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

export default Users
