import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import Dialog from './Dialog'
import ErrorMessage from './ErrorMessage'
import { addMember, changeMemberRole, fetchMembers, removeMember } from '../features/projects/projectsSlice'

const memberUser = (member) => member.user ?? member
const memberId = (member) => memberUser(member).id ?? member.user_id

export default function MembersDialog({ projectId, members, isAdmin, onClose }) {
  const [identifier, setIdentifier] = useState('')
  const [error, setError] = useState(null)
  const dispatch = useDispatch()
  const { error: storeError, memberStatus } = useSelector((state) => state.projects)

  useEffect(() => { dispatch(fetchMembers(projectId)) }, [dispatch, projectId])
  const add = async (event) => {
    event.preventDefault()
    if (!identifier.trim()) {
      setError({ username: ['Enter a username or email.'] })
      return
    }
    setError(null)
    const result = await dispatch(addMember({ projectId, username: identifier.trim(), role: 'member' }))
    if (addMember.fulfilled.match(result)) setIdentifier('')
    else setError(result.payload)
  }
  const role = async (userId, nextRole) => {
    setError(null)
    const result = await dispatch(changeMemberRole({ projectId, userId, role: nextRole }))
    if (changeMemberRole.rejected.match(result)) setError(result.payload)
  }
  const remove = async (userId) => {
    if (!window.confirm('Remove this member from the project?')) return
    setError(null)
    const result = await dispatch(removeMember({ projectId, userId }))
    if (removeMember.rejected.match(result)) setError(result.payload)
  }

  return (
    <Dialog title="Project members" onClose={onClose} className="members-dialog">
      {memberStatus === 'loading' ? <p className="muted">Loading members…</p> : (
        <ul className="member-list">
          {members.map((member) => {
            const person = memberUser(member)
            const id = memberId(member)
            return (
              <li className="member-row" key={id}>
                <div className="member-row__identity">
                  <span className="avatar" aria-hidden="true">{person.username?.[0]?.toUpperCase() ?? '?'}</span>
                  <span><strong>{person.username}</strong><small>{member.role}</small></span>
                </div>
                {isAdmin && (
                  <div className="member-row__actions">
                    <label className="sr-only" htmlFor={'role-' + id}>Role for {person.username}</label>
                    <select id={'role-' + id} value={member.role} onChange={(event) => role(id, event.target.value)}>
                      <option value="admin">Admin</option><option value="member">Member</option><option value="viewer">Viewer</option>
                    </select>
                    <button className="button button--quiet" type="button" onClick={() => remove(id)}>Remove</button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {isAdmin && (
        <form className="member-add" onSubmit={add}>
          <label htmlFor="member-identifier">Add by username or email</label>
          <div className="member-add__row">
            <input id="member-identifier" value={identifier} onChange={(event) => setIdentifier(event.target.value)} />
            <button className="button button--primary" type="submit">Add member</button>
          </div>
        </form>
      )}
      <ErrorMessage error={error ?? storeError} />
    </Dialog>
  )
}
