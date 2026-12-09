import { EventEmitter } from 'node:events'
import { apply } from '../index.js'

const routes = new Map()

function fakeCtx() {
  const disposers = []
  return {
    get(name) {
      if (name !== 'webServer') return undefined
      return {
        register({ path, handler }) {
          routes.set(path, handler)
          return () => routes.delete(path)
        },
      }
    },
    effect(callback) {
      disposers.push(callback())
    },
  }
}

apply(fakeCtx())

function call(fullPath, { method = 'GET', body } = {}) {
  const path = fullPath.split('?')[0]
  const handler = routes.get(path)
  if (handler === undefined) throw new Error(`no route ${path}`)
  return new Promise((resolve, reject) => {
    const req = new EventEmitter()
    req.method = method
    req.url = fullPath
    req.headers = { host: '127.0.0.1:52207', 'x-skills-panel': '1' }
    const chunks = []
    const res = {
      statusCode: 200,
      setHeader() {},
      end(value) {
        chunks.push(value)
        resolve({ status: res.statusCode, body: JSON.parse(chunks.join('')) })
      },
    }
    const promise = handler(req, res)
    if (typeof promise?.then === 'function') promise.catch(reject)
    if (body !== undefined) req.emit('data', Buffer.from(JSON.stringify(body)))
    req.emit('end')
  })
}

const which = process.argv[2] ?? 'state'
const workspace = process.argv[3] ?? 'E:\\SkillManagement'

if (which === 'state') {
  const answer = await call(`/dsh-skills-panel/state?workspace=${encodeURIComponent(workspace)}`)
  console.log(JSON.stringify({ status: answer.status, total: answer.body.total, updates: answer.body.updates, checkedAt: answer.body.checkedAt, groups: (answer.body.groups ?? []).map((g) => `${g.label || '本机'} · ${g.count}`) }, null, 2))
} else if (which === 'check') {
  const answer = await call(`/dsh-skills-panel/check?workspace=${encodeURIComponent(workspace)}`, { method: 'POST' })
  console.log(JSON.stringify({ status: answer.status, total: answer.body.total, updates: answer.body.updates, checkedAt: answer.body.checkedAt, note: answer.body.note, groups: (answer.body.groups ?? []).map((g) => `${g.label || '本机'} · ${g.count} · ${g.items.map((i) => `${i.slug}:${i.status}`).join(',')}`) }, null, 2))
} else if (which === 'info') {
  const answer = await call('/dsh-skills-panel/info')
  console.log(JSON.stringify(answer.body, null, 2))
} else if (which === 'update') {
  const slugs = process.argv.slice(4)
  const answer = await call(`/dsh-skills-panel/update?workspace=${encodeURIComponent(workspace)}`, { method: 'POST', body: { slugs } })
  console.log(JSON.stringify(answer.body, null, 2))
}
