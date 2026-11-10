import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { http } from '../api/client';
import { useAction, usePaged } from '../api/hooks';
import type { Notice, NoticeAudience, NoticeCategory, NoticeRequest, Tower } from '../api/types';
import {
  Button, Card, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Pagination, Select, Spinner, StatusBadge, Tabs, Tag, Textarea,
  enumOptions, fieldErrors, useConfirm,
} from '../components/ui';
import { fmtDateTime, humanize } from '../format';
import { Icon } from '../components/icons';

const CATEGORIES: NoticeCategory[] = ['GENERAL', 'MAINTENANCE', 'EVENT', 'FINANCE', 'SAFETY'];
const AUDIENCES: { value: NoticeAudience; label: string }[] = [
  { value: 'RESIDENTS', label: 'All residents' }, { value: 'ALL', label: 'Residents and guards' }, { value: 'GUARDS', label: 'Guards only' }, { value: 'TOWERS', label: 'Selected towers' },
];

export function NoticesPage() {
  const [category, setCategory] = useState<'' | NoticeCategory>('');
  const [editing, setEditing] = useState<Notice | 'new' | null>(null);
  const { query, setPage } = usePaged<Notice>('notices', '/notices', { includeDrafts: true, category: category || undefined }, 10);
  const { confirm, dialog } = useConfirm();
  const publish = useAction((n: Notice) => http.post<Notice>(`/notices/${n.id}/publish`), { invalidate: ['notices'], success: 'Notice published and sent' });
  const remove = useAction((n: Notice) => http.del(`/notices/${n.id}`), { invalidate: ['notices'], success: 'Notice deleted' });

  return (
    <>
      <PageHeader title="Notices" subtitle="Announcements shown in the resident and guard apps." actions={<Button variant="primary" icon="plus" onClick={() => setEditing('new')}>New notice</Button>} />
      <div className="toolbar plain">
        <Tabs value={category} onChange={setCategory} options={[{ value: '', label: 'All' }, ...enumOptions(CATEGORIES).map((o) => ({ ...o, value: o.value as NoticeCategory }))]} />
      </div>
      {query.isLoading ? <Spinner /> : query.error ? <ErrorState error={query.error} /> : !query.data?.content.length ? (
        <Card><EmptyState icon="megaphone" title="No notices yet">Create one to inform residents about maintenance, events or rules.</EmptyState></Card>
      ) : (
        <div className="stack">
          {query.data.content.map((n) => (
            <article key={n.id} className={`card notice ${n.important ? 'important' : ''}`}>
              <div className="card-body">
                <div className="row between wrap gap-s">
                  <div className="tags">
                    <StatusBadge status={n.status} />
                    <Tag>{humanize(n.category)}</Tag>
                    <Tag>{n.audience}</Tag>
                    {n.important && <span className="badge tone-warning"><Icon name="alert" size={12} />Important</span>}
                  </div>
                  <span className="muted small">{n.publishedAt ? `Published ${fmtDateTime(n.publishedAt)}` : `Draft saved ${fmtDateTime(n.updatedAt)}`} · {n.postedBy}</span>
                </div>
                <h2 className="notice-title">{n.title}</h2>
                <p className="notice-body">{n.body}</p>
                <div className="row gap-xs">
                  {n.status === 'DRAFT' && <Button variant="primary" icon="send" loading={publish.isPending && publish.variables?.id === n.id}
                    onClick={async () => (await confirm('Publish notice?', `"${n.title}" will be sent to ${n.audience.toLowerCase()} as a push notification.`, { confirm: 'Publish' })) && publish.mutate(n)}>Publish</Button>}
                  <Button variant="ghost" icon="edit" onClick={() => setEditing(n)}>Edit</Button>
                  <Button variant="ghost" icon="trash" onClick={async () => (await confirm('Delete notice?', `"${n.title}" will be removed from the apps.`, { confirm: 'Delete', danger: true })) && remove.mutate(n)}>Delete</Button>
                </div>
              </div>
            </article>
          ))}
          <Pagination page={query.data} onPage={setPage} />
        </div>
      )}
      {editing && <NoticeModal notice={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {dialog}
    </>
  );
}

function NoticeModal({ notice, onClose }: { notice: Notice | null; onClose: () => void }) {
  const towers = useQuery({ queryKey: ['towers'], queryFn: () => http.get<Tower[]>('/towers') });
  const [form, setForm] = useState<NoticeRequest>({
    title: notice?.title ?? '', body: notice?.body ?? '', category: notice?.category ?? 'GENERAL', important: notice?.important ?? false,
    audience: notice?.audienceType ?? 'RESIDENTS', towerIds: notice?.towerIds ?? [], postedBy: notice?.postedBy ?? 'Society Office',
  });
  const save = useAction((publish: boolean) => notice ? http.put<Notice>(`/notices/${notice.id}`, form) : http.post<Notice>('/notices', { ...form, publish }),
    { invalidate: ['notices'], success: (n) => (n.status === 'PUBLISHED' && !notice ? 'Notice published and sent' : 'Notice saved') });
  const err = fieldErrors(save.error);
  return (
    <Modal title={notice ? 'Edit notice' : 'New notice'} wide onClose={onClose} footer={<>
      <Button onClick={onClose}>Cancel</Button>
      {notice ? <Button variant="primary" loading={save.isPending} onClick={() => save.mutate(false, { onSuccess: onClose })}>Save changes</Button> : <>
        <Button loading={save.isPending && save.variables === false} onClick={() => save.mutate(false, { onSuccess: onClose })}>Save draft</Button>
        <Button variant="primary" icon="send" loading={save.isPending && save.variables === true} onClick={() => save.mutate(true, { onSuccess: onClose })}>Publish now</Button>
      </>}
    </>}>
      <div className="stack">
        <Field label="Title" error={err.title}><Input value={form.title} maxLength={150} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
        <Field label="Message" error={err.body}><Textarea rows={6} maxLength={5000} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></Field>
        <div className="form-grid">
          <Field label="Category"><Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as NoticeCategory })} options={enumOptions(CATEGORIES)} /></Field>
          <Field label="Audience"><Select value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value as NoticeAudience })} options={AUDIENCES} /></Field>
          <Field label="Posted by"><Input value={form.postedBy} maxLength={80} onChange={(e) => setForm({ ...form, postedBy: e.target.value })} /></Field>
        </div>
        {form.audience === 'TOWERS' && (
          <fieldset className="checks">
            <legend className="field-label">Towers</legend>
            {(towers.data ?? []).map((t) => (
              <label key={t.id} className="check">
                <input type="checkbox" checked={form.towerIds?.includes(t.id)} onChange={(e) => setForm({ ...form, towerIds: e.target.checked ? [...(form.towerIds ?? []), t.id] : form.towerIds?.filter((x) => x !== t.id) })} />
                {t.name}
              </label>
            ))}
          </fieldset>
        )}
        <label className="check"><input type="checkbox" checked={form.important} onChange={(e) => setForm({ ...form, important: e.target.checked })} /> Mark as important (pinned and highlighted in the app)</label>
      </div>
    </Modal>
  );
}
