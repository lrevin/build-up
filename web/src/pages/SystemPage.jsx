import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import http from '../api/axiosInstance';
import { useAuth } from '../contexts/AuthContext';
import useDocumentTitle from '../hooks/useDocumentTitle';

const labels = { overview: '운영 현황', sites: '현장 관리', users: '사용자 관리' };
const roles = { worker: '작업자', admin: '현장 관리자', hq: '본사 매니저', system: '시스템 관리자' };
const choices = { archiveHq: '본사 매니저', archiveOwner: '현장 관리자', archiveWorkers: '현장 작업자' };
const get = (path, params) => http.get('/system' + path, { params }).then(({ data }) => data);
const dayKey = (date) => date.toISOString().slice(0, 10);
const day = (y, m, d) => new Date(Date.UTC(y, m, d));
const firstReportDate = day(2026, 9, 1);
const today = () => new Date(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date()) + 'T00:00:00Z');
const dateLabel = (value) => value ? new Date(value).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' }) : '—';
const surface = 'rounded-xl border border-line bg-white p-5';
const button = 'rounded-lg border border-line bg-white px-3 py-2 text-sm hover:bg-canvas disabled:opacity-50';
const manage = button + ' border-red-500 text-red-700';
const primary = 'rounded-lg bg-ink-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50';

function range(period, offset) {
  const now = today();
  const y = now.getUTCFullYear(), m = now.getUTCMonth(), d = now.getUTCDate();
  if (period === 'year') return [day(y + offset, 0, 1), day(y + offset + 1, 0, 1)];
  if (period === 'month') return [day(y, m + offset, 1), day(y, m + offset + 1, 1)];
  const monday = d - (now.getUTCDay() + 6) % 7 + offset * 7;
  return [day(y, m, monday), day(y, m, monday + 7)];
}

const formatSize = (bytes) => new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 1 }).format(bytes / 1_000_000) + ' MB';

function ActivityTrend({ title, endpoint, photos = false }) {
  const [metric, setMetric] = useState('count');
  const format = (point) => metric === 'bytes' ? formatSize(point.bytes) : point.count + (photos ? '장' : '건');
  const [period, setPeriod] = useState('year');
  const [offset, setOffset] = useState(0);
  const [active, setActive] = useState(null);
  const [periodStart, end] = range(period, offset);
  const start = new Date(Math.max(periodStart.getTime(), firstReportDate.getTime()));
  const canGoBack = range(period, offset - 1)[1] > firstReportDate;
  const query = useQuery({
    queryKey: ['system', endpoint, dayKey(start), dayKey(end)],
    queryFn: () => get(endpoint, { start: dayKey(start), end: dayKey(end) }),
  });
  const groups = new Map();
  for (const row of query.data ?? []) {
    if (row.date > dayKey(today())) break;
    const key = period === 'year' ? row.date.slice(0, 7) : row.date;
    const total = groups.get(key) ?? { count: 0, bytes: 0 };
    groups.set(key, { count: total.count + row.count, bytes: total.bytes + (row.bytes ?? 0) });
  }
  const points = [...groups].map(([key, totals]) => ({
    ...totals,
    label: period === 'year' ? Number(key.slice(5, 7)) + '월' : key.slice(5).replace('-', '/'),
  }));
  const maximum = Math.max(1, ...points.map((point) => point[metric]));
  const slots = period === 'year' ? 12 : Math.round((end - start) / 86400000);
  const firstMonth = start.getUTCMonth();
  const x = (i) => 12 + 576 * i / (slots - 1);
  const axisLabel = (index) => period === 'year' ? (index + 1) + '월'
    : dayKey(new Date(start.getTime() + index * 86400000)).slice(5).replace('-', '/');
  const ticks = slots <= 12 ? Array.from({ length: slots }, (_, i) => i).filter((i) => period !== 'year' || i >= firstMonth)
    : [0, 6, 13, 20, slots - 1];
  const y = (count) => 130 - count * 110 / maximum;
  return <section className={surface}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-bold">{title}</h2>
      <div className="flex gap-2">{Object.entries({ week: '7일', month: '1개월', year: '1년' }).map(([key, label]) =>
        <button key={key} aria-pressed={key === period} className={button + (key === period ? ' !border-brand !bg-brand-soft' : '')}
          onClick={() => { setPeriod(key); setOffset(0); setActive(null); }}>{label}</button>)}</div>
    </div>
    <div className="my-4 flex items-center justify-between gap-2">
      <button className={button} aria-label="이전 기간" disabled={!canGoBack} onClick={() => { setOffset(offset - 1); setActive(null); }}>‹</button>
      <span>{dayKey(start)} ~ {dayKey(new Date(end.getTime() - 86400000))}</span>
      <button className={button} aria-label="다음 기간" disabled={offset === 0} onClick={() => { setOffset(offset + 1); setActive(null); }}>›</button>
    </div>
    {photos && <div className="mb-3 flex gap-2" role="group" aria-label="사진 지표">
      {Object.entries({ count: '사진 수', bytes: '용량' }).map(([key, label]) =>
        <button key={key} aria-pressed={metric === key} className={button + (metric === key ? ' !border-brand !bg-brand-soft' : '')}
          onClick={() => { setMetric(key); setActive(null); }}>{label}</button>)}
    </div>}
    {query.isPending ? <p>불러오는 중…</p> : query.isError ? <p role="alert">{query.error.message}</p> : <>
      <p className="font-semibold">기간 합계 {points.reduce((total, point) => total + point.count, 0)}{photos ? '장 · ' + formatSize(points.reduce((total, point) => total + point.bytes, 0)) : '건'}</p>
      <div className="relative mt-3 flex h-36 border-b border-line">
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 600 144" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 20H600 M0 75H600 M0 130H600" stroke="#e5e7eb" fill="none" />
          <polyline points={points.map((point, i) => x(i + (period === 'year' ? firstMonth : 0)) + ',' + y(point[metric])).join(' ')} stroke="#a46e00" strokeWidth="2" vectorEffect="non-scaling-stroke" fill="none" />
        </svg>
        {points.map((point, i) => <button key={point.label} type="button" className="absolute inset-y-0 -translate-x-1/2" style={{ left: x(i + (period === 'year' ? firstMonth : 0)) / 6 + '%', width: 90 / slots + '%' }}
          aria-label={point.label + ' · ' + format(point)} onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)}
          onFocus={() => setActive(i)} onBlur={() => setActive(null)} onClick={() => setActive(i)}>
          <span className="absolute left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#a46e00]" style={{ top: y(point[metric]) / 1.44 + '%' }} />
        </button>)}
        {active != null && points[active] && <span role="tooltip" className="pointer-events-none absolute top-0 -translate-x-1/2 whitespace-nowrap rounded bg-ink-900 px-2 py-1 text-xs text-white"
          style={{ left: Math.max(10, Math.min(90, x(active + (period === 'year' ? firstMonth : 0)) / 6)) + '%' }}>{points[active].label} · {format(points[active])}</span>}
      </div>
      <div className="relative mt-1 h-5 text-xs text-gray-500">{ticks.map((i) =>
        <span key={i} className={'absolute whitespace-nowrap ' + (i === 0 ? '' : i === slots - 1 ? '-translate-x-full' : '-translate-x-1/2') + (period === 'year' && i % 2 === 1 && i !== 11 ? ' hidden sm:inline' : '')}
          style={{ left: x(i) / 6 + '%' }}>{axisLabel(i)}</span>)}</div>
    </>}
  </section>;
}

function Detail({ items }) {
  return <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">{items.map(([label, value]) =>
    <div key={label} className="contents"><dt className="text-gray-500">{label}</dt><dd className="break-words">{value ?? '—'}</dd></div>)}</dl>;
}

function ManagerDialog({ selection, page, onClose }) {
  const { item, manage: editing } = selection;
  const isSite = page === 'sites';
  const [access, setAccess] = useState(() => Object.fromEntries(Object.keys(choices).map((key) => [key, item[key]])));
  const [confirm, setConfirm] = useState(null);
  const [archiveNotice, setArchiveNotice] = useState(item.archiveNotice ?? '');
  const noticeMissing = !archiveNotice.trim();
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: (value) => isSite ? http.patch('/system/sites/' + item.id + '/archive', { ...access, archived: value, archiveNotice: value ? archiveNotice.trim() : null })
      : http.patch('/system/users/' + item.id, { disabled: value }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['system'] }); onClose('변경사항을 저장했습니다.'); },
  });
  const items = isSite ? [['주소', item.address], ['담당 관리자', item.ownerName], ['본사', item.hqName], ['참여자', item.memberCount + '명'],
    ['진행률', item.overallProgress + '%'], ['보고', item.reportCount + '건'], ['마지막 보고', dateLabel(item.lastReportedAt)],
    ['상태', item.archived ? '비활성 현장' : '활성'],
    ...(item.archived && !editing ? [['기록 열람 역할', Object.keys(choices).filter((key) => item[key]).map((key) => choices[key]).join(' · ') || '선택 없음']] : [])]
    : [['이메일', item.email], ['역할', roles[item.role] ?? item.role], ['소속', item.company], ['가입일', dateLabel(item.createdAt)], ['상태', item.disabled ? '사용 중지' : '사용 중']];
  return <dialog ref={(element) => { if (element && !element.open) element.showModal(); }} onCancel={(event) => { event.preventDefault(); if (!mutation.isPending) onClose(); }}
    className="m-auto w-[min(92vw,440px)] rounded-xl border border-line bg-white p-6 text-ink-900 backdrop:bg-black/40">
    <h2 className="mb-4 text-lg font-bold">{editing ? labels[page] + ' · ' : ''}{item.name}</h2>
    <Detail items={items} />
    {isSite && editing && <fieldset className="mt-4">
      <p className="mb-2 text-sm text-gray-600">비활성화하면 기존 기록을 보관하고 보고·자재 처리를 중지합니다.</p>
      <div className="mb-2 text-sm font-bold">비활성 시 기록 열람</div>
      <div className="flex flex-wrap gap-2">{Object.entries(choices).map(([key, label]) =>
        <button key={key} className={'rounded-full border px-3 py-1.5 text-sm ' + (access[key] ? 'border-green-400 bg-green-50 text-green-800' : 'border-line bg-canvas text-gray-600')}
          aria-pressed={Boolean(access[key])} onClick={() => setAccess({ ...access, [key]: !access[key] })}>{label}</button>)}</div>
      <label className="mt-4 block text-sm font-bold">비활성화 공지 내용
        <textarea required maxLength={1000} rows={3} className="mt-2 block w-full rounded-lg border border-line p-2 font-normal"
          value={archiveNotice} onChange={(event) => setArchiveNotice(event.target.value)} placeholder="현장을 열람하는 사용자에게 표시할 공지" />
      </label>
    </fieldset>}
    {confirm && <p className="mt-4 text-sm" role="status">{confirm.label}하시겠습니까?</p>}
    {mutation.isError && <p className="mt-3 text-sm text-red-700" role="alert">{mutation.error.message}</p>}
    <div className="mt-5 flex flex-wrap justify-end gap-2">
      <button className={button} disabled={mutation.isPending} onClick={() => onClose()}>닫기</button>
      {confirm ? <button className={primary} disabled={mutation.isPending || (isSite && confirm.value && noticeMissing)} onClick={() => mutation.mutate(confirm.value)}>확인</button>
        : editing && (isSite ? <>
          {item.archived && <button className={button} onClick={() => setConfirm({ label: '현장 활성화', value: false })}>현장 활성화</button>}
          <button className={primary} disabled={noticeMissing} onClick={() => setConfirm({ label: item.archived ? '접근 권한 저장' : '현장 비활성화', value: true })}>{item.archived ? '접근 권한 저장' : '현장 비활성화'}</button>
        </> : item.role !== 'system' && <button className={primary} onClick={() => setConfirm({ label: item.disabled ? '사용 재개' : '사용 중지', value: !item.disabled })}>{item.disabled ? '사용 재개' : '사용 중지'}</button>)}
    </div>
  </dialog>;
}

export default function SystemPage() {
  const { user, logout } = useAuth();
  useDocumentTitle('시스템 관리자');
  const [page, setPage] = useState('overview');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [selection, setSelection] = useState(null);
  const [notice, setNotice] = useState('');
  const path = page === 'overview' ? 'stats' : page;
  const keyword = search.trim().toLowerCase();
  const serverSearch = page === 'users' ? keyword : '';
  const query = useQuery({ queryKey: ['system', path, serverSearch],
    queryFn: () => get('/' + path, serverSearch ? { q: serverSearch } : undefined) });
  const stats = page === 'overview' && query.data;
  const rows = page === 'overview' ? [] : (query.data ?? []).filter((item) => page === 'sites'
    ? [item.name, item.address, item.ownerName, item.hqName].some((value) => value?.toLowerCase().includes(keyword))
    : (!role || item.role === role) && (!status || item.disabled === (status === 'disabled')));
  const metrics = stats ? [['전체 사용자', Object.values(stats.usersByRole).reduce((total, value) => total + value, 0)],
    ['등록 현장', stats.sites], ['연결 본사', stats.companies], ['누적 보고', stats.reports], ['최근 7일 보고', stats.reportsLast7Days]] : [];
  return <div className="min-h-screen bg-canvas text-ink-900 md:grid md:grid-cols-[210px_1fr]">
    <aside className="flex flex-col gap-5 bg-ink-900 p-5 text-white">
      <div className="flex items-center gap-3"><span className="rounded-lg bg-brand px-2 py-1 font-extrabold text-ink-950">BU</span>
        <div><strong>BuildUp</strong><p className="text-xs text-gray-300">시스템 관리자</p></div></div>
      <nav aria-label="관리 메뉴" className="flex flex-wrap gap-2 md:flex-col">
        {Object.entries(labels).map(([key, label]) => <button key={key} aria-current={page === key ? 'page' : undefined}
          className={'rounded-lg px-3 py-2 text-left text-sm ' + (page === key ? 'bg-brand font-bold text-ink-950' : 'text-gray-200 hover:bg-ink-800')}
          onClick={() => { setPage(key); setSearch(''); setRole(''); setStatus(''); setNotice(''); }}>{label}</button>)}
      </nav>
      <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-ink-700 pt-4 text-sm"><span>{user?.name}</span><button onClick={logout}>로그아웃</button></div>
    </aside>
    <main className="min-w-0">
      <header className="border-b border-line bg-white px-6 py-4 text-sm text-gray-500">BuildUp / 시스템 관리</header>
      <div className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
        <h1 className="text-2xl font-extrabold">{labels[page]}</h1>
        {notice && <p className="text-green-800" role="status">{notice}</p>}
        {page !== 'overview' && <div className="flex flex-wrap gap-2">
          <input type="search" aria-label="검색" className={button + ' min-w-48 flex-1 text-left'} value={search}
            placeholder={page === 'sites' ? '현장명, 주소, 관리자 검색' : '이름, 이메일, 소속 검색'} onChange={(event) => setSearch(event.target.value)} />
          {page === 'users' && <>
            <select aria-label="계정 상태" className={button} value={status} onChange={(event) => setStatus(event.target.value)}><option value="">모든 상태</option><option value="active">사용 중</option><option value="disabled">사용 중지</option></select>
            <select aria-label="역할" className={button} value={role} onChange={(event) => setRole(event.target.value)}><option value="">모든 역할</option>{['worker', 'admin', 'hq'].map((key) => <option key={key} value={key}>{roles[key]}</option>)}</select>
          </>}
        </div>}
        {query.isPending ? <p>불러오는 중…</p> : query.isError ? <p role="alert" className="text-red-700">{query.error.message}</p> : page === 'overview' ? <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{metrics.map(([label, value]) => <div key={label} className={surface}>
            <p className="text-sm text-gray-600">{label}</p><strong className="text-2xl tabular">{value.toLocaleString('ko-KR')}</strong></div>)}</div>
          <ActivityTrend title="보고 건수 추이" endpoint="/report-activity" />
          <ActivityTrend title="자재 요청 추이" endpoint="/material-activity" />
          <ActivityTrend title="사진 업로드 추이" endpoint="/photo-activity" photos />
        </> : <section className={surface}>
          <h2 className="mb-2 font-bold">{rows.length}{page === 'sites' ? '곳' : '명'}</h2>
          {!rows.length && <p className="text-sm text-gray-500">검색 조건에 맞는 결과가 없습니다.</p>}
          {rows.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3">
            <div className="min-w-0"><strong>{item.name}</strong><p className="break-all text-sm text-gray-500">{page === 'sites' ? [item.ownerName, item.hqName].filter(Boolean).join(' · ') : item.email}</p></div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {page === 'sites' ? <span>{item.overallProgress}% · 보고 {item.reportCount}건</span> : <span>{roles[item.role] ?? item.role}</span>}
              {(item.archived || page === 'users') && <span className={'rounded-full px-2 py-1 ' + (item.archived || item.disabled ? 'bg-bad-soft text-bad' : 'bg-ok-soft text-ok')}>{item.archived ? '비활성 현장' : item.disabled ? '사용 중지' : '사용 중'}</span>}
              <button className={button} onClick={() => setSelection({ item, manage: false })}>{page === 'sites' ? '현장 상세' : '계정 상세'}</button>
              <button className={manage} disabled={item.role === 'system'} onClick={() => setSelection({ item, manage: true })}>{page === 'sites' ? '현장 관리' : '계정 관리'}</button>
            </div>
          </div>)}
        </section>}
      </div>
    </main>
    {selection && <ManagerDialog selection={selection} page={page} onClose={(message) => { setSelection(null); if (message) setNotice(message); }} />}
  </div>;
}
