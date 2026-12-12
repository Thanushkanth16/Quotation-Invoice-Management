const test = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const express = require('express')
const jwt = require('jsonwebtoken')
const { numeric, resolveRange, sectionRoles } = require('../src/controllers/analyticsController')
const analyticsRoutes = require('../src/routes/analyticsRoutes')

test('analytics ranges return complete daily and monthly buckets with valid boundaries', () => {
  const now = new Date('2025-01-15T12:34:56.000Z')

  const week = resolveRange('week', now)
  assert.equal(week.buckets.length, 7)
  assert.equal(week.start.toISOString(), '2025-01-09T00:00:00.000Z')
  assert.equal(week.end.toISOString(), now.toISOString())

  const month = resolveRange('month', now)
  assert.equal(month.buckets.length, 30)
  assert.equal(month.start.toISOString(), '2024-12-17T00:00:00.000Z')

  const quarter = resolveRange('quarter', now)
  assert.deepEqual(quarter.buckets.map(bucket => bucket.key), ['2024-11', '2024-12', '2025-01'])

  const year = resolveRange('year', now)
  assert.equal(year.buckets.length, 12)
  assert.equal(year.buckets[0].key, '2024-02')
  assert.equal(resolveRange('fortnight', now), null)
})

test('analytics authorization scopes sensitive sections by role', () => {
  assert.deepEqual(sectionRoles.users, ['admin'])
  assert.deepEqual(sectionRoles.audit, ['admin'])
  assert.equal(sectionRoles.dashboard.includes('customer'), true)
  assert.equal(sectionRoles.quotations.includes('customer'), true)
  assert.equal(sectionRoles.customers.includes('customer'), false)
})

test('analytics numeric normalization handles decimal values and invalid input', () => {
  assert.equal(numeric({ toString: () => '123.45' }), 123.45)
  assert.equal(numeric('not-a-number'), 0)
  assert.equal(numeric(null), 0)
})

test('analytics route enforces authentication, section permissions and range validation', async () => {
  const previousSecret = process.env.JWT_SECRET
  process.env.JWT_SECRET = 'analytics-route-test-secret'

  const app = express()
  app.use('/api/analytics', analyticsRoutes)
  const server = app.listen(0)
  const { port } = server.address()
  const get = (path, token) => new Promise((resolve, reject) => {
    const request = http.get({
      hostname: '127.0.0.1',
      port,
      path,
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    }, response => {
      response.resume()
      response.on('end', () => resolve(response.statusCode))
    })
    request.on('error', reject)
  })

  try {
    const staffToken = jwt.sign({ id: '507f1f77bcf86cd799439011', role: 'staff' }, process.env.JWT_SECRET)
    assert.equal(await get('/api/analytics/dashboard', null), 401)
    assert.equal(await get('/api/analytics/users', staffToken), 403)
    assert.equal(await get('/api/analytics/dashboard?range=invalid', staffToken), 400)
  } finally {
    await new Promise(resolve => server.close(resolve))
    if (previousSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = previousSecret
  }
})
