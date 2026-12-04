import { createAuthHandler } from '../../../server/auth.js'

const authHandler = createAuthHandler()

export default async function handler(req, res) {
  await authHandler(req, res, () => {
    res.statusCode = 404
    res.end('Not Found')
  })
}