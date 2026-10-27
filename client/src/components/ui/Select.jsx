import { forwardRef } from 'react';

const Select = forwardRef(({ label, error, className = '', children, ...props }, ref) => (
  <div className={className}>
    {label && (
      <label className="block text-sm font-medium text-slate-700 mb-1.5">{label}</label>
    )}
    <select
      ref={ref}
      className={`w-full rounded-btn border px-3 py-2 text-sm bg-white transition-colors focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500 ${
        error ? 'border-red-300' : 'border-slate-300'
      }`}
      {...props}
    >
      {children}
    </select>
    {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
  </div>
));

Select.displayName = 'Select';
export default Select;
