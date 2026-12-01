'use client'

import { useMemo, useState } from 'react'
import type { OnboardingFollowup } from '@/lib/aurelia/followup-shared'
import { AureliaOnboardingSheet, type FollowupTarget } from '../aurelia-onboarding-sheet'
import { DevTaskDialog, type DevTaskDraft } from '../dev-board/dev-task-dialog'
import { useAureliaDevTasks, useAureliaFollowup } from '../use-aurelia-followup'
import { useAureliaTime } from '../use-aurelia-time'

type Target = { id: string; name: string }

/**
 * Timer, tareas y comentarios (observaciones de seguimiento) para cualquier
 * cliente. Lo usan la lista y la ficha, así se comportan igual en las dos.
 */
export function useClientActions() {
  const time = useAureliaTime()
  const followup = useAureliaFollowup()
  const dev = useAureliaDevTasks()
  const [taskDraft, setTaskDraft] = useState<DevTaskDraft | null>(null)
  const [followupTarget, setFollowupTarget] = useState<FollowupTarget | null>(null)

  const followupReady = followup.data?.available ? followup.data : null
  const devReady = dev.data?.available ? dev.data : null
  const running = time.data?.available ? time.data.running : null

  const followupByClient = useMemo(() => new Map<string, OnboardingFollowup>((followupReady?.followups ?? []).map((item) => [item.clientId, item])), [followupReady])
  const targetObservations = useMemo(
    () => (followupTarget ? (followupReady?.observations ?? []).filter((item) => item.clientId === followupTarget.id) : []),
    [followupReady, followupTarget],
  )

  const newTask = (client: Target, prefill?: { titulo?: string; descripcion?: string }) => setTaskDraft({ etapa: 'backlog', categoria: 'sugerencia', client, ...prefill })

  const toggleTimer = async (client: Target) => {
    if (running?.clientId === client.id) await time.stop()
    else await time.start(client.id, client.name)
  }

  const dialogs = (
    <>
      <AureliaOnboardingSheet
        target={followupTarget}
        followup={followupTarget ? followupByClient.get(followupTarget.id) : undefined}
        observations={targetObservations}
        onClose={() => setFollowupTarget(null)}
        onChanged={() => followup.mutate()}
        canCreateTask={Boolean(devReady)}
        onCreateTask={(prefill) => followupTarget && newTask(followupTarget, prefill)}
      />
      {devReady && <DevTaskDialog draft={taskDraft} team={devReady.team} viewerId={devReady.viewerId} onClose={() => setTaskDraft(null)} onSaved={() => dev.mutate()} />}
    </>
  )

  return {
    time,
    followup,
    dev,
    followupReady,
    devReady,
    followupByClient,
    running,
    toggleTimer,
    newTask: devReady ? newTask : null,
    openFollowup: followupReady ? (client: Target) => setFollowupTarget(client) : null,
    openTask: devReady ? (draft: DevTaskDraft) => setTaskDraft(draft) : null,
    dialogs,
  }
}

export type ClientActions = ReturnType<typeof useClientActions>
