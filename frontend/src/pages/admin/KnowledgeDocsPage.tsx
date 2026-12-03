import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import DocForm, { DocTypeOptions, type DocInput } from '../../components/DocForm'
import { Badge, Button, Card, PageAlert, PageTitle, QueryStatus, Select } from '../../components/ui'
import { apiFetch, errorMessage } from '../../lib/api'
import { DOC_TYPE_LABELS, formatDateTime } from '../../lib/format'
import type { KnowledgeDoc } from '../../lib/types'

function DocRow({ doc, deleting, onEdit, onDelete }: { doc: KnowledgeDoc; deleting: boolean; onEdit: () => void; onDelete: () => void }) {
  return (
    <Card className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1 space-y-1 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{doc.title}</span>
          <Badge tone="sky">{DOC_TYPE_LABELS[doc.docType] ?? doc.docType}</Badge>
          {doc.province && <Badge>{doc.province}</Badge>}
        </div>
        <p className="line-clamp-2 text-slate-600">{doc.content}</p>
        <p className="text-xs text-slate-500">
          Cập nhật {formatDateTime(doc.updatedAt)} · {doc.indexedAt ? `đã index ${formatDateTime(doc.indexedAt)}` : 'chưa index'}
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="ghost" onClick={onEdit}>
          Sửa
        </Button>
        <Button variant="ghost" disabled={deleting} onClick={onDelete}>
          Xóa
        </Button>
      </div>
    </Card>
  )
}

export default function KnowledgeDocsPage() {
  const qc = useQueryClient()
  const [docType, setDocType] = useState('')
  const [editing, setEditing] = useState<number | 'new' | null>(null) // a doc id, the "new doc" form, or nothing
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const docs = useQuery({
    queryKey: ['admin', 'knowledge-docs', docType],
    queryFn: () => apiFetch<KnowledgeDoc[]>(`/knowledge-docs?limit=100${docType ? `&docType=${docType}` : ''}`),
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
          <div className="flex gap-2">
            <Select aria-label="Loại tài liệu" value={docType} onChange={(e) => setDocType(e.target.value)} className="w-52">
              <option value="">Tất cả loại</option>
              <DocTypeOptions />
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
              onDelete={() => window.confirm(`Xóa "${d.title}"?`) && remove.mutate(d.id)}
            />
          ),
        )}
        {docs.data && docs.data.data.length === 0 && <p className="text-slate-600">Chưa có tài liệu nào.</p>}
      </div>
    </div>
  )
}
