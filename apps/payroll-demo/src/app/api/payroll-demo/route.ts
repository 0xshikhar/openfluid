import { NextResponse } from 'next/server'
import { loadPayrollDemoState, performPayrollAction } from '@/lib/payroll-server'

const LOGGER_SCOPE = 'payroll-demo'

export async function GET() {
  console.info(JSON.stringify({
    scope: LOGGER_SCOPE,
    level: 'info',
    ts: new Date().toISOString(),
    message: 'api request received',
    method: 'GET',
    route: '/api/payroll-demo',
  }))
  const state = await loadPayrollDemoState()
  return NextResponse.json(state, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  console.info(JSON.stringify({
    scope: LOGGER_SCOPE,
    level: 'info',
    ts: new Date().toISOString(),
    message: 'api request received',
    method: 'POST',
    route: '/api/payroll-demo',
    action: typeof body?.action === 'string' ? body.action : null,
  }))
  if (!body || typeof body.action !== 'string') {
    console.error(JSON.stringify({
      scope: LOGGER_SCOPE,
      level: 'error',
      ts: new Date().toISOString(),
      message: 'invalid api payload',
      method: 'POST',
      route: '/api/payroll-demo',
    }))
    return NextResponse.json({ error: 'Missing action' }, { status: 400 })
  }

  try {
    const state = await performPayrollAction(body as never)
    return NextResponse.json(state, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to process payroll action'
    console.error(JSON.stringify({
      scope: LOGGER_SCOPE,
      level: 'error',
      ts: new Date().toISOString(),
      message: 'api request failed',
      method: 'POST',
      route: '/api/payroll-demo',
      action: body.action,
      error: message,
    }))
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
