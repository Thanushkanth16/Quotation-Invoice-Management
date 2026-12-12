import { useEffect, useState } from 'react'
import API from '../services/api'

function Profile() {
  const [profile, setProfile] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}')
    } catch {
      return {}
    }
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const loadProfile = async () => {
      try {
        const { data } = await API.get('/protected/profile')
        if (!active) return
        setProfile(data.user)
        localStorage.setItem('user', JSON.stringify(data.user))
      } catch (requestError) {
        if (active) setError(requestError.response?.data?.message || 'Unable to load your profile')
      } finally {
        if (active) setLoading(false)
      }
    }
    loadProfile()
    return () => {
      active = false
    }
  }, [])

  const initials = (profile.name || 'User')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0].toUpperCase())
    .join('')

  return (
    <div className="min-h-screen">
      <div className="mx-auto max-w-5xl">
        <header className="page-heading">
          <div>
            <p className="page-eyebrow">Account</p>
            <h1>My Profile</h1>
            <p>Review your account information.</p>
          </div>
        </header>

        {error && <p className="page-alert page-alert-error" role="alert">{error}</p>}

        <section className="premium-card profile-card">
          {loading ? (
            <div className="page-loading"><span className="loading-spinner" /> Loading profile…</div>
          ) : (
            <>
              <div className="profile-identity">
                {profile.profileImageUrl || profile.avatarUrl
                  ? <img className="profile-avatar" src={profile.profileImageUrl || profile.avatarUrl} alt="" />
                  : <div className="profile-avatar profile-avatar-fallback">{initials || 'U'}</div>}
                <div>
                  <h2>{profile.name || 'Member'}</h2>
                  <span className="status-badge status-badge-blue">{profile.role || 'Member'}</span>
                </div>
              </div>
              <div className="profile-details">
                <div><span>Full name</span><strong>{profile.name || 'Not provided'}</strong></div>
                <div><span>Email address</span><strong>{profile.email || 'Not provided'}</strong></div>
                <div><span>Account role</span><strong className="capitalize">{profile.role || 'Not available'}</strong></div>
                <div><span>Account status</span><strong><span className="status-badge status-badge-green">Active</span></strong></div>
              </div>
              <p className="profile-note">Profile details are managed by your organization administrator.</p>
            </>
          )}
        </section>
      </div>
    </div>
  )
}

export default Profile
