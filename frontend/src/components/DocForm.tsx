import { useState, type FormEvent } from 'react'
import { DOC_TYPE_LABELS, PROVINCES } from '../lib/format'
import type { KnowledgeDoc, KnowledgeDocType } from '../lib/types'
import { confirmLeave, isChanged, useUnsavedWarning } from '../lib/useUnsavedWarning'
import { Button, Field, Input, Select, Textarea } from './ui'

export type DocInput = { title: string; docType: KnowledgeDocType; source: string; content: string; province: string | null }

/** One <option> per knowledge-doc type. */
export function DocTypeOptions() {
  return (
    <>
      {Object.entries(DOC_TYPE_LABELS).map(([value, label]) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </>
  )
}

export default function DocForm({ doc, busy, onSubmit, onCancel }: { doc?: KnowledgeDoc; busy: boolean; onSubmit: (d: DocInput) => void; onCancel: () => void }) {
  const [saved] = useState({
    title: doc?.title ?? '',
    docType: doc?.docType ?? 'faq',
    source: doc?.source ?? 'admin',
    content: doc?.content ?? '',
    province: doc?.province ?? '',
  })
  const [f, setF] = useState(saved)
  const unsaved = isChanged(saved, f)
  useUnsavedWarning(unsaved)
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
            <DocTypeOptions />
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
        <Button type="button" variant="secondary" onClick={() => (!unsaved || confirmLeave()) && onCancel()}>
          Hủy
        </Button>
      </div>
    </form>
  )
}
