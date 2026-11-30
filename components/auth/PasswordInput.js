"use client";

import { useState } from "react";

// A password input with a show/hide eye toggle, as a drop-in replacement for
// <input type="password"> in the auth forms: it takes the same props (the
// inputProps spread keeps the FormData name), and toggling only flips the
// input type, so the typed value and submit behaviour are untouched.
export default function PasswordInput(props) {
  const [show, setShow] = useState(false);
  const label = show ? "Hide password" : "Show password";

  return (
    <div className="form__password">
      <input {...props} type={show ? "text" : "password"} />
      <button
        type="button"
        className="form__password-toggle"
        onClick={() => setShow((v) => !v)}
        aria-label={label}
        aria-pressed={show}
        title={label}
      >
        {show ? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
            <line x1="1" y1="1" x2="23" y2="23" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
    </div>
  );
}
