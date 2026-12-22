import { PageAlert } from '../ui'
import type { ActionResult } from './StayActions'
import UndoStep from './UndoStep'

type Props = { result: ActionResult; onResult: (result: ActionResult) => void }

/** Kết quả của nút vừa bấm, ở đầu trang; bấm nhầm thì có nút hoàn tác ngay bên cạnh. */
export default function ActionNotice({ result, onResult }: Props) {
  if (result.error) return <PageAlert>{result.error}</PageAlert>
  if (!result.done) return null
  return (
    <PageAlert tone="success">
      {result.done} {result.booking && <UndoStep booking={result.booking} onResult={onResult} />}
    </PageAlert>
  )
}
