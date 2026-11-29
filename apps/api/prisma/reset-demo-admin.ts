import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcrypt'

const url = process.env.MASAR_DEMO_DATABASE_URL
const password = process.env.MASAR_DEMO_ADMIN_PASSWORD
if (!url || !password || password.length < 16) throw new Error('A demo database URL and a demo admin password of at least 16 characters are required')
const target = new URL(url)
if (!['postgres:', 'postgresql:'].includes(target.protocol) || target.hostname !== '127.0.0.1' || target.port !== '55440' || target.pathname !== '/masar_demo' || target.username !== 'masar_demo') throw new Error('Refusing a non-demo database')
const prisma = new PrismaClient({ datasources: { db: { url } } })

async function main() {
  const [database] = await prisma.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`
  if (database.name !== 'masar_demo') throw new Error('Refusing a non-demo database')
  const user = await prisma.user.findUnique({ where: { email: 'admin@masar-demo.test' }, include: { memberships: { include: { company: true } } } })
  if (!user || user.status !== 'ACTIVE' || !user.memberships.some((membership) => membership.company.slug === 'masar-demo' && membership.role === 'ADMIN' && membership.status === 'ACTIVE')) throw new Error('Active demo admin membership not found; no password was changed')
  const passwordHash = await bcrypt.hash(password!, 12)
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash } })
  console.log(`Demo admin password updated for active user ${user.id} in ${database.name}.`)
}
main().catch((error) => { console.error(error); process.exitCode = 1 }).finally(() => prisma.$disconnect())
