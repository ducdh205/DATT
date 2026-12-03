import { PageTitle } from '../components/ui'

/** Placeholder for routes whose page is built in a later step. */
export default function ComingSoon({ title }: { title: string }) {
  return (
    <div>
      <PageTitle>{title}</PageTitle>
      <p className="text-slate-500">Trang này đang được xây dựng.</p>
    </div>
  )
}
