'use client';

interface LoadMoreBarProps {
  shownCount: number;
  loadedCount: number;
  pageLimit: number;
  onLoadMore: () => void;
  label?: string;
}

export default function LoadMoreBar({
  shownCount,
  loadedCount,
  pageLimit,
  onLoadMore,
  label = 'records',
}: LoadMoreBarProps) {
  const hasMore = loadedCount >= pageLimit;
  if (shownCount === 0 && !hasMore) return null;

  return (
    <div className="px-4 py-3 border-t border-gray-800 flex flex-wrap items-center justify-between gap-3 text-xs text-gray-500">
      <span>
        Showing {shownCount} of {loadedCount} loaded {label}
      </span>
      {hasMore && (
        <button
          type="button"
          onClick={onLoadMore}
          className="px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 font-medium transition-colors"
        >
          Load More (+50)
        </button>
      )}
    </div>
  );
}
