import { useId } from 'react';
import './Input.css';

export function Input({
  id,
  label,
  helperText,
  error,
  type = 'text',
  required = false,
  className = '',
  inputClassName = '',
  ...rest
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const helperId = `${inputId}-helper`;
  const errorId = `${inputId}-error`;
  const describedBy = error ? errorId : helperText ? helperId : undefined;

  return (
    <div className={`sq-field ${className}`.trim()}>
      {label && (
        <label htmlFor={inputId} className="sq-field__label">
          {label}
          {required && (
            <span className="sq-field__required" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <input
        id={inputId}
        type={type}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={`sq-field__input ${error ? 'sq-field__input--error' : ''} ${inputClassName}`.trim()}
        {...rest}
      />
      {error ? (
        <p id={errorId} className="sq-field__error" role="alert">
          {error}
        </p>
      ) : helperText ? (
        <p id={helperId} className="sq-field__helper">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}
