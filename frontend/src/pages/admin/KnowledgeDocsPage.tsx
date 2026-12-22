import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ListFrame, RowAction, SearchInput, Toast } from '../../components/admin/shared'
import { plainText } from '../../components/admin/text'
import { useAdminList, type Notice } from '../../components/admin/useAdmin'
import DocForm, { DocTypeOptions, type DocInput } from '../../components/DocForm'
import { Badge, Button, Card, PageTitle, Select } from '../../components/ui'
import { apiFetch, errorMessage } from '../../lib/api'
import { DOC_TYPE_LABELS, formatDateTime } from '../../lib/format'
import { queryKeys } from '../../lib/queryKeys'
import type { KnowledgeDoc } from '../../lib/types'

/** The document as one line of plain text, without a first heading that only repeats the title. */
function preview(doc: KnowledgeDoc) {
  const text = plainText(doc.content)
  return text.startsWith(doc.title) ? text.slice(doc.title.length).trim() : text
}

function DocRow({ doc, locked, deleting, onEdit, onDelete }: { doc: KnowledgeDoc; locked: boolean; deleting: boolean; onEdit: () => void; onDelete: () => void }) {
  return (
    <Card className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1 space-y-1 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{doc.title}</span>
          <Badge tone="sky">{DOC_TYPE_LABELS[doc.docType] ?? doc.docType}</Badge>
          {doc.province && <Badge>{doc.province}</Badge>}
        </div>
        <p className="line-clamp-2 text-muted">{preview(doc)}</p>
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <span className={`size-1.5 rounded-full ${doc.indexedAt ? 'bg-emerald-500' : 'bg-amber-500'}`} aria-hidden />
          {doc.indexedAt ? 'Trợ lý đã học' : 'Chờ trợ lý học'} · sửa {formatDateTime(doc.updatedAt)}
        </p>
      </div>
      <div className="flex gap-2">
        <RowAction disabled={locked} title={locked ? 'Lưu hoặc hủy tài liệu đang sửa trước' : undefined} onClick={onEdit}>
          Sửa
        </RowAction>
        <RowAction danger disabled={deleting} onClick={onDelete}>
          Xóa
        </RowAction>
      </div>
    </Card>
  )
}

export default function KnowledgeDocsPage() {
  const qc = useQueryClient()
  const list = useAdminList<KnowledgeDoc>('/knowledge-docs', ['q', 'docType'])
  const { filters, setFilters } = list
  const [editing, setEditing] = useState<number | 'new' | null>(null) // a doc id, the "new doc" form, or nothing
  const [notice, setNotice] = useState<Notice | null>(null)

  const showError = (e: unknown) => setNotice({ tone: 'error', text: errorMessage(e) })
  const after = (text: string) => ({
    onSuccess: () => {
      setNotice({ tone: 'success', text })
      setEditing(null)
      qc.invalidateQueries({ queryKey: queryKeys.allAdminList('/knowledge-docs') })
    },
    onError: showError,
  })
  const save = useMutation({
    mutationFn: ({ doc, input }: { doc?: KnowledgeDoc; input: DocInput }) =>
      doc ? apiFetch(`/knowledge-docs/${doc.id}`, { method: 'PATCH', json: input }) : apiFetch('/knowledge-docs', { method: 'POST', json: input }),
    ...after('Đã lưu. Trợ lý sẽ học lại trong giây lát.'),
  })
  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/knowledge-docs/${id}`, { method: 'DELETE' }),
    ...after('Đã xóa tài liệu.'),
  })
  const reindex = useMutation({
    mutationFn: () => apiFetch('/admin/reindex', { method: 'POST' }),
    onSuccess: () => setNotice({ tone: 'success', text: 'Trợ lý đang học lại toàn bộ, mất vài phút.' }),
    onError: showError,
  })

  return (
    <div>
      <PageTitle
        actions={
          <div className="flex flex-wrap gap-2 [&>button]:whitespace-nowrap">
            <Button disabled={editing !== null} onClick={() => setEditing('new')}>+ Thêm tài liệu</Button>
            <Button variant="secondary" disabled={reindex.isPending} onClick={() => window.confirm('Cho trợ lý học lại toàn bộ dữ liệu? Việc này mất vài phút.') && reindex.mutate()}>
              {reindex.isPending ? 'Đang gửi…' : 'Học lại toàn bộ'}
            </Button>
          </div>
        }
      >
        Tài liệu AI
      </PageTitle>
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_14rem]">
        <SearchInput label="Tìm tài liệu" placeholder="Tìm tiêu đề hoặc nội dung" value={filters.q} onSearch={(q) => setFilters({ q })} />
        <Select aria-label="Loại tài liệu" value={filters.docType} onChange={(e) => setFilters({ docType: e.target.value })}>
          <option value="">Mọi loại</option>
          <DocTypeOptions />
        </Select>
      </div>
      {editing === 'new' && (
        <Card className="mb-4">
          <DocForm busy={save.isPending} onCancel={() => setEditing(null)} onSubmit={(input) => save.mutate({ input })} />
        </Card>
      )}
      <ListFrame list={list} unit="tài liệu" empty="Không có tài liệu nào phù hợp.">
        {(docs) => (
          <div className="space-y-3">
            {docs.map((d) =>
              editing === d.id ? (
                <Card key={d.id}>
                  <DocForm doc={d} busy={save.isPending} onCancel={() => setEditing(null)} onSubmit={(input) => save.mutate({ doc: d, input })} />
                </Card>
              ) : (
                <DocRow
                  key={d.id}
                  doc={d}
                  locked={editing !== null}
                  deleting={remove.isPending}
                  onEdit={() => setEditing(d.id)}
                  onDelete={() => window.confirm(`Xóa "${d.title}"? Trợ lý sẽ không dùng tài liệu này nữa.`) && remove.mutate(d.id)}
                />
              ),
            )}
          </div>
        )}
      </ListFrame>
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </div>
  )
}
