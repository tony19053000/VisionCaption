import axios from 'axios'
import { API_BASE_URL } from '../config.js'

class ApiRequestError extends Error {
  constructor(message, options = {}) {
    super(message)
    this.name = 'ApiRequestError'
    this.code = options.code
    this.status = options.status
    this.kind = options.kind
    this.hint = options.hint
    this.details = options.details
  }
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 90000,
  headers: {
    'Content-Type': 'application/json',
  },
})

export async function requestCaption(payload) {
  try {
    const response = await apiClient.post('/caption', payload)
    return response.data
  } catch (error) {
    if (error.response) {
      throw new ApiRequestError(
        error.response.data?.error || `Caption request failed with status ${error.response.status}.`,
        {
          code: error.response.data?.code,
          status: error.response.status,
          kind: 'server',
          hint: error.response.data?.hint,
          details: error.response.data?.details,
        },
      )
    }

    if (error.code === 'ECONNABORTED') {
      throw new ApiRequestError(
        'The caption request timed out while the backend was still preparing the model.',
        {
          code: 'REQUEST_TIMEOUT',
          kind: 'timeout',
          hint: 'The first BLIP model load can take several minutes. Keep the backend running and try again shortly.',
        },
      )
    }

    if (error.request) {
      throw new ApiRequestError('VisionCaption could not reach the backend service.', {
        code: 'BACKEND_UNREACHABLE',
        kind: 'network',
        hint: 'Make sure the Flask backend is running on port 5000 and the Vite dev server proxy is active.',
      })
    }

    throw new ApiRequestError('An unexpected client error interrupted the caption request.', {
      code: 'CLIENT_REQUEST_FAILED',
      kind: 'client',
    })
  }
}
