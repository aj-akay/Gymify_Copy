import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';

const inquiryStatusLabels = {
  pending: 'New inquiry',
  under_review: 'Under review',
  onboarding_invited: 'Form sent',
  details_received: 'Details received',
  profile_setup: 'Profile setup',
  published: 'Published',
  declined: 'Returned',
  closed: 'Closed',
};
const activeInquiryStatuses = new Set([
  'pending', 'under_review', 'onboarding_invited', 'details_received', 'profile_setup',
]);
const queueLabels = {
  trainer: 'Coach profile',
  inquiry: 'Gym inquiry',
  plan: 'Plan payment',
};
const statusLabels = {
  pending: 'Pending',
  under_review: 'Under review',
  onboarding_invited: 'Form sent',
  details_received: 'Details received',
  profile_setup: 'Profile setup',
  published: 'Published',
};

function buildQueueRows(trainers, inquiries, planRequests) {
  const coachRows = trainers
    .filter((trainer) => trainer.verification_status === 'pending')
    .map((trainer) => ({
      id: trainer.user_id,
      key: `trainer:${trainer.user_id}`,
      title: trainer.display_name || 'Coach profile',
      subtitle: 'Coach profile approval',
      queue: queueLabels.trainer,
      queueKey: 'trainer',
      submittedBy: trainer.display_name || 'Coach',
      date: trainer.updated_at || '',
      status: 'Pending approval',
      statusKey: 'pending',
      searchText: [trainer.bio, ...(trainer.specialties || []), ...(trainer.service_areas || [])].join(' '),
      section: 'trainers',
    }));
  const inquiryRows = inquiries
    .filter((inquiry) => activeInquiryStatuses.has(inquiry.status))
    .map((inquiry) => ({
      id: inquiry.id,
      key: `inquiry:${inquiry.id}`,
      title: inquiry.gym_name || 'Gym partnership inquiry',
      subtitle: 'Gym partnership inquiry',
      queue: queueLabels.inquiry,
      queueKey: 'inquiry',
      submittedBy: inquiry.contact_name || inquiry.email || 'Contact unavailable',
      date: inquiry.created_at || '',
      status: inquiryStatusLabels[inquiry.status] || inquiry.status,
      statusKey: inquiry.status,
      searchText: [inquiry.contact_name, inquiry.email, inquiry.phone, inquiry.location, inquiry.message].filter(Boolean).join(' '),
      section: 'inquiries',
    }));
  const paymentRows = planRequests
    .filter((request) => request.status === 'pending')
    .map((request) => ({
      id: request.id,
      key: `plan:${request.id}`,
      title: request.display_name || 'Business account',
      subtitle: `${request.tier || 'Business'} plan payment · ₱${Number(request.amount || 0).toLocaleString('en-PH')}`,
      queue: queueLabels.plan,
      queueKey: 'plan',
      submittedBy: request.display_name || request.email || 'Business account',
      date: request.submitted_at || '',
      status: 'Pending verification',
      statusKey: 'pending',
      searchText: [request.email, request.payment_reference, request.tier].filter(Boolean).join(' '),
      section: 'plans',
    }));

  return [...coachRows, ...inquiryRows, ...paymentRows];
}

function formatQueueDate(value) {
  if (!value || !Number.isFinite(Date.parse(value))) return '—';
  return new Date(value).toLocaleDateString('en-PH', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

export default function AdminReviewQueue({ trainers, inquiries, planRequests, loading, onOpenQueue }) {
  const [query, setQuery] = useState('');
  const [queueFilter, setQueueFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sort, setSort] = useState({ field: 'date', direction: 'desc' });
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const rows = useMemo(
    () => buildQueueRows(trainers, inquiries, planRequests),
    [trainers, inquiries, planRequests],
  );
  const statusOptions = useMemo(
    () => [...new Set(rows.map((row) => row.statusKey))]
      .map((key) => ({ key, label: statusLabels[key] || key }))
      .sort((left, right) => left.label.localeCompare(right.label)),
    [rows],
  );
  const filteredRows = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    return rows.filter((row) => {
      if (queueFilter && row.queueKey !== queueFilter) return false;
      if (statusFilter && row.statusKey !== statusFilter) return false;
      if (!search) return true;
      return [row.id, row.title, row.subtitle, row.queue, row.submittedBy, row.status, row.searchText]
        .join(' ')
        .toLocaleLowerCase()
        .includes(search);
    }).sort((left, right) => {
      const direction = sort.direction === 'asc' ? 1 : -1;
      if (sort.field === 'date') {
        const leftDate = Date.parse(left.date);
        const rightDate = Date.parse(right.date);
        if (!Number.isFinite(leftDate)) return Number.isFinite(rightDate) ? 1 : 0;
        if (!Number.isFinite(rightDate)) return -1;
        return (leftDate - rightDate) * direction;
      }
      return String(left[sort.field]).localeCompare(String(right[sort.field]), undefined, {
        numeric: true,
        sensitivity: 'base',
      }) * direction;
    });
  }, [query, queueFilter, rows, sort, statusFilter]);
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const visibleRows = filteredRows.slice(page * pageSize, (page + 1) * pageSize);
  const firstResult = filteredRows.length ? page * pageSize + 1 : 0;
  const lastResult = Math.min((page + 1) * pageSize, filteredRows.length);
  const filtersActive = Boolean(query || queueFilter || statusFilter);

  useEffect(() => setPage(0), [pageSize, query, queueFilter, statusFilter]);

  function changeSort(field) {
    setSort((current) => ({
      field,
      direction: current.field === field && current.direction === 'asc' ? 'desc' : 'asc',
    }));
  }

  function clearFilters() {
    setQuery('');
    setQueueFilter('');
    setStatusFilter('');
  }

  function renderSortButton(field, label) {
    const active = sort.field === field;
    const SortIcon = !active ? ArrowUpDown : sort.direction === 'asc' ? ArrowUp : ArrowDown;
    return <button type="button" className="admin-queue-sort" aria-label={`Sort by ${label}`} aria-pressed={active} onClick={() => changeSort(field)}>
      <span>{label}</span><SortIcon size={13} aria-hidden="true" />
    </button>;
  }

  return <section className="admin-review-queue" aria-labelledby="admin-queue-title">
    <header className="admin-queue-heading">
      <div>
        <h2 id="admin-queue-title">Review Queue</h2>
        <p>Requests that need attention across coach profiles, gym partnerships, and plan payments.</p>
      </div>
      <span className="admin-queue-total"><strong>{rows.length}</strong> open items</span>
    </header>

    <div className="admin-queue-toolbar" aria-label="Filter review queue">
      <label className="admin-queue-search">
        <Search size={16} aria-hidden="true" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search title, area, submitter, or ID" aria-label="Search review queue" />
      </label>
      <select value={queueFilter} onChange={(event) => setQueueFilter(event.target.value)} aria-label="Filter by queue">
        <option value="">All queues</option>
        {Object.entries(queueLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
      </select>
      <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by status">
        <option value="">All statuses</option>
        {statusOptions.map((option) => <option value={option.key} key={option.key}>{option.label}</option>)}
      </select>
      {filtersActive && <button type="button" className="admin-queue-clear" onClick={clearFilters}><X size={14} aria-hidden="true" />Clear filters</button>}
    </div>

    <div className="admin-queue-table-frame">
      <div className="admin-queue-table-scroll" aria-busy={loading}>
        <table className="admin-queue-table">
          <thead>
            <tr>
              <th scope="col" className="admin-queue-id-column">{renderSortButton('id', '# / ID')}</th>
              <th scope="col" className="admin-queue-item-column">{renderSortButton('title', 'Submission')}</th>
              <th scope="col">{renderSortButton('queue', 'Queue')}</th>
              <th scope="col">{renderSortButton('submittedBy', 'Submitted by')}</th>
              <th scope="col">{renderSortButton('date', 'Submitted / updated')}</th>
              <th scope="col">{renderSortButton('status', 'Status')}</th>
              <th scope="col" className="admin-queue-action-column">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? Array.from({ length: 7 }, (_, index) => <tr className="admin-queue-skeleton" key={`skeleton-${index}`}>
              {Array.from({ length: 7 }, (_, cell) => <td key={cell}><span /></td>)}
            </tr>) : visibleRows.length ? visibleRows.map((row, index) => <tr key={row.key}>
              <td className="admin-queue-id-cell">
                <span>{String(page * pageSize + index + 1).padStart(2, '0')}</span>
                <code>{row.id.slice(0, 8)}</code>
              </td>
              <td className="admin-queue-item-cell"><strong>{row.title}</strong><small>{row.subtitle}</small></td>
              <td className="admin-queue-type-cell"><span className={`admin-queue-type type-${row.queueKey}`}>{row.queue}</span></td>
              <td>{row.submittedBy}</td>
              <td className="admin-queue-date">{formatQueueDate(row.date)}</td>
              <td><span className={`admin-queue-status status-${row.statusKey}`}>{row.status}</span></td>
              <td className="admin-queue-action-cell">
                <button type="button" onClick={() => onOpenQueue(row.section)}>Review</button>
              </td>
            </tr>) : <tr className="admin-queue-empty"><td colSpan={7}>
              <strong>{rows.length ? 'No matching requests' : 'You’re all caught up'}</strong>
              <span>{rows.length ? 'Try another search or filter.' : 'New submissions will appear here when they need review.'}</span>
            </td></tr>}
          </tbody>
        </table>
      </div>
      <footer className="admin-queue-footer">
        <span>Showing {firstResult}–{lastResult} of {filteredRows.length} items · {filteredRows.filter((row) => row.statusKey === 'pending').length} pending</span>
        <div>
          <label>Rows
            <select value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))} aria-label="Rows per page">
              <option value={25}>25</option><option value={50}>50</option><option value={100}>100</option>
            </select>
          </label>
          <button type="button" onClick={() => setPage((current) => Math.max(0, current - 1))} disabled={page === 0} aria-label="Previous page"><ChevronLeft size={16} aria-hidden="true" /></button>
          <span>{page + 1} / {pageCount}</span>
          <button type="button" onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))} disabled={page >= pageCount - 1} aria-label="Next page"><ChevronRight size={16} aria-hidden="true" /></button>
        </div>
      </footer>
    </div>
  </section>;
}
