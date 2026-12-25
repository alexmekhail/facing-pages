import { loadConfig } from './config.js'
import { createContainer } from './container.js'
import { migrate } from './storage/migrate.js'

const config = loadConfig()
const { app, db, books, provider } = await createContainer(config, { logger: { level: process.env.LOG_LEVEL ?? 'info' } })
await migrate(db)
const resumed = await books.resumeInterrupted(config.hosted ? 180 : 0)
if (resumed > 0) app.log.info({ resumed }, 'resumed interrupted translation runs')
await app.listen({ port: config.port, host: config.host })
app.log.info({ provider: provider.name, hosted: config.hosted }, 'ready')

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void app.close().then(() => process.exit(0))
  })
}
