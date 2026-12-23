export function CmsLegalBody({
  content,
  version,
  lastUpdated,
}: {
  content: string;
  version?: string;
  lastUpdated?: string;
}) {
  const blocks = content
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  return (
    <div className="space-y-5">
      {(version || lastUpdated) && (
        <div className="inline-flex flex-wrap items-center gap-2 rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2 text-xs font-semibold text-blue-800">
          <span>Published via Admin CMS</span>
          {version && <span>· v{version}</span>}
          {lastUpdated && <span>· Updated {lastUpdated}</span>}
        </div>
      )}
      <div className="prose prose-gray max-w-none space-y-4 text-sm leading-relaxed text-gray-700">
        {blocks.map((block, idx) => {
          const isHeading =
            block.length < 90 &&
            (/^\d+\.\s+[A-Z]/.test(block) || /^[A-Z0-9\s—\-:&()]{4,}$/.test(block));
          if (isHeading) {
            return (
              <h2 key={idx} className="text-lg sm:text-xl font-bold text-gray-900 pt-2">
                {block}
              </h2>
            );
          }
          return (
            <p key={idx} className="whitespace-pre-line">
              {block}
            </p>
          );
        })}
      </div>
    </div>
  );
}
