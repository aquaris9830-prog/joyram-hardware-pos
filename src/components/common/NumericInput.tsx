import React, { useState, useEffect, forwardRef, useImperativeHandle, useRef } from 'react';

export interface NumericInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  value: number | string | '';
  onChange: (value: number | '') => void;
  allowDecimals?: boolean;
  min?: number;
  max?: number;
  fallbackOnBlur?: number | '';
  selectOnFocus?: boolean;
}

export const NumericInput = forwardRef<HTMLInputElement, NumericInputProps>(({
  value,
  onChange,
  allowDecimals = true,
  min,
  max,
  fallbackOnBlur = 0,
  selectOnFocus = true,
  className,
  onFocus,
  onBlur,
  onKeyDown,
  ...props
}, forwardedRef) => {
  const innerRef = useRef<HTMLInputElement>(null);
  useImperativeHandle(forwardedRef, () => innerRef.current as HTMLInputElement);

  // Maintain local string text to allow temporary empty string "" and decimal point "."
  const [localText, setLocalText] = useState<string>(() => {
    if (value === '' || value === undefined || value === null) return '';
    return String(value);
  });

  useEffect(() => {
    if (value === '' || value === undefined || value === null) {
      if (localText !== '') {
        setLocalText('');
      }
    } else {
      const numLocal = Number(localText);
      const numProp = Number(value);
      if (isNaN(numLocal) || numLocal !== numProp) {
        setLocalText(String(value));
      }
    }
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (raw === '') {
      setLocalText('');
      onChange('');
      return;
    }

    // Match numbers with optional decimal point and optional leading minus
    const regex = allowDecimals ? /^-?\d*\.?\d*$/ : /^-?\d*$/;
    if (regex.test(raw)) {
      setLocalText(raw);
      if (raw === '-' || raw === '.' || raw.endsWith('.')) {
        // In-progress typing, don't parse to number yet
        return;
      }
      const parsed = parseFloat(raw);
      if (!isNaN(parsed)) {
        onChange(parsed);
      }
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    if (selectOnFocus) {
      e.target.select();
    }
    if (onFocus) onFocus(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    if (localText === '' || localText === '-' || localText === '.') {
      if (fallbackOnBlur !== '') {
        setLocalText(String(fallbackOnBlur));
        onChange(fallbackOnBlur);
      } else {
        setLocalText('');
        onChange('');
      }
    } else {
      let parsed = parseFloat(localText);
      if (isNaN(parsed)) {
        if (fallbackOnBlur !== '') {
          setLocalText(String(fallbackOnBlur));
          onChange(fallbackOnBlur);
        } else {
          setLocalText('');
          onChange('');
        }
      } else {
        if (min !== undefined && parsed < min) {
          parsed = min;
        }
        if (max !== undefined && parsed > max) {
          parsed = max;
        }
        setLocalText(String(parsed));
        onChange(parsed);
      }
    }
    if (onBlur) onBlur(e);
  };

  return (
    <input
      {...props}
      ref={innerRef}
      type="text"
      inputMode="decimal"
      value={localText}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onKeyDown={onKeyDown}
      className={className}
    />
  );
});

NumericInput.displayName = 'NumericInput';
