export const APP_NAME = 'VisionCaption'
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '')
export const MAX_CLIENT_FILE_SIZE_MB = 5

export const captionModes = [
  {
    value: 'short',
    label: 'Short caption',
    description: 'A concise summary for quick previews and gallery views.',
  },
  {
    value: 'detailed',
    label: 'Detailed caption',
    description: 'A fuller description with more visible context and scene detail.',
  },
  {
    value: 'alt',
    label: 'Alt text',
    description: 'Accessibility-first wording designed for assistive technologies.',
  },
]
