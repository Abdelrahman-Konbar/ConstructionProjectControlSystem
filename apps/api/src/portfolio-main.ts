import { ValidationPipe } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import helmet from 'helmet'
import { AppModule } from './app.module'

// Dedicated local-only entry point; never use this for shared or cloud deployments.
async function bootstrap() {
  if (process.env.MASAR_PORTFOLIO_CONFIRM !== 'isolated-portfolio-only') throw new Error('Portfolio confirmation required')
  for (const key of ['DATABASE_URL', 'DIRECT_URL']) {
    const url = new URL(process.env[key] ?? '')
    if (url.hostname !== '127.0.0.1' || url.port !== '55441' || url.pathname !== '/masar_portfolio') throw new Error(`Unsafe ${key} for portfolio server`)
  }
  const app = await NestFactory.create(AppModule)
  app.setGlobalPrefix('api/v1')
  app.use(helmet())
  app.enableCors({ origin: ['http://localhost:8444', 'http://127.0.0.1:8444'], credentials: true })
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }))
  await app.listen(5001, '127.0.0.1')
}
void bootstrap()
