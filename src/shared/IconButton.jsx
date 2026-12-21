export function IconButton({ children, label, className = "", ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`reader-icon-button inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-900 transition hover:bg-slate-100 active:scale-95 sm:h-10 sm:w-10 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
