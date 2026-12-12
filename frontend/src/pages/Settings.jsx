import { useState } from 'react'

function readPreference(key) {
  return localStorage.getItem(key) === 'true'
}

function Settings() {
  const [compactMode, setCompactMode] = useState(() => readPreference('qi-compact-mode'))
  const [reduceMotion, setReduceMotion] = useState(() => readPreference('qi-reduce-motion'))
  const [saved, setSaved] = useState(false)

  const updatePreference = (key, value, setter) => {
    setter(value)
    localStorage.setItem(key, String(value))
    window.dispatchEvent(new CustomEvent('qi-settings-updated'))
    setSaved(true)
  }

  return (
    <div className="min-h-screen">
      <div className="mx-auto max-w-5xl">
        <header className="page-heading">
          <div>
            <p className="page-eyebrow">Workspace</p>
            <h1>Settings</h1>
            <p>Personalize how the Q&I workspace appears on this device.</p>
          </div>
        </header>

        {saved && <p className="page-alert page-alert-success" role="status">Your preferences have been saved.</p>}

        <section className="premium-card settings-card">
          <div className="section-heading">
            <div>
              <h2>Display preferences</h2>
              <p>Preferences are saved in this browser and do not change account or business data.</p>
            </div>
          </div>

          <label className="preference-row">
            <span className="preference-copy">
              <strong>Compact layout</strong>
              <span>Reduce card spacing and table row height to show more information at once.</span>
            </span>
            <input
              type="checkbox"
              checked={compactMode}
              onChange={event => updatePreference('qi-compact-mode', event.target.checked, setCompactMode)}
            />
          </label>

          <label className="preference-row">
            <span className="preference-copy">
              <strong>Reduce motion</strong>
              <span>Disable non-essential transitions and animations.</span>
            </span>
            <input
              type="checkbox"
              checked={reduceMotion}
              onChange={event => updatePreference('qi-reduce-motion', event.target.checked, setReduceMotion)}
            />
          </label>

          <div className="settings-note">
            <strong>Appearance</strong>
            <span>The premium lavender, off-white and navy theme is shared across every workspace page.</span>
          </div>
        </section>
      </div>
    </div>
  )
}

export default Settings
