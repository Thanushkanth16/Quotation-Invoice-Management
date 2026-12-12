import axios from 'axios'

const API = axios.create({
  baseURL: 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
})

// Automatically attach JWT token to API requests
API.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token')

    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
      config.headers.delete('Content-Type')
    }

    return config
  },
  (error) => Promise.reject(error)
)

API.interceptors.response.use(
  (response) => {
    const method = response.config.method?.toLowerCase()
    const url = response.config.url || ''
    const trackedWrite = ['post', 'put', 'patch', 'delete'].includes(method) &&
      /\/(service-requests|quotations|invoices|payments|customers|users)(\/|$)/.test(url)

    if (trackedWrite && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('qi-data-updated'))
    }

    return response
  },
  (error) => Promise.reject(error)
)

export default API
