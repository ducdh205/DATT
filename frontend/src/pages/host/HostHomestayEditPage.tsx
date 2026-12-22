import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import HomestayForm, { type HomestayInput } from '../../components/host/HomestayForm'
import { Card, PageAlert, PageTitle, QueryStatus } from '../../components/ui'
import { apiFetch, errorMessage } from '../../lib/api'
import { queryKeys } from '../../lib/queryKeys'
import type { Homestay } from '../../lib/types'

const LIST_PATH = '/host/rooms?view=homestays'
/** Trang thêm phòng nhận dấu hiệu này để nhắc: homestay đã gửi duyệt, thêm phòng luôn. */
export const HOMESTAY_CREATED = 'homestay-created'

/** /host/homestays/new và /host/homestays/:id. */
export default function HostHomestayEditPage() {
  const { id } = useParams()
  return (
    <div className="max-w-4xl">
      <Link to={LIST_PATH} className="mb-3 inline-block text-sm text-muted hover:text-navy-900">
        ← Danh sách homestay
      </Link>
      {id ? <EditHomestay id={Number(id)} /> : <NewHomestay />}
    </div>
  )
}

const scrollToTop = () => window.scrollTo({ top: 0, behavior: 'smooth' }) // thông báo nằm ở đầu trang

function NewHomestay() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const create = useMutation({
    mutationFn: (input: HomestayInput) => apiFetch<Homestay>('/homestays', { method: 'POST', json: input }),
    onSuccess: ({ data }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.allHost })
      navigate(`/host/rooms/new?homestayId=${data.id}`, { replace: true, state: { saved: HOMESTAY_CREATED } })
    },
    onError: scrollToTop,
  })

  return (
    <>
      <PageTitle>Thêm homestay</PageTitle>
      {create.isError && <PageAlert>{errorMessage(create.error)}</PageAlert>}
      <Card>
        <HomestayForm saveLabel="Tạo và gửi duyệt" busy={create.isPending} onSubmit={(input) => create.mutate(input)} onCancel={() => navigate(LIST_PATH)} />
      </Card>
    </>
  )
}

function EditHomestay({ id }: { id: number }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const homestays = useQuery({ queryKey: queryKeys.hostHomestays, queryFn: () => apiFetch<Homestay[]>('/host/homestays') })
  const homestay = homestays.data?.data.find((item) => item.id === id)

  const save = useMutation({
    mutationFn: async ({ input, resubmit }: { input: HomestayInput; resubmit: boolean }) => {
      await apiFetch(`/homestays/${id}`, { method: 'PATCH', json: input })
      if (resubmit) await apiFetch(`/homestays/${id}/resubmit`, { method: 'POST' })
    },
    onSettled: () => {
      scrollToTop()
      queryClient.invalidateQueries({ queryKey: queryKeys.homestay(String(id)) })
      return queryClient.invalidateQueries({ queryKey: queryKeys.allHost })
    },
  })

  if (homestays.data && !homestay) return <PageAlert>Không tìm thấy homestay này trong các homestay của bạn.</PageAlert>
  const isRejected = homestay?.status === 'rejected'
  const doneText = save.variables?.resubmit ? 'Đã gửi duyệt lại, chờ quản trị viên trả lời.' : 'Đã lưu thay đổi.'

  return (
    <>
      <PageTitle>{homestay?.name ?? 'Sửa homestay'}</PageTitle>
      <QueryStatus query={homestays} />
      {save.isSuccess && <PageAlert tone="success">{doneText}</PageAlert>}
      {save.isError && <PageAlert>{errorMessage(save.error)}</PageAlert>}
      {isRejected && (
        <PageAlert>
          Quản trị viên chưa duyệt homestay này. Lý do: {homestay.rejectReason ?? 'không ghi'}. Sửa thông tin ở đây,{' '}
          <Link to={`/host/rooms?homestayId=${id}`} className="font-semibold underline">
            phòng và ảnh ở trang Phòng
          </Link>
          , rồi gửi duyệt lại.
        </PageAlert>
      )}
      {homestay && (
        <Card>
          <HomestayForm
            homestay={homestay}
            saveLabel={isRejected ? 'Lưu và gửi duyệt lại' : 'Lưu thay đổi'}
            busy={save.isPending}
            onSubmit={(input) => save.mutate({ input, resubmit: isRejected })}
            onCancel={() => navigate(LIST_PATH)}
          />
        </Card>
      )}
    </>
  )
}
