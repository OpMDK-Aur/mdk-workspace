import { describe, expect, it } from 'vitest'
import { accumulateMessage, emptyClientActivity, emptyClientConfig, evaluateClient, healthOf, isExternalMessage, type MessageRow } from './controller-shared'

const NOW = new Date('2026-11-30T12:00:00Z').getTime()
const message = (partial: Partial<MessageRow>): MessageRow => ({ client_id: 'c1', sender_agent: null, status: 'sent', direction: 'outbound', created_at: '2026-11-30T10:00:00Z', ...partial })
const codes = (alerts: ReturnType<typeof evaluateClient>) => alerts.map((item) => item.code)

describe('isExternalMessage', () => {
  it('marca como externo un saliente con chat_id, chat_lid, from o from_lid en metadata', () => {
    expect(isExternalMessage(message({ meta_chat_id: '549...' }))).toBe(true)
    expect(isExternalMessage(message({ meta_from_lid: 'abc' }))).toBe(true)
    expect(isExternalMessage(message({}))).toBe(false)
    expect(isExternalMessage(message({ direction: 'inbound', meta_chat_id: '549...' }))).toBe(false)
    expect(isExternalMessage(message({ meta_chat_id: '  ' }))).toBe(false)
  })
})

describe('accumulateMessage', () => {
  it('cuenta recibidos, envíos de Sofía, externos y errores', () => {
    const activity = emptyClientActivity()
    accumulateMessage(activity, message({ direction: 'inbound', created_at: '2026-11-30T09:00:00Z' }))
    accumulateMessage(activity, message({ sender_agent: 'agent-1', created_at: '2026-11-30T11:00:00Z' }))
    accumulateMessage(activity, message({ meta_chat_id: 'x' }))
    accumulateMessage(activity, message({ status: 'FAILED' }))
    expect(activity).toMatchObject({ inbound: 1, outbound: 3, sofiaSent: 1, external: 1, failed: 1, lastSofiaAt: '2026-11-30T11:00:00Z' })
  })
})

describe('evaluateClient', () => {
  it('alerta WhatsApp desconectado cuando ningún dispositivo está open', () => {
    const config = emptyClientConfig()
    config.sofia = { total: 1, active: 1, archived: 0, lastConfigAt: null }
    config.devices = { total: 2, open: 0, states: { close: 2 } }
    const alerts = evaluateClient(config, null, null, NOW)
    expect(codes(alerts)).toEqual(['whatsapp_desconectado'])
    expect(healthOf(alerts)).toBe('critical')
  })

  it('distingue cliente sin Sofía de Sofía desactivada', () => {
    expect(codes(evaluateClient(emptyClientConfig(), null, null, NOW))).toContain('sin_sofia')
    const config = emptyClientConfig()
    config.sofia = { total: 2, active: 0, archived: 1, lastConfigAt: null }
    expect(codes(evaluateClient(config, null, null, NOW))).toContain('sofia_desactivada')
  })

  it('alerta Lucas sin ejecutarse cuando la última corrida supera el umbral', () => {
    const config = emptyClientConfig()
    config.sofia.total = config.sofia.active = 1
    config.lucas = { ...config.lucas, configured: true, active: true, tagsAt: '2026-11-20T00:00:00Z' }
    expect(codes(evaluateClient(config, null, null, NOW))).toEqual(['lucas_sin_ejecucion'])
    config.lucas.qualifyAt = '2026-11-30T08:00:00Z'
    expect(evaluateClient(config, null, null, NOW)).toEqual([])
  })

  it('con actividad alerta errores, WhatsApp Web, sin mensajes y Sofía sin actividad', () => {
    const config = emptyClientConfig()
    config.sofia.total = config.sofia.active = 1
    expect(codes(evaluateClient(config, emptyClientActivity(), 24, NOW))).toEqual(['sin_mensajes'])

    const activity = { ...emptyClientActivity(), inbound: 4, outbound: 3, external: 2, failed: 1 }
    expect(codes(evaluateClient(config, activity, 24, NOW))).toEqual(['errores_envio', 'whatsapp_web_externo', 'sofia_sin_actividad'])
    expect(codes(evaluateClient(config, { ...activity, sofiaSent: 2, external: 0, failed: 0 }, 24, NOW))).toEqual([])
  })
})
