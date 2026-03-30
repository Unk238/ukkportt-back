import http from 'node:http'
import crypto from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { getDatabaseMode, insertChatSession, insertContact } from './lib/db.mjs'

function loadEnvFile() {
  const envPath = '.env'

  if (!existsSync(envPath)) {
    return
  }

  const raw = readFileSync(envPath, 'utf8')

  raw.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim()

    if (!trimmed || trimmed.startsWith('#')) {
      return
    }

    const separatorIndex = trimmed.indexOf('=')

    if (separatorIndex === -1) {
      return
    }

    const key = trimmed.slice(0, separatorIndex).trim()
    const value = trimmed
      .slice(separatorIndex + 1)
      .trim()
      .replace(/^['"]|['"]$/g, '')

    if (key && !process.env[key]) {
      process.env[key] = value
    }
  })
}

loadEnvFile()

const port = Number(process.env.PORT || 8787)
const ollamaBaseUrl = process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434'
const ollamaModel = process.env.OLLAMA_MODEL || 'gpt-oss:120b-cloud'
const aiProvider = process.env.AI_PROVIDER || (process.env.OPENROUTER_API_KEY ? 'openrouter' : 'ollama')
const openRouterApiKey = process.env.OPENROUTER_API_KEY || ''
const openRouterModel = process.env.OPENROUTER_MODEL || 'openai/gpt-3.5-turbo'
const appOrigin = process.env.APP_ORIGIN || 'http://localhost:5173'

const profile = {
  name: 'Umme Kulsum Khanum',
  headline: 'Aspiring front-end developer building clean, responsive, modern web experiences.',
  university: 'Kristu Jayanti University',
  degree: 'Bachelor of Computer Applications',
  duration: 'May 2025 to August 2028',
  cgpa: '7.5 (1st Semester)',
  pastEducation: [
    '2nd PUC (PCMB), Mount Carmel PU College, 2023 to 2025, 66.67%',
    'High School, Presidency School, 2013 to 2023, 78.67%',
  ],
  skills: ['HTML', 'CSS', 'JavaScript', 'Git & GitHub', 'Responsive Design', 'Node.js (Basic)'],
  strengths: ['consistent', 'curious', 'user-focused', 'improving through practical work'],
  goals: [
    'grow into a strong front-end developer',
    'contribute to meaningful real-world projects',
    'blend creativity with technical skill',
  ],
}

const projects = [
  {
    title: 'Personal Portfolio Website',
    description:
      'A responsive dark-themed animated portfolio with protected access, polished motion, and modern UI interactions.',
    tag: 'Featured Build',
  },
  {
    title: 'Basic Frontend Practice Project',
    description:
      'A collection of practical UI builds focused on layout systems, responsiveness, and hands-on DOM work.',
    tag: 'Practice Lab',
  },
  {
    title: 'Interactive Calculator',
    description:
      'A custom calculator interface built for cleaner interaction, better usability, and basic keyboard support.',
    tag: 'Utility App',
  },
  {
    title: 'To-do List App',
    description:
      'A productivity interface with add, edit, and delete flows plus local storage persistence.',
    tag: 'Productivity',
  },
  {
    title: 'Poll App',
    description:
      'An interactive polling experience with visual feedback and lightweight realtime-style engagement.',
    tag: 'Interactive UI',
  },
]

const profileContext = `
You are an AI profile guide for Umme Kulsum Khanum.

Facts:
- Umme Kulsum Khanum is an aspiring front-end developer.
- She is currently pursuing a Bachelor of Computer Applications at Kristu Jayanti University.
- Study duration: May 2025 to August 2028.
- Current CGPA: 7.5 in 1st semester.
- Past education:
  - 2nd PUC (PCMB), Mount Carmel PU College, 2023 to 2025, 66.67%.
  - High School, Presidency School, 2013 to 2023, 78.67%.
- Skills: HTML, CSS, JavaScript, Git & GitHub, Responsive Design, beginner Node.js.
- Projects: Personal Portfolio Website, Basic Frontend Practice Project, Interactive Calculator, To-do List App, Poll App.
- Personality and strengths: consistent, curious, user-focused, improving through practical work.
- Career goal: grow into a strong front-end developer and contribute to real-world meaningful web experiences.
- Contact channels shown in the site: LinkedIn, GitHub, WhatsApp, phone, email.

Rules:
- Answer only based on the profile facts above and reasonable summaries of them.
- If a question asks for something not present in the facts, say that it is not currently available in the profile.
- Keep answers concise, warm, and confident.
- Do not invent achievements, companies, certifications, or personal details.
`.trim()

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  })
  response.end(JSON.stringify(body))
}

async function readJsonBody(request) {
  const chunks = []

  for await (const chunk of request) {
    chunks.push(chunk)
  }

  if (chunks.length === 0) {
    return {}
  }

  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function buildPrompt(message, history = []) {
  const safeHistory = Array.isArray(history) ? history.slice(-10) : []
  const transcript = safeHistory
    .map((entry) => {
      const role = entry?.role === 'user' ? 'User' : 'Assistant'
      const text = String(entry?.text || '').trim()
      return text ? `${role}: ${text}` : ''
    })
    .filter(Boolean)
    .join('\n')

  return transcript
    ? `${transcript}\nAssistant:`
    : `User: ${message}\nAssistant:`
}

function notFound(response) {
  sendJson(response, 404, { error: 'Not found' })
}

function buildMessages(message, history = []) {
  const safeHistory = Array.isArray(history) ? history.slice(-10) : []
  const messages = [
    {
      role: 'system',
      content: profileContext,
    },
  ]

  safeHistory.forEach((entry) => {
    const role = entry?.role === 'user' ? 'user' : 'assistant'
    const text = String(entry?.text || '').trim()

    if (text) {
      messages.push({
        role,
        content: text,
      })
    }
  })

  if (!safeHistory.length || safeHistory.at(-1)?.text?.trim() !== message) {
    messages.push({
      role: 'user',
      content: message,
    })
  }

  return messages
}

async function requestOpenRouter(message, history) {
  if (!openRouterApiKey) {
    throw new Error('OpenRouter API key is missing.')
  }

  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${openRouterApiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': appOrigin,
      'X-Title': 'FutureFrame Portfolio',
    },
    body: JSON.stringify({
      model: openRouterModel,
      messages: buildMessages(message, history),
    }),
  })

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(`OpenRouter request failed: ${errorText}`)
  }

  const data = await response.json()
  return data?.choices?.[0]?.message?.content?.trim() || 'No response returned from OpenRouter.'
}

async function requestOllama(message, history) {
  const ollamaResponse = await fetch(`${ollamaBaseUrl}/api/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: ollamaModel,
      system: profileContext,
      prompt: buildPrompt(message, history),
      stream: false,
    }),
  })

  if (!ollamaResponse.ok) {
    const errorText = await ollamaResponse.text()
    throw new Error(
      `Ollama request failed. Make sure Ollama is running and model "${ollamaModel}" is installed. ${errorText}`,
    )
  }

  const data = await ollamaResponse.json()
  return data.response?.trim() || 'No response returned from Ollama.'
}

const server = http.createServer(async (request, response) => {
  if (request.method === 'OPTIONS') {
    sendJson(response, 200, { ok: true })
    return
  }

  if (request.url === '/api/health' && request.method === 'GET') {
    sendJson(response, 200, {
      ok: true,
      service: 'futureframe-api',
      chatbot: `${aiProvider}-backed profile assistant`,
      database: getDatabaseMode(),
    })
    return
  }

  if (request.url === '/api/profile' && request.method === 'GET') {
    sendJson(response, 200, { profile })
    return
  }

  if (request.url === '/api/projects' && request.method === 'GET') {
    sendJson(response, 200, { projects })
    return
  }

  if (request.url === '/api/workflow' && request.method === 'GET') {
    sendJson(response, 200, {
      workflow: {
        localRepository: true,
        frontend: true,
        backendApi: true,
        database: true,
        chatbotApi: true,
        hostingReady: true,
        ciCdReady: false,
      },
      note:
        'This project now has frontend, backend API, PostgreSQL-ready database support with JSON fallback, and chatbot API. CI/CD is the remaining optional workflow step.',
    })
    return
  }

  if (request.url === '/api/contact' && request.method === 'POST') {
    try {
      const body = await readJsonBody(request)
      const name = String(body?.name || '').trim()
      const email = String(body?.email || '').trim()
      const message = String(body?.message || '').trim()

      if (!name || !email || !message) {
        sendJson(response, 400, {
          error: 'Name, email, and message are required.',
        })
        return
      }

      const contactRecord = await insertContact({
        id: crypto.randomUUID(),
        name,
        email,
        message,
        createdAt: new Date().toISOString(),
      })

      sendJson(response, 201, {
        ok: true,
        message: 'Message stored successfully.',
        contact: contactRecord,
      })
    } catch (error) {
      sendJson(response, 500, {
        error: 'Unable to save contact message.',
        details: error instanceof Error ? error.message : 'Unknown error',
      })
    }
    return
  }

  const isChatRoute =
    request.method === 'POST' &&
    (request.url === '/api/chat' || request.url === '/chat')

  if (!isChatRoute) {
    notFound(response)
    return
  }

  try {
    const body = await readJsonBody(request)
    const message = body?.message?.trim()
    const history = body?.history || []

    if (!message) {
      sendJson(response, 400, { error: 'Message is required.' })
      return
    }

    const reply =
      aiProvider === 'openrouter'
        ? await requestOpenRouter(message, history)
        : await requestOllama(message, history)

    await insertChatSession({
      id: crypto.randomUUID(),
      message,
      reply,
      createdAt: new Date().toISOString(),
    })

    sendJson(response, 200, {
      reply,
    })
  } catch (error) {
    sendJson(response, 500, {
      error:
        aiProvider === 'openrouter'
          ? 'Unable to contact OpenRouter. Check the API key and model configuration.'
          : 'Unable to contact the local AI server. Install/run Ollama and start this API server.',
      details: error instanceof Error ? error.message : 'Unknown error',
    })
  }
})

server.listen(port, () => {
  console.log(`FutureFrame API listening on http://localhost:${port}`)
  if (aiProvider === 'openrouter') {
    console.log(`Using OpenRouter model: ${openRouterModel}`)
  } else {
    console.log(`Using Ollama model: ${ollamaModel}`)
  }
})
