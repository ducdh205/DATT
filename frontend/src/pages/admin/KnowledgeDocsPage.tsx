import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Alert, Badge, Button, Card, Field, Input, PageTitle, Select, Textarea } from '../../components/ui'
import { apiFetch, errorMessage } from '../../lib/api'
import { PROVINCES, formatDateTime } from '../../lib/format'
import type { KnowledgeDoc, KnowledgeDocType } from '../../lib/types'

const DOC_TYPES: Record<KnowledgeDocType, string> = {
  faq: 'Câu hỏi thường gặp',
  local_guide: 'Cẩm nang du lịch',
  platform_policy: 'Chính sách nền tảng',
}

type DocInput = { title: string; docType: KnowledgeDocType; source: string; content: string; province: string | null }

function DocForm({ doc, busy, onSubmit, onCancel }: { doc?: KnowledgeDoc; busy: boolean; onSubmit: (d: DocInput) => void; onCancel: () => void }) {
  const [f, setF] = useState({
    title: doc?.title ?? '',
    docType: doc?.docType ?? 'faq',
    source: doc?.source ?? 'admin',
    content: doc?.content ?? '',
    province: doc?.province ?? '',
  })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }))
  function submit(e: FormEvent) {
    e.preventDefault()
    onSubmit({ ...f, docType: f.docType as KnowledgeDocType, title: f.title.trim(), content: f.content.trim(), province: f.province || null })
  }
  return (
    <form onSubmit={submit} aria-label={doc ? 'Sửa tài liệu' : 'Thêm tài liệu'} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2">
          <Field label="Tiêu đề">
            <Input required maxLength={512} value={f.title} onChange={set('title')} />
          </Field>
        </div>
        <Field label="Loại">
          <Select value={f.docType} onChange={set('docType')}>
            {Object.entries(DOC_TYPES).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Tỉnh/thành">
          <Select value={f.province} onChange={set('province')}>
            <option value="">(Chung)</option>
            {PROVINCES.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Nguồn">
        <Input required maxLength={2048} value={f.source} onChange={set('source')} />
      </Field>
      <Field label="Nội dung (markdown)">
        <Textarea required rows={10} value={f.content} onChange={set('content')} />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          Lưu
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Hủy
        </Button>
      </div>
    </form>
  )
}

export default function KnowledgeDocsPage() {
  const qc = useQueryClient()
  const [docType, setDocType] = useState('')
  const [editing, setEditing] = useState<KnowledgeDoc | 'new' | null>(null)
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const docs = useQuery({
    queryKey: ['admin', 'knowledge-docs', docType],
    queryFn: () => apiFetch<KnowledgeDoc[]>(`/knowledge-docs?limit=100${docType ? `&docType=${docType}` : ''}`),
  })

  const after = (text: string) => ({
    onSuccess: () => {
      setNotice({ tone: 'success', text })
      setEditing(null)
      qc.invalidateQueries({ queryKey: ['admin', 'knowledge-docs'] })
    },
    onError: (e: unknown) => setNotice({ tone: 'error', text: errorMessage(e) }),
  })
  const save = useMutation({
    mutationFn: ({ doc, input }: { doc?: KnowledgeDoc; input: DocInput }) =>
      doc ? apiFetch(`/knowledge-docs/${doc.id}`, { method: 'PATCH', json: input }) : apiFetch('/knowledge-docs', { method: 'POST', json: input }),
    ...after('Đã lưu tài liệu, trợ lý sẽ cập nhật chỉ mục trong giây lát.'),
  })
  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/knowledge-docs/${id}`, { method: 'DELETE' }),
    ...after('Đã xóa tài liệu.'),
  })
  const reindex = useMutation({
    mutationFn: () => apiFetch('/admin/reindex', { method: 'POST' }),
    onSuccess: () => setNotice({ tone: 'success', text: 'Đã bắt đầu re-index toàn bộ. Việc này chạy nền vài phút.' }),
    onError: (e: unknown) => setNotice({ tone: 'error', text: errorMessage(e) }),
  })

  return (
    <div>
      <PageTitle
        actions={
          <div className="flex gap-2">
            <Select aria-label="Loại tài liệu" value={docType} onChange={(e) => setDocType(e.target.value)} className="w-52">
              <option value="">Tất cả loại</option>
              {Object.entries(DOC_TYPES).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
            <Button variant="secondary" onClick={() => setEditing('new')}>
              Thêm tài liệu
            </Button>
            <Button disabled={reindex.isPending} onClick={() => window.confirm('Re-index toàn bộ dữ liệu cho trợ lý?') && reindex.mutate()}>
              Re-index toàn bộ
            </Button>
          </div>
        }
      >
        Tài liệu tri thức
      </PageTitle>
      {notice && (
        <div className="mb-4">
          <Alert tone={notice.tone}>{notice.text}</Alert>
        </div>
      )}
      {editing === 'new' && (
        <Card className="mb-4">
          <DocForm busy={save.isPending} onCancel={() => setEditing(null)} onSubmit={(input) => save.mutate({ input })} />
        </Card>
      )}
      {docs.isLoading && <p className="text-slate-500">Đang tải...</p>}
      {docs.isError && <Alert>{errorMessage(docs.error)}</Alert>}
      <div className="space-y-3">
        {docs.data?.data.map((d) =>
          editing !== 'new' && editing?.id === d.id ? (
            <Card key={d.id}>
              <DocForm doc={d} busy={save.isPending} onCancel={() => setEditing(null)} onSubmit={(input) => save.mutate({ doc: d, input })} />
            </Card>
          ) : (
            <Card key={d.id} className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{d.title}</span>
                  <Badge tone="sky">{DOC_TYPES[d.docType] ?? d.docType}</Badge>
                  {d.province && <Badge>{d.province}</Badge>}
                </div>
                <p className="line-clamp-2 text-slate-600">{d.content}</p>
                <p className="text-xs text-slate-500">
                  Cập nhật {formatDateTime(d.updatedAt)} · {d.indexedAt ? `đã index ${formatDateTime(d.indexedAt)}` : 'chưa index'}
                </p>
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setEditing(d)}>
                  Sửa
                </Button>
                <Button variant="ghost" disabled={remove.isPending} onClick={() => window.confirm(`Xóa "${d.title}"?`) && remove.mutate(d.id)}>
                  Xóa
                </Button>
              </div>
            </Card>
          ),
        )}
        {docs.data && docs.data.data.length === 0 && <p className="text-slate-600">Chưa có tài liệu nào.</p>}
      </div>
    </div>
  )
}
