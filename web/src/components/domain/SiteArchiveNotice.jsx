export default function SiteArchiveNotice({ site }) {
  if (!site.archived) return null;
  return <aside className="mb-4 rounded-xl border border-amber-400 bg-amber-50 p-4 text-sm text-amber-950" aria-label="현장 비활성화 공지">
    <p className="font-bold">비활성 현장</p>
    <p className="mt-1 whitespace-pre-wrap break-words">{site.archiveNotice || '기존 기록만 조회할 수 있습니다.'}</p>
  </aside>;
}
