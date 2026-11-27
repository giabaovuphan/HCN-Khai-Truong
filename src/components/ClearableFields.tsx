import React, { forwardRef, useCallback, useRef } from 'react';
import { X } from 'lucide-react';

export interface ClearableInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  onClear: () => void;
  containerClassName?: string;
  leftIcon?: React.ReactNode;
  clearButtonLabel?: string;
}

export const ClearableInput = forwardRef<HTMLInputElement, ClearableInputProps>(
  (
    {
      onClear,
      containerClassName = 'w-full',
      leftIcon,
      clearButtonLabel = 'Xóa nội dung',
      className = '',
      value,
      disabled,
      readOnly,
      ...rest
    },
    forwardedRef
  ) => {
    const internalRef = useRef<HTMLInputElement | null>(null);

    const setRefs = useCallback(
      (node: HTMLInputElement | null) => {
        internalRef.current = node;
        if (typeof forwardedRef === 'function') {
          forwardedRef(node);
        } else if (forwardedRef) {
          forwardedRef.current = node;
        }
      },
      [forwardedRef]
    );

    const hasValue = value !== undefined && value !== null && String(value).length > 0;
    const showClear = hasValue && !disabled && !readOnly;

    const handleClear = (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      onClear();
      internalRef.current?.focus();
    };

    return (
      <div className={`relative ${containerClassName}`}>
        {leftIcon && (
          <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none flex items-center">
            {leftIcon}
          </div>
        )}
        <input
          ref={setRefs}
          value={value}
          disabled={disabled}
          readOnly={readOnly}
          className={`${className} ${showClear ? 'pr-9' : ''}`}
          {...rest}
        />
        {showClear && (
          <button
            type="button"
            tabIndex={-1}
            aria-label={clearButtonLabel}
            title={clearButtonLabel}
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleClear}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md flex items-center justify-center text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 active:bg-zinc-200 dark:active:bg-zinc-700 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  }
);

ClearableInput.displayName = 'ClearableInput';

export interface ClearableTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  onClear: () => void;
  containerClassName?: string;
  clearButtonLabel?: string;
}

export const ClearableTextarea = forwardRef<HTMLTextAreaElement, ClearableTextareaProps>(
  (
    {
      onClear,
      containerClassName = 'w-full',
      clearButtonLabel = 'Xóa nội dung',
      className = '',
      value,
      disabled,
      readOnly,
      ...rest
    },
    forwardedRef
  ) => {
    const internalRef = useRef<HTMLTextAreaElement | null>(null);

    const setRefs = useCallback(
      (node: HTMLTextAreaElement | null) => {
        internalRef.current = node;
        if (typeof forwardedRef === 'function') {
          forwardedRef(node);
        } else if (forwardedRef) {
          forwardedRef.current = node;
        }
      },
      [forwardedRef]
    );

    const hasValue = value !== undefined && value !== null && String(value).length > 0;
    const showClear = hasValue && !disabled && !readOnly;

    const handleClear = (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      onClear();
      internalRef.current?.focus();
    };

    return (
      <div className={`relative ${containerClassName}`}>
        <textarea
          ref={setRefs}
          value={value}
          disabled={disabled}
          readOnly={readOnly}
          className={`${className} ${showClear ? 'pr-9' : ''}`}
          {...rest}
        />
        {showClear && (
          <button
            type="button"
            tabIndex={-1}
            aria-label={clearButtonLabel}
            title={clearButtonLabel}
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleClear}
            className="absolute right-1.5 top-2 w-6 h-6 rounded-md flex items-center justify-center text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 active:bg-zinc-200 dark:active:bg-zinc-700 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  }
);

ClearableTextarea.displayName = 'ClearableTextarea';
