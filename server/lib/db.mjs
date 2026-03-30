import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Pool } from 'pg'

const databasePath = path.resolve('server/data/database.json')
const usePostgres = process.env.DB_CLIENT === 'postgres'

const defaultDatabase = {
  contacts: [],
  chatSessions: [],
}

const pool = usePostgres
  ? new Pool({
      host: process.env.PGHOST || '127.0.0.1',
      port: Number(process.env.PGPORT || 5432),
      user: process.env.PGUSER || 'postgres',
      password: process.env.PGPASSWORD || 'postgres',
      database: process.env.PGDATABASE || 'futureframe_portfolio',
    })
  : null

let schemaReady = false

async function ensureDatabaseFile() {
  await mkdir(path.dirname(databasePath), { recursive: true })

  try {
    await readFile(databasePath, 'utf8')
  } catch {
    await writeFile(databasePath, JSON.stringify(defaultDatabase, null, 2))
  }
}

async function ensurePostgresSchema() {
  if (!pool || schemaReady) {
    return
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS contacts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS chat_sessions (
      id TEXT PRIMARY KEY,
      message TEXT NOT NULL,
      reply TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `)

  schemaReady = true
}

async function readJsonDatabase() {
  await ensureDatabaseFile()
  const raw = await readFile(databasePath, 'utf8')

  try {
    const parsed = JSON.parse(raw)

    return {
      contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
      chatSessions: Array.isArray(parsed.chatSessions) ? parsed.chatSessions : [],
    }
  } catch {
    return structuredClone(defaultDatabase)
  }
}

async function writeJsonDatabase(data) {
  await ensureDatabaseFile()
  await writeFile(databasePath, JSON.stringify(data, null, 2))
}

export async function insertContact(contact) {
  if (pool) {
    await ensurePostgresSchema()
    await pool.query(
      `
        INSERT INTO contacts (id, name, email, message, created_at)
        VALUES ($1, $2, $3, $4, $5)
      `,
      [contact.id, contact.name, contact.email, contact.message, contact.createdAt],
    )
    return contact
  }

  const database = await readJsonDatabase()
  database.contacts.unshift(contact)
  await writeJsonDatabase(database)
  return contact
}

export async function insertChatSession(session) {
  if (pool) {
    await ensurePostgresSchema()
    await pool.query(
      `
        INSERT INTO chat_sessions (id, message, reply, created_at)
        VALUES ($1, $2, $3, $4)
      `,
      [session.id, session.message, session.reply, session.createdAt],
    )
    return session
  }

  const database = await readJsonDatabase()
  database.chatSessions.unshift(session)
  database.chatSessions = database.chatSessions.slice(0, 50)
  await writeJsonDatabase(database)
  return session
}

export function getDatabaseMode() {
  return pool ? 'postgres' : 'json-fallback'
}
