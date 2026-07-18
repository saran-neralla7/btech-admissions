import React, { useState, useEffect } from 'react';

// Pulse Loading Spinner with GVP Logo
export function LogoSpinner({ message = 'Loading, please wait...' }) {
  return (
    <div className="logo-loading-container">
      <div className="logo-spinner"></div>
      <p style={{ fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>{message}</p>
    </div>
  );
}

// Custom Modal Dialog Overlay (Replaces alert, confirm, prompt)
export function CustomModal({
  isOpen,
  title,
  message,
  type = 'alert', // 'alert' | 'confirm' | 'prompt'
  defaultValue = '',
  placeholder = 'Enter value...',
  confirmText = 'OK',
  cancelText = 'Cancel',
  onConfirm,
  onCancel
}) {
  const [inputValue, setInputValue] = useState(defaultValue);

  useEffect(() => {
    if (isOpen) {
      setInputValue(defaultValue);
    }
  }, [isOpen, defaultValue]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (type === 'prompt') {
      onConfirm(inputValue);
    } else {
      onConfirm();
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content">
        <h3 style={{ fontWeight: 800, fontSize: '1.25rem', marginBottom: '0.75rem', color: 'var(--text-primary)' }}>
          {title}
        </h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '1.5rem', lineHeight: '1.4' }}>
          {message}
        </p>

        <form onSubmit={handleSubmit}>
          {type === 'prompt' && (
            <div className="form-group" style={{ marginBottom: '1.5rem' }}>
              <input
                type="text"
                className="form-control"
                placeholder={placeholder}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                autoFocus
                required
              />
            </div>
          )}

          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
            {type !== 'alert' && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onCancel}
                style={{ padding: '0.5rem 1.25rem', fontSize: '0.85rem' }}
              >
                {cancelText}
              </button>
            )}
            <button
              type="submit"
              className="btn btn-primary"
              style={{ padding: '0.5rem 1.25rem', fontSize: '0.85rem' }}
            >
              {confirmText}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
