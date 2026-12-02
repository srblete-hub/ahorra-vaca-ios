import { beforeEach, describe, expect, it, vi } from 'vitest'

// Simula el iPhone: Capacitor nativo y un sistema de archivos en memoria.
const files = new Map<string, string>()
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }))
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Data: 'DATA' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: {
    readFile: async ({ path }: { path: string }) => { if (!files.has(path)) throw new Error('no existe'); return { data: files.get(path)! } },
    writeFile: async ({ path, data }: { path: string; data: string }) => { files.set(path, data); return { uri: path } },
    rename: async ({ from, to }: { from: string; to: string }) => { files.set(to, files.get(from)!); files.delete(from) },
  },
}))

const mem = new Map<string, string>()
;(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) }, removeItem: (k: string) => { mem.delete(k) } }
;(globalThis as any).window = globalThis

const KEY = 'ahorra-vaca:v1'
const db = (name: string) => JSON.stringify({ accounts: [{ id: 1, name, type: 'BANK', balance: 10, note: '', interestRate: 0, autoInterest: false, interestFromMonth: 0 }], settings: { userName: name } })

beforeEach(() => { files.clear(); mem.clear(); vi.resetModules() })

describe('guardado nativo en iPhone', () => {
  it('si hay archivo nativo, manda sobre localStorage', async () => {
    files.set('ahorra-vaca.json', db('Nativo'))
    mem.set(KEY, db('Viejo'))
    const store = await import('../../data/store')
    expect(await store.hydrateNative()).toBe('native')
    expect(store.getState().settings.userName).toBe('Nativo')
    expect(JSON.parse(mem.get(KEY)!).settings.userName).toBe('Nativo')
  })

  it('primera vez con esta versión: migra lo de localStorage al archivo sin perder nada', async () => {
    mem.set(KEY, db('Pablo'))
    const store = await import('../../data/store')
    expect(await store.hydrateNative()).toBe('migrated')
    expect(store.getState().accounts[0].name).toBe('Pablo')
    expect(JSON.parse(files.get('ahorra-vaca.json')!).settings.userName).toBe('Pablo')
  })

  it('cada cambio se escribe también en el archivo nativo', async () => {
    const store = await import('../../data/store')
    await store.hydrateNative()
    store.db.setSettings({ userName: 'Juanpa' })
    await new Promise((r) => setTimeout(r, 120))
    expect(JSON.parse(files.get('ahorra-vaca.json')!).settings.userName).toBe('Juanpa')
    expect(files.has('ahorra-vaca.tmp.json')).toBe(false)
  })

  it('un archivo dañado no borra los datos: se usa localStorage', async () => {
    files.set('ahorra-vaca.json', '{roto')
    mem.set(KEY, db('Seguro'))
    const store = await import('../../data/store')
    await store.hydrateNative()
    expect(store.getState().settings.userName).toBe('Seguro')
  })
})
