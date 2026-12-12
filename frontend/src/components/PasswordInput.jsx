import { useState } from 'react'

function PasswordInput({ className = '', fieldLabel = 'password', ...inputProps }) {
  const [isVisible, setIsVisible] = useState(false)

  return (
    <div className="relative">
      <input
        {...inputProps}
        type={isVisible ? 'text' : 'password'}
        className={`${className} pr-16`}
      />
      <button
        type="button"
        aria-label={`${isVisible ? 'Hide' : 'Show'} ${fieldLabel}`}
        aria-controls={inputProps.id}
        aria-pressed={isVisible}
        onClick={() => setIsVisible(visible => !visible)}
        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-xs font-semibold text-slate-600 transition hover:text-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        {isVisible ? 'Hide' : 'Show'}
      </button>
    </div>
  )
}

export default PasswordInput
