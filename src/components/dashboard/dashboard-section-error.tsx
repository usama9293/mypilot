type DashboardSectionErrorProps = {
  title: string;
  message: string;
};

export function DashboardSectionError({
  title,
  message,
}: DashboardSectionErrorProps) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-red-200 bg-red-50/80 px-4 py-3.5 text-sm dark:border-red-900/60 dark:bg-red-950/35"
    >
      <p className="font-medium text-red-900 dark:text-red-200">{title}</p>
      <p className="mt-1 text-xs leading-relaxed text-red-700 dark:text-red-300">
        {message}
      </p>
    </div>
  );
}
