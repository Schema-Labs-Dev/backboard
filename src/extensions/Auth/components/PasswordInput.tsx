import { useState, forwardRef, type InputHTMLAttributes } from 'react';
import { EyeIcon, EyeSlashIcon } from '@heroicons/react/24/outline';

interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  error?: string;
  id: string;
}

// Password input with show/hide toggle (heroicons EyeIcon/EyeSlashIcon)
const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ label, error, id, className, ...props }, ref) => {
    const [visible, setVisible] = useState(false);

    return (
      <div className="flex flex-col gap-1">
        {label && (
          <label htmlFor={id} className="text-[13px] font-medium text-muted">
            {label}
          </label>
        )}
        <div className="relative">
          <input
            ref={ref}
            id={id}
            type={visible ? 'text' : 'password'}
            className={`w-full bg-bg-surface border border-border text-base placeholder:text-subtle h-11 rounded-[12px] px-3.5 pr-10 focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 ${error ? 'border-danger focus:ring-danger' : ''} ${className ?? ''}`}
            {...props}
          />
          <button
            type="button"
            aria-label={visible ? 'Hide password' : 'Show password'}
            onClick={() => {
              setVisible((v) => !v);
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-subtle hover:text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
          >
            {visible ? <EyeSlashIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
          </button>
        </div>
        {error && <p className="text-danger text-sm">{error}</p>}
      </div>
    );
  }
);

PasswordInput.displayName = 'PasswordInput';
export default PasswordInput;
