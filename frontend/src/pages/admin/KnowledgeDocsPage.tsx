import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Pager, RowAction } from '../../components/admin/shared'
import DocForm, { DocTypeOptions, type DocInput } from '../../components/DocForm'
import { Badge, Button, Card, Input, PageAlert, PageTitle, QueryStatus, Select } from '../../components/ui'
import { apiFetch, errorMessage } from '../../lib/api'
import { DOC_TYPE_LABELS, formatDateTime } from '../../lib/format'
import type { KnowledgeDoc } from '../../lib/types'

/** Plain-text preview: markdown headings, emphasis and list marks stripped. */
const preview = (md: string) => md.replace(/[#*_>`|]+/g, ' ').replace(/(^|\s)-{1,3}(?=\s)/g, ' ').replace(/\s+/g, ' ').trim()

function DocRow({ doc, deleting, onEdit, onDelete }: { doc: KnowledgeDoc; deleting: boolean; onEdit: () => void; onDelete: () => void }) {
  return (
    <Card className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1 space-y-1 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{doc.title}</span>
          <Badge tone="sky">{DOC_TYPE_LABELS[doc.docType] ?? doc.docType}</Badge>
          {doc.province && <Badge>{doc.province}</Badge>}
        </div>
        <p className="line-clamp-2 text-muted">{preview(doc.content)}</p>
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <span className={`size-1.5 rounded-full ${doc.indexedAt ? 'bg-emerald-500' : 'bg-amber-500'}`} aria-hidden />
          {doc.indexedAt ? 'Đã index' : 'Chưa index'} · sửa {formatDateTime(doc.updatedAt)}
        </p>
      </div>
      <div className="flex gap-2">
        <RowAction onClick={onEdit}>Sửa</RowAction>
        <RowAction danger disabled={deleting} onClick={onDelete}>
          Xóa
        </RowAction>
      </div>
    </Card>
  )
}

export default function KnowledgeDocsPage() {
  const qc = useQueryClient()
  const [docType, setDocType] = useState('')
  const [editing, setEditing] = useState<number | 'new' | null>(null) // a doc id, the "new doc" form, or nothing
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const params = new URLSearchParams({ page: String(page), limit: '20' })
  if (docType) params.set('docType', docType)
  if (q.trim()) params.set('q', q.trim())
  const docs = useQuery({
    queryKey: ['admin', 'knowledge-docs', params.toString()],
    queryFn: () => apiFetch<KnowledgeDoc[]>(`/knowledge-docs?${params}`),
    placeholderData: keepPreviousData,
  })

  const showError = (e: unknown) => setNotice({ tone: 'error', text: errorMessage(e) })
  const after = (text: string) => ({
    onSuccess: () => {
      setNotice({ tone: 'success', text })
      setEditing(null)
      qc.invalidateQueries({ queryKey: ['admin', 'knowledge-docs'] })
    },
    onError: showError,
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
    onError: showError,
  })

  return (
    <div>
      <PageTitle
        actions={
          <div className="flex flex-wrap gap-2 [&>button]:whitespace-nowrap">
            <Button onClick={() => setEditing('new')}>+ Thêm tài liệu</Button>
            <Button variant="secondary" disabled={reindex.isPending} onClick={() => window.confirm('Re-index toàn bộ dữ liệu cho trợ lý?') && reindex.mutate()}>
              {reindex.isPending ? 'Đang gửi…' : 'Re-index'}
            </Button>
          </div>
        }
      >
        Tài liệu AI
      </PageTitle>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Input
          type="search"
          aria-label="Tìm tài liệu"
          placeholder="Tìm tiêu đề hoặc nội dung"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setPage(1)
          }}
        />
        <Select
          aria-label="Loại tài liệu"
          value={docType}
          onChange={(e) => {
            setDocType(e.target.value)
            setPage(1)
          }}
        >
          <option value="">Mọi loại</option>
          <DocTypeOptions />
        </Select>
      </div>
      {notice && <PageAlert tone={notice.tone}>{notice.text}</PageAlert>}
      {editing === 'new' && (
        <Card className="mb-4">
          <DocForm busy={save.isPending} onCancel={() => setEditing(null)} onSubmit={(input) => save.mutate({ input })} />
        </Card>
      )}
      <QueryStatus query={docs} />
      <div className="space-y-3">
        {docs.data?.data.map((d) =>
          editing === d.id ? (
            <Card key={d.id}>
              <DocForm doc={d} busy={save.isPending} onCancel={() => setEditing(null)} onSubmit={(input) => save.mutate({ doc: d, input })} />
            </Card>
          ) : (
            <DocRow
              key={d.id}
              doc={d}
              deleting={remove.isPending}
              onEdit={() => setEditing(d.id)}
              onDelete={() => window.confirm(`Xóa "${d.title}"? Trợ lý sẽ không dùng tài liệu này nữa.`) && remove.mutate(d.id)}
            />
          ),
        )}
        {docs.data && docs.data.data.length === 0 && <Card className="py-10 text-center text-muted">Không có tài liệu nào phù hợp.</Card>}
      </div>
      <Pager meta={docs.data?.meta} page={page} onPage={setPage} />
    </div>
  )
}
