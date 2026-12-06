import { Client } from '@stomp/stompjs'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo } from 'react'
import { useLocation } from 'react-router'
import { refreshSession } from '@/services/httpClient'
import { queryKeysForTopic, topicsForSession, useRealtimeState } from '@/services/realtime'
import { useAuth } from '@/stores/authStore'
import { useTable } from '@/stores/tableStore'

function brokerUrl() {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${proto}//${window.location.host}/api/ws`
}

/** Mở 1 kết nối STOMP theo ngữ cảnh trang ('customer' hoặc 'staff') để đẩy invalidate tới React Query tức thì. */
export default function RealtimeSync({ mode }) {
  const qc = useQueryClient()
  const { pathname } = useLocation()
  const user = useAuth((s) => s.user)
  const authToken = useAuth((s) => s.token)
  const perms = useAuth((s) => s.perms)
  const tableSession = useTable((s) => s.session)
  const joinRequest = useTable((s) => s.request)
  const setConnected = useRealtimeState((s) => s.setConnected)

  const onTable = mode === 'customer' && pathname.startsWith('/ban')
  const wsToken = mode === 'staff'
    ? (user?.kind === 'STAFF' ? authToken : null)
    : (onTable && tableSession?.token ? tableSession.token : (user?.kind === 'CUSTOMER' ? authToken : null))

  const topics = useMemo(
    () => topicsForSession({ mode, user, perms, tableSession, joinRequest, pathname }),
    [mode, user, perms, tableSession, joinRequest, pathname],
  )
  const topicsKey = topics.join('|')

  useEffect(() => {
    const subList = topicsKey ? topicsKey.split('|') : []
    const subs = []
    const client = new Client({
      brokerURL: brokerUrl(),
      connectHeaders: wsToken ? { Authorization: `Bearer ${wsToken}` } : {},
      reconnectDelay: 5000,
      onConnect: () => {
        setConnected(true)
        subList.forEach((topic) => {
          subs.push(
            client.subscribe(topic, () => {
              queryKeysForTopic(topic).forEach((queryKey) => qc.invalidateQueries({ queryKey }))
            }),
          )
        })
      },
      onDisconnect: () => setConnected(false),
      onWebSocketClose: () => setConnected(false),
      onStompError: () => {
        setConnected(false)
        if (wsToken && !(onTable && tableSession?.token)) {
          refreshSession(mode === 'staff' ? 'STAFF' : 'CUSTOMER')
        }
      },
    })
    client.activate()
    return () => {
      setConnected(false)
      subs.forEach((s) => { try { s.unsubscribe() } catch { /* ignore */ } })
      client.deactivate()
    }
  }, [qc, wsToken, topicsKey, mode, onTable, tableSession?.token, setConnected])

  return null
}

