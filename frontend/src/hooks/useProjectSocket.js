import { useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { getAccessToken } from '../api/axios'
import { fetchMe } from '../features/auth/authSlice'
import { activityPrepended, fetchActivity } from '../features/activity/activitySlice'
import { dropMember, upsertMember } from '../features/projects/projectsSlice'
import { fetchTasks, taskRemoved, taskUpserted } from '../features/tasks/tasksSlice'

export default function useProjectSocket(projectId, filters = {}) {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { accessToken, refreshToken, user } = useSelector((state) => state.auth)
  const accessRef = useRef(accessToken)
  const refreshRef = useRef(refreshToken)
  const [status, setStatus] = useState('connecting')
  const [reconnectVersion, setReconnectVersion] = useState(0)
  const filtersRef = useRef(filters)

  useEffect(() => { accessRef.current = accessToken }, [accessToken])
  useEffect(() => { refreshRef.current = refreshToken }, [refreshToken])
  useEffect(() => { filtersRef.current = filters }, [filters])

  useEffect(() => {
    if (!projectId || !accessRef.current) return undefined
    let disposed = false
    let socket = null
    let retryTimer = null
    let retryCount = 0
    let authRecoveryUsed = false
    let hasConnected = false
    const wsRoot = import.meta.env.VITE_WS_URL.replace(/\/$/, '')

    const connect = (token) => {
      if (disposed || !token) return
      setStatus(hasConnected ? 'reconnecting' : 'connecting')
      socket = new WebSocket(wsRoot + '/projects/' + projectId + '/?token=' + encodeURIComponent(token))

      socket.onopen = () => {
        if (disposed) return socket.close()
        const wasReconnect = hasConnected
        hasConnected = true
        retryCount = 0
        setStatus('connected')
        if (wasReconnect) {
          dispatch(fetchTasks({ projectId, filters: filtersRef.current }))
          dispatch(fetchActivity(projectId))
        }
      }

      socket.onmessage = (message) => {
        if (disposed) return
        let event
        try { event = JSON.parse(message.data) } catch { return }
        const payload = event.payload
        switch (event.type) {
          case 'task.created':
          case 'task.updated':
            if (payload?.id != null) dispatch(taskUpserted(payload))
            break
          case 'task.deleted':
            if (payload?.id != null) dispatch(taskRemoved(payload.id))
            break
          case 'member.added':
          case 'member.role_changed':
            dispatch(upsertMember(payload))
            break
          case 'member.removed': {
            const memberId = payload?.id ?? payload?.user_id ?? payload?.user?.id
            dispatch(dropMember(memberId))
            if (Number(memberId) === Number(user?.id)) {
              navigate('/projects', { replace: true, state: { message: 'You were removed from this project.' } })
            }
            break
          }
          case 'activity.created':
            if (payload?.id != null) dispatch(activityPrepended(payload))
            break
          default:
            break
        }
      }

      socket.onclose = async (event) => {
        if (disposed) return
        if (event.code === 4404) {
          navigate('/projects', { replace: true, state: { message: 'You no longer have access to this project.' } })
          return
        }
        if (event.code === 4401) {
          if (authRecoveryUsed || !refreshRef.current) {
            setStatus('disconnected')
            return
          }
          authRecoveryUsed = true
          try {
            await dispatch(fetchMe()).unwrap()
            if (disposed) return
            connect(getAccessToken())
          } catch {
            setStatus('disconnected')
          }
          return
        }
        setStatus('reconnecting')
        retryCount += 1
        const delay = Math.min(1000 * (2 ** (retryCount - 1)), 30000)
        retryTimer = window.setTimeout(() => connect(accessRef.current), delay)
      }
      socket.onerror = () => {
        if (!disposed) setStatus('reconnecting')
      }
    }

    connect(accessRef.current)
    return () => {
      disposed = true
      window.clearTimeout(retryTimer)
      if (socket && socket.readyState < WebSocket.CLOSING) socket.close(1000, 'Leaving project')
    }
  }, [dispatch, navigate, projectId, reconnectVersion, user?.id])

  const reconnect = () => setReconnectVersion((version) => version + 1)
  return { status, reconnect }
}
