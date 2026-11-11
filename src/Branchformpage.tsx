import { tr } from './i18n'
// Placeholder for the Add Branch / Branch Management pages.
// Replace the panel below with your real form when you build it.
type Props = {
  branchId?: string | null // set = edit an existing branch, empty = add a new one
  onBack: () => void
}

export default function BranchFormPage({ branchId, onBack }: Props) {
  const isEdit = !!branchId

  return (
    <>
      <h1>{isEdit ? tr('Branch Management') : tr('Add Branch')}</h1>
      <p className="ds-lead">
        {isEdit ? tr('View and edit this branch.') : tr('Create a new branch.')}
      </p>
      <section className="ds-panel">
        <p className="ds-empty">
          {isEdit ? tr("Branch form goes here (branch id: {0}).", branchId) : tr('Branch form goes here.')}
        </p>
        <button className="bc-btn" onClick={onBack}>
          {tr("Back to branches")}
        </button>
      </section>
    </>
  )
}